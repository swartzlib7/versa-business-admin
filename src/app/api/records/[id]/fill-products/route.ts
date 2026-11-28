import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { adapter } from '@/lib/data/adapter';
import { afterRecordWrite, prepareRecordWrite } from '@/lib/records/pipeline';
import { countLinesToAdd } from '@/lib/stock/actions';

/**
 * POST /api/records/<count id>/fill-products (1.0.29, state_stock.md §6.4): a Stock Count gets a
 * line for each product with stock or a reorder level at its Location that it does not list yet,
 * with On hand filled and Counted empty.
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
  const current = adapter.getRecord ? await adapter.getRecord(id) : null;
  if (!current || !adapter.updateRecord) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Record '${id}' not found.` } }, { status: 404 });
  }
  const built = await countLinesToAdd(current);
  if (!built.ok) return NextResponse.json({ error: { code: built.code, message: built.message } }, { status: built.status });
  const data = {
    ...(current.data ?? {}),
    ...(session?.userId ? { last_modified_by: String(session.userId) } : {}),
    updated_at: new Date().toISOString(),
  };
  const prepared = await prepareRecordWrite({ typeApiName: current.type_api_name, data, lines: built.lines, current });
  if (!prepared.ok) {
    return NextResponse.json({ error: { code: prepared.code, message: prepared.message } }, { status: 400 });
  }
  const result = await adapter.updateRecord(id, { data: prepared.data, lines: prepared.lines ?? built.lines });
  if (!result.ok) return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: 400 });
  await afterRecordWrite(result.instance, current);
  return NextResponse.json({ data: result.instance, meta: { added: built.lines.length - (current.lines?.length ?? 0) } });
}
