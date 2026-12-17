import { timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import { runStaleTaskEmails } from '@/features/tasks/services/stale-task-email.service';
import { env } from '@/lib/env';

export const maxDuration = 60;

/**
 * Morning email about neglected tasks (Vercel Cron, Sun–Thu — see
 * vercel.json): employees get their tasks untouched 24 business hours, the
 * assigner gets other people's tasks untouched 48. `?dryRun=1` returns the
 * counts without sending. Gated by CRON_SECRET.
 */
export async function GET(request: Request): Promise<Response> {
  if (!env.CRON_SECRET) {
    return NextResponse.json({ ok: false, error: 'not_configured' }, { status: 503 });
  }
  const provided = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const dryRun = new URL(request.url).searchParams.get('dryRun') === '1';
  try {
    const result = await runStaleTaskEmails(dryRun);
    return NextResponse.json({ ok: true, dryRun, ...result });
  } catch (err) {
    console.error('[cron/stale-task-digest] failed', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ ok: false, error: 'stale_task_digest_failed' }, { status: 500 });
  }
}
