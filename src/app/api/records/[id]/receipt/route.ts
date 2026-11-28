import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { receiveStockFromBill } from '@/lib/records/record-actions';

/**
 * POST /api/records/<bill id>/receipt (1.0.29, state_stock.md §6.1): a Draft Stock Receipt of a vendor
 * bill's product lines not yet received (Production → Stock Receipts). Set its Status to Received
 * to put them into stock. 409 NOTHING_TO_RECEIVE when everything is on a receipt already.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Admin session required.' } }, { status: 403 });
  }
  const { id } = await context.params;
  const result = await receiveStockFromBill(id, session?.userId ? String(session.userId) : null);
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  }
  return NextResponse.json({ data: result.instance }, { status: 201 });
}
