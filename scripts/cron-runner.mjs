/**
 * Run one standalone worker per environment, separate from the Next.js replicas.
 * If the host already schedules these GET requests, leave this worker disabled.
 */
import { pathToFileURL } from 'node:url';

export function dueJobs(now) {
  const minute = now.getUTCMinutes();
  const hour = now.getUTCHours();
  const jobs = [];
  if (minute % 15 === 0) jobs.push('sequence-runner');
  if (minute % 30 === 0) jobs.push('lead-alerts');
  if (minute === 0 && hour === 6) jobs.push('qbo-sync');
  if (minute === 0 && hour === 7) jobs.push('financial-alerts');
  return jobs;
}

export function createWorker(baseUrl, secret, request = fetch) {
  if (!secret?.trim()) throw new Error('CRON_SECRET is required');
  const base = new URL(baseUrl);
  if (base.username || base.password ||
      (base.protocol !== 'https:' &&
       !(base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)))) {
    throw new Error('Set NEXT_PUBLIC_APP_URL to an HTTPS origin or local development host');
  }
  const running = new Set();
  let lastMinute = -1;
  async function runJob(name) {
    if (running.has(name)) {
      console.warn('[cron]', name, 'skipping overlapping run');
      return;
    }
    running.add(name);
    try {
      const response = await request(new URL('/api/cron/' + name, base), {
        method: 'GET',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + secret },
        signal: AbortSignal.timeout(14 * 60_000),
      });
      await response.body?.cancel();
      if (!response.ok) console.error('[cron]', name, 'HTTP', response.status);
      else console.log('[cron]', name, 'ok');
    } catch (error) {
      console.error('[cron]', name, 'request failed', error.name);
    } finally {
      running.delete(name);
    }
  }
  return async function tick(now = new Date()) {
    const minute = Math.floor(now.getTime() / 60_000);
    if (minute <= lastMinute) return;
    lastMinute = minute;
    await Promise.all(dueJobs(now).map(runJob));
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tick = createWorker(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000', process.env.CRON_SECRET);
  // Wait for the next minute so a restart cannot replay the current minute.
  const schedule = () => setTimeout(() => {
    schedule();
    tick().catch((error) => console.error('[cron] scheduling failed', error.name));
  }, 60_000 - Date.now() % 60_000);
  schedule();
}
