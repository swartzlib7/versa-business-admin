import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { adapter } from '@/lib/data/adapter';
import { recordNotices } from '@/lib/records/notices';

/**
 * GET /api/records/<id>/notices (1.0.30): what to know about this record that its fields don't say,
 * each with a code, a message and, where something needs fixing, the steps. Empty for most records.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  const { id } = await context.params;
  const record = adapter.getRecord ? await adapter.getRecord(id) : null;
  if (!record) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Record '${id}' not found.` } }, { status: 404 });
  }
  return NextResponse.json({ data: await recordNotices(record) });
}
