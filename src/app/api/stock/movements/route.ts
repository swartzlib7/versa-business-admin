import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { movementsView } from '@/lib/stock/report';

/**
 * GET /api/stock/movements (1.0.29, state_stock.md §11): the stock ledger, newest first. Query:
 * product, location, source (the document's record id), from, to (dates), limit (≤ 1000, default
 * 100), offset. A reversal points at the movement it takes back (reverses_id).
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  const q = new URL(request.url).searchParams;
  const date = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : undefined);
  for (const key of ['from', 'to']) {
    if (q.get(key) && !date(q.get(key))) {
      return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: `${key} must be a date (YYYY-MM-DD).` } }, { status: 400 });
    }
  }
  const limit = Number(q.get('limit') ?? 100);
  const offset = Number(q.get('offset') ?? 0);
  const rows = await movementsView({
    product: q.get('product')?.trim() || undefined,
    location: q.get('location')?.trim() || undefined,
    source: q.get('source')?.trim() || undefined,
    from: date(q.get('from')),
    to: date(q.get('to')),
    limit: Number.isFinite(limit) ? limit : 100,
    offset: Number.isFinite(offset) ? offset : 0,
  });
  return NextResponse.json({ data: rows, meta: { count: rows.length } });
}
