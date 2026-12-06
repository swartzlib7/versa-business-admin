import '@/lib/catalog/install-durable';
import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated, isAdmin } from '@/lib/auth';
import {
  extendFieldDefinition,
  listAllFieldDefinitions,
  ensureObjectForRecordType,
  getObject,
  type CatalogDataType,
  type ExtendFieldInput,
} from '@/lib/fixtures/catalog';
import { getRecordType } from '@/lib/fixtures/record-types';

/** GET /api/catalog/fields?object=user — field definitions (optional object filter). */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  const object = searchParams.get('object') ?? undefined;
  const data = listAllFieldDefinitions(object);
  return NextResponse.json({ data, count: data.length, object: object ?? null });
}

/**
 * POST /api/catalog/fields — extend an object with a custom field definition.
 * Agents/admins use this after reading schema. Fixture-local until DB catalog.
 */
export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  if (!isAdmin(session)) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: 'Admin session required to extend catalog fields.',
        },
      },
      { status: 403 },
    );
  }

  let body: Partial<ExtendFieldInput> & { zone_role?: "header" | "list" | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } },
      { status: 400 },
    );
  }

  if (!body.object_api_name || !body.api_name || !body.label || !body.data_type) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION',
          message:
            'Required: object_api_name, api_name, label, data_type. Optional: is_required, default_value, value_set_api_name, lookup_object_api_name.',
        },
      },
      { status: 400 },
    );
  }

  // F3 repair-on-write: if object missing but a record type owns this api_name, register it
  const objectApiName = String(body.object_api_name);
  if (!getObject(objectApiName)) {
    const rt = getRecordType(objectApiName);
    if (rt) {
      ensureObjectForRecordType({
        api_name: rt.object_api_name || rt.api_name,
        label: rt.label,
        description: rt.description,
        faculty: rt.parent_kind === 'faculty' ? rt.parent_api_name : undefined,
      });
    }
  }

  const result = extendFieldDefinition({
    object_api_name: objectApiName,
    api_name: body.api_name,
    label: body.label,
    data_type: body.data_type as CatalogDataType,
    is_required: body.is_required,
    default_value: body.default_value,
    value_set_api_name: body.value_set_api_name,
    lookup_object_api_name: body.lookup_object_api_name,
    // Slice F (C2): lookup delete rule - cascade | orphan (default orphan).
    lookup_delete_rule: body.lookup_delete_rule,
    // N4: honor explicit placement from the create flow; default to Header on
    // header_lines types (L2) so a new field is never left unassigned.
    zone_role: body.zone_role === "list" || body.zone_role === "header"
      ? body.zone_role
      : (() => { const rt = getRecordType(objectApiName); return rt && rt.structure === "header_lines" ? "header" : null; })(),
    // O1: explicit lines-table column flag (list-zone fields).
    show_in_column: body.show_in_column,
    // 1.0.14: Summary fields - how to total the lines.
    summary: body.summary,
    // 1.0.15: Formula fields, calculated defaults, lookup filters.
    formula: body.formula,
    default_formula: body.default_formula,
    lookup_filter: body.lookup_filter,
    // 1.0.53: a lookup to an organization says which Collaboration list it uses it in.
    organization_list: body.organization_list,
    // 1.0.26: Number automatically (text fields).
    auto_number: body.auto_number,
    // 1.0.29: lines group of a lines field; a Unit field tied to a product and a quantity.
    line_group: body.line_group,
    unit_of: body.unit_of,
    // 1.0.47: a field that takes its value from the record a lookup names.
    taken_from: body.taken_from,
    // 1.0.32: a Formula that is an amount of money.
    is_money: body.is_money === true,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      data: result.field,
      meta: {
        persistence: 'durable_catalog',
        note: 'Survives process restart via the durable catalog overlay.',
      },
    },
    { status: 201 },
  );
}
