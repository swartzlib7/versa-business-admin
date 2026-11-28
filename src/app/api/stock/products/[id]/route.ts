import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { productStock, productUnits } from '@/lib/stock/report';

/**
 * GET /api/stock/products/<id> (1.0.29, state_stock.md §11): one product's stock per Location,
 * its totals (on hand, average cost, value), its units and its last 50 movements.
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
  // 1.0.31: ?part=units answers just the product's stock unit and Units (for Unit lists on forms).
  if (new URL(request.url).searchParams.get('part') === 'units') {
    const units = await productUnits(id);
    if (!units) return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Product '${id}' not found.` } }, { status: 404 });
    return NextResponse.json({ data: { product: units } });
  }
  const result = await productStock(id);
  if (!result) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Product '${id}' not found.` } }, { status: 404 });
  }
  return NextResponse.json({ data: result });
}
