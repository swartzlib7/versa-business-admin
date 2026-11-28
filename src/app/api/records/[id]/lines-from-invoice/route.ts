import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { shipmentLinesFromInvoice } from '@/lib/records/record-actions';

/**
 * POST /api/records/<shipment id>/lines-from-invoice (1.0.30, state_shipments.md §8): a shipment not
 * yet shipped takes its lines from its invoice again (what the invoice still owes), after the
 * invoice was corrected. 409 SHIPMENT_SHIPPED: set its Status back to Draft first.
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
  const result = await shipmentLinesFromInvoice(id, session?.userId ? String(session.userId) : null);
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  }
  return NextResponse.json({ data: result.instance });
}
