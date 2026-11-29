import '@/lib/catalog/install-durable';
import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated, isAdmin } from '@/lib/auth';
import {
  getRecordType,
  recordActionsOf,
  updateRecordType,
  deleteRecordType,
  type RecordStructure,
} from '@/lib/fixtures/record-types';
import { cleanTypeProperties } from '@/lib/catalog/type-properties';
import { adapter } from '@/lib/data/adapter';
import {
  listAllFieldDefinitions,
  getObjectSchema,
  normalizeZoneRoles,
  ensureObjectForRecordType,
} from '@/lib/fixtures/catalog';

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
  const type = getRecordType(apiName);
  if (!type) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: `Unknown record type '${apiName}'.`,
        },
      },
      { status: 404 },
    );
  }
  // F3 repair: ensure catalog object exists for legacy custom types
  ensureObjectForRecordType({
    api_name: type.object_api_name || type.api_name,
    label: type.label,
    description: type.description,
    faculty: type.parent_kind === 'faculty' ? type.parent_api_name : undefined,
  });
  if (type.structure === "header_lines") normalizeZoneRoles(type.object_api_name);
  const fields = listAllFieldDefinitions(type.object_api_name);
  const schema = getObjectSchema(type.object_api_name);
  // 1.0.32: `all_actions` = the type's buttons followed by the ones every record has (Clone).
  return NextResponse.json({ data: { type: { ...type, all_actions: recordActionsOf(type) }, fields, schema } });
}

export async function PATCH(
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
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } },
      { status: 400 },
    );
  }

  // 1.0.30: lines tables, stock posting and the statistics feed of a Custom Record type.
  const current = getRecordType(apiName);
  let properties = {};
  if (current) {
    const cleaned = cleanTypeProperties(current, listAllFieldDefinitions(current.object_api_name), body);
    if (!cleaned.ok) {
      return NextResponse.json({ error: { code: cleaned.code, message: cleaned.message } }, { status: 400 });
    }
    properties = cleaned.value;
  }

  const result = updateRecordType(apiName, {
    ...properties,
    label: body.label != null ? String(body.label) : undefined,
    description: body.description != null ? String(body.description) : undefined,
    structure: body.structure as RecordStructure | undefined,
    show_as_tab: body.show_as_tab as boolean | undefined,
    sort_order: body.sort_order != null ? Number(body.sort_order) : undefined,
    active: body.active as boolean | undefined,
  });

  if (!result.ok) {
    const status = result.code === 'NOT_FOUND' ? 404 : 400;
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status },
    );
  }

  return NextResponse.json({ data: result.type });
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
  let hardDelete = true;
  try {
    const body = await request.json();
    if (body && typeof body === 'object' && 'hard_delete' in body) {
      hardDelete = Boolean((body as { hard_delete?: boolean }).hard_delete);
    }
  } catch {
    // empty body defaults to hard delete
  }

  if (!hardDelete) {
    const result = updateRecordType(apiName, { active: false, show_as_tab: false });
    if (!result.ok) {
      const status = result.code === 'NOT_FOUND' ? 404 : 400;
      return NextResponse.json(
        { error: { code: result.code, message: result.message } },
        { status },
      );
    }
    return NextResponse.json({ data: result.type, meta: { retired: true } });
  }

  // 1.0.30: a Custom Record type can hold records in the database now; deleting the type would
  // leave them there, hidden (and a new type of the same name would show them again). Refuse.
  const doomed = getRecordType(apiName);
  if (doomed && !doomed.is_system && adapter.listRecords) {
    const held = await adapter.listRecords({ type_api_name: doomed.api_name });
    if (held.length) {
      return NextResponse.json(
        {
          error: {
            code: 'TYPE_HAS_RECORDS',
            message: `${doomed.label} has ${held.length} record${held.length === 1 ? '' : 's'}. Delete them first, or retire the type (it is hidden and keeps its records).`,
          },
        },
        { status: 409 },
      );
    }
  }

  const result = deleteRecordType(apiName);
  if (!result.ok) {
    const status =
      result.code === 'NOT_FOUND' ? 404 : result.code === 'SYSTEM_TYPE' ? 403 : 400;
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status },
    );
  }
  return NextResponse.json({
    data: result.type,
    meta: { hard_deleted: true, cascade: result.cascade },
  });
}
