import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { lifecycleReportWithCounts } from '@/lib/catalog/lifecycle';

/**
 * GET /api/catalog/retired (1.0.36, state_upgradability.md §11): what is hidden on this install
 * and why. `retired`: fields and picklist values waiting to be removed, with what to use, the code
 * that still reads or writes each, and how many records here still hold a value. `internal`:
 * working fields kept off the screens on purpose. `hidden_here`: fields hidden on this install in
 * Records Editor. `removed`: what releases removed for good. `steps`: the upgrade steps and
 * whether this install has run each.
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  return NextResponse.json({ data: await lifecycleReportWithCounts() });
}
