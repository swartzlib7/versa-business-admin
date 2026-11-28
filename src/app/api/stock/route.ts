import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { stockList, type ProductFilter, type StockFlag } from '@/lib/stock/report';

const FLAGS: StockFlag[] = ['below_zero', 'low', 'no_cost', 'check_cost'];
const KINDS: ProductFilter[] = ['sold', 'made', 'used'];

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * GET /api/stock (1.0.29, state_stock.md §11): on hand per product per Location with reorder level,
 * average cost, value and flags. Query: product, location, flag (below_zero, low, no_cost,
 * check_cost; commas = any), kind (sold, made, used), format=csv.
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  const q = new URL(request.url).searchParams;
  const flags = (q.get('flag') ?? '').split(',').map((f) => f.trim()).filter(Boolean);
  const bad = flags.filter((f) => !FLAGS.includes(f as StockFlag));
  if (bad.length) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: `Unknown flag ${bad.join(', ')}. Flags: ${FLAGS.join(', ')}.` } }, { status: 400 });
  }
  const kind = (q.get('kind') ?? '').trim();
  if (kind && !KINDS.includes(kind as ProductFilter)) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: `Unknown kind "${kind}". Kinds: ${KINDS.join(', ')}.` } }, { status: 400 });
  }
  const result = await stockList({
    product: q.get('product')?.trim() || undefined,
    location: q.get('location')?.trim() || undefined,
    flags: flags as StockFlag[],
    kind: (kind || undefined) as ProductFilter | undefined,
  });
  if (q.get('format') === 'csv') {
    const head = ['Product', 'SKU', 'Location', 'On hand', 'Unit', 'Reorder level', 'Average cost', 'Value', 'Flags'];
    const lines = result.rows.map((r) =>
      [r.product, r.sku, r.location, r.qty, r.unit, r.reorder_level ?? '', r.avg_cost, r.value, r.flags.join(' ')].map(csvCell).join(','),
    );
    return new NextResponse([head.join(','), ...lines].join('\n') + '\n', {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="stock.csv"' },
    });
  }
  return NextResponse.json({ data: result.rows, meta: { total_value: result.total_value, count: result.rows.length } });
}
