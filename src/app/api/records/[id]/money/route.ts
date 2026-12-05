import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { moneyOn } from '@/lib/records/money';

/**
 * GET /api/records/<id>/money (1.0.46): In, Out, Made and Net of the records that name this record.
 * `data` is null when the record's type does not show Money (`meta.shows_money: false`).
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
  const result = await moneyOn(id);
  if (!result) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Record '${id}' not found.` } }, { status: 404 });
  }
  return NextResponse.json({ data: result.money, meta: { shows_money: result.money !== null } });
}
