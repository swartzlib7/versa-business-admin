import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { listTotals, parseWhere, totalsChoices, type TotalsPer, type TotalsWhere } from '@/lib/records/list-totals';

/**
 * GET /api/records/totals (1.0.47): the records of one type grouped by a header field, with number
 * fields added up per group.
 *
 *   ?type=treasury_transaction                       what the type offers (meta.choices), no totals
 *   &group_by=counterparty_organization_id           the field to group by (a date: &per=year|month|day)
 *   &total=amount,withheld                           the fields to add up (none: a count per group)
 *   &where=document_kind:bill&where=paid_date:2026   conditions; all must hold. A date takes a year, a
 *                                                    month, a day, or two joined by ".."; "field:" = empty
 *   &show=payee_kind,tax_form_status                 fields of the linked record, beside each group
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  const url = new URL(request.url);
  const type = (url.searchParams.get('type') ?? '').trim();
  if (!type) {
    return NextResponse.json({ error: { code: 'INVALID_TOTALS', message: 'Say which record type: type=<api name>.' } }, { status: 400 });
  }
  const choices = await totalsChoices(type);
  if (!choices) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Unknown record type '${type}'.` } }, { status: 404 });
  }
  const groupBy = (url.searchParams.get('group_by') ?? '').trim();
  if (!groupBy) return NextResponse.json({ data: null, meta: { choices } });
  const listed = (name: string) => url.searchParams.getAll(name).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);
  const where: TotalsWhere[] = [];
  for (const raw of url.searchParams.getAll('where')) {
    const parsed = parseWhere(raw);
    if (!parsed) {
      return NextResponse.json({ error: { code: 'INVALID_TOTALS', message: `A condition is written field:value ("${raw}" was sent).` } }, { status: 400 });
    }
    where.push(parsed);
  }
  const per = (url.searchParams.get('per') ?? '').trim();
  const result = await listTotals({ type, group_by: groupBy, per: (per || undefined) as TotalsPer | undefined, total: listed('total'), where, show: listed('show') });
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.code === 'NOT_FOUND' ? 404 : 400 });
  }
  return NextResponse.json({ data: result.result, meta: { choices } });
}
