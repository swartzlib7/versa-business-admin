import '@/lib/catalog/install-durable';
import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated, isAdmin } from '@/lib/auth';
import {
  addValueSetItem,
  countValueSetItemReferences,
  deleteValueSetItem,
  getValueSetByApiNameLive,
  isSeedValueSet,
  isSeedValueSetItem,
  listValueSetItemsAll,
  listValueSetItemsLive,
  seedValueSetItem,
  updateValueSet,
  updateValueSetItem,
} from '@/lib/fixtures/catalog';
import { replaceValueInRecords, ruleCount, valueRules, valueUsage } from '@/lib/catalog/value-usage';

export async function GET(
  request: Request,
  context: { params: Promise<{ apiName: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  const { apiName } = await context.params;
  const vs = getValueSetByApiNameLive(apiName);
  if (!vs) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: `Unknown value set '${apiName}'.` } },
      { status: 404 },
    );
  }
  const url = new URL(request.url);
  // 1.0.32: ?usage=<api_value> counts the records and lines that hold a value, by record type.
  const usageOf = url.searchParams.get('usage');
  if (usageOf) return NextResponse.json({ data: await valueUsage(apiName, usageOf) });
  // 1.0.32: ?all=1 lists hidden values too; each value says whether it ships with VBA.
  // 1.0.34: a shipped value changed here (`edited`) also says what the release calls it.
  const items = (url.searchParams.get('all') ? listValueSetItemsAll(vs.id) : listValueSetItemsLive(vs.id)).map((i) => {
    const shipped = seedValueSetItem(apiName, i.api_value);
    return { ...i, is_system: !!shipped, ...(shipped && i.edited ? { shipped_label: shipped.label } : {}) };
  });
  return NextResponse.json({ data: { ...vs, is_system: isSeedValueSet(apiName), items } });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ apiName: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  if (!isAdmin(session)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Admin session required.' } },
      { status: 403 },
    );
  }
  const { apiName } = await context.params;
  let body: { api_value?: string; label?: string; sort_order?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } },
      { status: 400 },
    );
  }
  if (!body.api_value || !body.label) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Required: api_value, label.' } },
      { status: 400 },
    );
  }
  const result = addValueSetItem(apiName, {
    api_value: body.api_value,
    label: body.label,
    sort_order: body.sort_order,
  });
  if (!result.ok) {
    const status = result.code === 'NOT_FOUND' ? 404 : 400;
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status },
    );
  }
  return NextResponse.json(
    {
      data: { ...result.value_set, items: result.items },
      meta: { persistence: 'durable_catalog' },
    },
    { status: 201 },
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ apiName: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  if (!isAdmin(session)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Admin session required.' } },
      { status: 403 },
    );
  }
  const { apiName } = await context.params;
  let body: { api_value?: string; replacement_api_value?: string | null } = {};
  try {
    const textBody = await request.text();
    if (textBody.trim()) body = JSON.parse(textBody);
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be JSON when provided.' } },
      { status: 400 },
    );
  }
  // Also accept query params for simple clients
  const url = new URL(request.url);
  const api_value = body.api_value || url.searchParams.get('api_value') || '';
  const replacement =
    body.replacement_api_value !== undefined
      ? body.replacement_api_value
      : url.searchParams.get('replacement_api_value');
  if (!api_value) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Required: api_value. Optional: replacement_api_value when references exist.' } },
      { status: 400 },
    );
  }
  // 1.0.32: count the records and lines that hold the value in the store (before, only records
  // held in memory were counted, so on a database install a used value was deleted and stayed on
  // its records).
  const usage = await valueUsage(apiName, api_value);
  // 1.0.33: a value a rule names (a filter, a button, a posting value) needs a replacement too.
  const refs = usage.records + usage.lines + usage.defaults + usage.rules + countValueSetItemReferences(apiName, api_value);
  const vsNow = getValueSetByApiNameLive(apiName);
  // 1.0.33: an unknown picklist or value is refused before anything is rewritten.
  if (!vsNow) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Unknown value set '${apiName}'.` } }, { status: 404 });
  }
  if (!listValueSetItemsAll(vsNow.id).some((i) => i.api_value === api_value)) {
    return NextResponse.json({ error: { code: 'ITEM_NOT_FOUND', message: `Option '${api_value}' not found on ${vsNow.label}.` } }, { status: 404 });
  }
  // 1.0.34: a value that ships with VBA is hidden, not deleted (a deleted one came back at the
  // next start, after its records had been moved to the replacement).
  if (isSeedValueSetItem(apiName, api_value)) {
    return NextResponse.json(
      { error: { code: 'SYSTEM_VALUE', message: `Option '${api_value}' comes with VBA and cannot be deleted. Hide it: PATCH { "api_value": "${api_value}", "active": false }.` } },
      { status: 400 },
    );
  }
  const others = listValueSetItemsLive(vsNow.id).filter((i) => i.api_value !== api_value);
  if (refs > 0 && !replacement) {
    return NextResponse.json(
      {
        error: {
          code: 'REPLACEMENT_REQUIRED',
          message: `Option '${api_value}' is used by ${usage.records} record(s) and ${usage.lines} line(s)${usage.rules ? `, and named by ${usage.rules} rule(s) (filters, buttons, posting values)` : ''}. Pick a replacement from the remaining options.`,
          reference_count: refs,
          usage,
          remaining_options: others.map((i) => ({ api_value: i.api_value, label: i.label })),
        },
      },
      { status: 409 },
    );
  }
  let rewritten = { records: 0, lines: 0 };
  let rules = 0;
  if (replacement && usage.records + usage.lines + usage.rules > 0) {
    if (replacement === api_value || !others.some((i) => i.api_value === replacement)) {
      return NextResponse.json(
        { error: { code: 'INVALID_REPLACEMENT', message: `Replacement '${replacement}' must be another option offered on this picklist.` } },
        { status: 400 },
      );
    }
    rewritten = await replaceValueInRecords(apiName, api_value, replacement);
    // 1.0.33: the rules that named the value name its replacement.
    rules = ruleCount(await valueRules(apiName, api_value, replacement));
  }
  const result = deleteValueSetItem(apiName, api_value, replacement);
  if (!result.ok) {
    const status =
      result.code === 'NOT_FOUND' || result.code === 'ITEM_NOT_FOUND'
        ? 404
        : result.code === 'REPLACEMENT_REQUIRED'
          ? 409
          : 400;
    const vs = getValueSetByApiNameLive(apiName);
    const items = vs ? listValueSetItemsLive(vs.id).filter((i) => i.api_value !== api_value) : [];
    return NextResponse.json(
      {
        error: {
          code: result.code,
          message: result.message,
          reference_count: result.reference_count,
          remaining_options: items.map((i) => ({ api_value: i.api_value, label: i.label })),
        },
      },
      { status },
    );
  }
  return NextResponse.json({
    data: { ...result.value_set, items: result.items },
    meta: { persistence: 'durable_catalog', remapped: result.remapped, rewritten, rules },
  });
}

/**
 * PATCH /api/catalog/value-sets/<name>.
 *   The picklist: `{ "label", "description", "keeps_order" }` (1.0.31, 1.0.32). `keeps_order: true`
 *   when its values follow a process or a sequence; otherwise lists show them alphabetically.
 *   One value (1.0.32): `{ "api_value": "old", "label", "sort_order", "active", "new_api_value" }`.
 *   `new_api_value` renames the developer value: every record and line that holds it follows
 *   (`meta.rewritten`), and so does every rule that names it (`meta.rules`, 1.0.33): a lookup or
 *   summary filter, a statistic's filter, a Custom Record type's posting values, feed and buttons.
 *   `active: false` hides it from lists; records keep it.
 * A picklist that ships with VBA answers 400 SYSTEM_VALUE_SET. A value that ships with VBA takes
 * `label` and `active` (1.0.34; kept through a new release, `edited: true`, `shipped_label` on GET);
 * `new_api_value`, `sort_order` and DELETE answer 400 SYSTEM_VALUE.
 * GET ...?usage=<api_value> counts where a value is used.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ apiName: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Admin session required.' } }, { status: 403 });
  }
  const { apiName } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } }, { status: 400 });
  }
  const fail = (code: string, message: string) =>
    NextResponse.json({ error: { code, message } }, { status: code === 'NOT_FOUND' || code === 'ITEM_NOT_FOUND' ? 404 : code === 'EXISTS' ? 409 : 400 });

  if (body.api_value !== undefined) {
    const apiValue = String(body.api_value);
    const result = updateValueSetItem(apiName, apiValue, {
      label: body.label === undefined ? undefined : String(body.label),
      sort_order: body.sort_order === undefined ? undefined : Number(body.sort_order),
      active: body.active === undefined ? undefined : body.active === true || body.active === 'true',
      new_api_value: body.new_api_value === undefined ? undefined : String(body.new_api_value),
    });
    if (!result.ok) return fail(result.code, result.message);
    // The catalog now knows the new developer value; the records follow.
    const rewritten = result.renamed_to ? await replaceValueInRecords(apiName, apiValue, result.renamed_to) : { records: 0, lines: 0 };
    // 1.0.33: and the rules that name it (filters, buttons, posting values).
    const rules = result.renamed_to ? ruleCount(await valueRules(apiName, apiValue, result.renamed_to)) : 0;
    return NextResponse.json({ data: { ...result.value_set, items: result.items }, meta: { rewritten, rules } });
  }

  const result = updateValueSet(apiName, {
    keeps_order: body.keeps_order === undefined ? undefined : body.keeps_order === true || body.keeps_order === 'true',
    label: body.label === undefined ? undefined : String(body.label),
    description: body.description === undefined ? undefined : String(body.description),
  });
  if (!result.ok) return fail(result.code, result.message);
  return NextResponse.json({ data: { ...result.value_set, items: result.items } });
}
