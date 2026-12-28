import test from 'node:test';
import assert from 'node:assert/strict';
import { dueJobs, createWorker } from './cron-runner.mjs';

test('UTC jobs match the four configured schedules with no social publisher', () => {
  const totals = {};
  for (let m = 0; m < 1440; m++) {
    for (const name of dueJobs(new Date(Date.UTC(2027, 0, 1, 0, m)))) totals[name] = (totals[name] || 0) + 1;
  }
  assert.deepEqual(totals, { 'sequence-runner': 96, 'lead-alerts': 48, 'qbo-sync': 1, 'financial-alerts': 1 });
  assert.deepEqual(dueJobs(new Date('2027-01-01T06:00:00Z')), ['sequence-runner', 'lead-alerts', 'qbo-sync']);
  assert.deepEqual(dueJobs(new Date('2027-01-01T07:00:00Z')), ['sequence-runner', 'lead-alerts', 'financial-alerts']);
});

test('authenticated GET is dispatched once per minute and skips overlapping work', async () => {
  const requests = [];
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const tick = createWorker('https://example.invalid', 'fixture', async (url, opts) => {
    requests.push({url, opts});
    await pending;
    return {ok: true};
  });
  const first = tick(new Date('2027-01-01T06:15:00Z'));
  await tick(new Date('2027-01-01T06:15:39Z'));
  const next = tick(new Date('2027-01-01T06:30:00Z'));
  finish();
  await Promise.all([first, next]);
  assert.deepEqual(requests.map(r => r.url.pathname), ['/api/cron/sequence-runner','/api/cron/lead-alerts']);
  for (const { opts } of requests) {
    assert.equal(opts.method, 'GET');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.Authorization, 'Bearer fixture');
  }
});

test('missing secrets and insecure external hosts are rejected before dispatch', () => {
  assert.throws(() => createWorker('https://example.invalid', ''), /CRON_SECRET/);
  assert.throws(() => createWorker('http://example.invalid', 'fixture'), /HTTPS/);
});
