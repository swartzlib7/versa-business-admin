import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { fillRunMaterials } from '@/lib/records/record-actions';

/**
 * POST /api/records/<run id>/fill-materials (1.0.31, state_stock.md §6.2): a production run not yet
 * Done sets its material lines from its product's Bill of Materials for the Quantity made. Planned
 * is the bill's figure; Used follows it unless staff changed it. 409 NO_BILL_OF_MATERIALS.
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
  const result = await fillRunMaterials(id, session?.userId ? String(session.userId) : null);
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  }
  return NextResponse.json({ data: result.instance });
}
