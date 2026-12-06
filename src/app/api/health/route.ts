import { NextResponse } from 'next/server';
import { adapter } from '@/lib/data/adapter';
import { isPostgresDataSource } from '@/lib/db/data-source';
import pkg from '../../../../package.json';
import { installTimeZone } from '@/lib/settings/install-time-zone';
import { hostTimeZone } from '@/lib/statistics/time-zone';
import { takeProbe } from '@/lib/settings/install-address-check';

export async function GET(request: Request) {
  let dbStatus: { connected: boolean; latencyMs?: number; error?: string };
  try {
    dbStatus = await adapter.healthCheck();
  } catch {
    dbStatus = { connected: false, error: 'healthCheck not available' };
  }

  const healthy = !isPostgresDataSource() || dbStatus.connected;
  const probe = new URL(request.url).searchParams.get('probe');
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      version: pkg.version,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      // 1.0.21: the install time zone (Settings → Modes) and the process zone, which no longer moves graphs.
      time_zone: installTimeZone(),
      process_time_zone: hostTimeZone(),
      database: dbStatus,
      // 1.0.49: the answer to this server's own check of its address (settings/install-address-check.ts).
      ...(probe && takeProbe(probe) ? { probe: 'ok' } : {}),
    },
    { status: healthy ? 200 : 503 },
  );
}
