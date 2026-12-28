export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { requireCronAuth } from '@/lib/cron-auth';

// Authenticated placeholder. Leave this route unscheduled until publishing is implemented.
export async function GET(req: NextRequest): Promise<NextResponse> {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;

  const startedAt = Date.now();
  console.log('[cron:social-publisher] invoked -- not yet implemented');
  return NextResponse.json({
    ok: true,
    job: 'social-publisher',
    status: 'stub',
    published: 0,
    durationMs: Date.now() - startedAt,
    ts: startedAt,
  });
}
