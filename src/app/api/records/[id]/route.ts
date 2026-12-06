import { textValues } from '@/lib/records/text-values';
import { NextResponse } from 'next/server';
import { afterRecordDelete, afterRecordWrite, prepareRecordWrite } from '@/lib/records/pipeline';
import { RECORD_BODY_KEYS, recordTopLevelProblem } from '@/lib/records/known-fields';
import { getSessionFromRequest, isAuthenticated, isAdmin } from '@/lib/auth';
import {
  getInstance,
  updateInstance,
  deleteInstance,
  listInstances,
  type UpdateInstanceInput,
} from '@/lib/fixtures/record-instances';
import { adapter } from '@/lib/data/adapter';
import { getSiteSettingsFixture } from '@/lib/fixtures/site-settings';
import { normalizePageBuilder, pairingCellUsages } from '@/lib/public/page-builder';
import { DRIVER_PAIRING_TYPE, inferSelectionMode } from '@/lib/public/driver-pairings';
import {
  conflictingPairing,
  listPairingRecords,
  pairingConflictMessage,
} from '@/lib/public/pairing-unique';
import { stampPairingFromDriver } from '@/lib/public/stamp-pairing-record';
import {
  RENDER_DRIVER_TYPE,
  driverLeavesActive,
  pairingsForDriver,
  preserveDriverHeaderData,
} from '@/lib/public/render-driver-locks';
import { TASK_LINE_GROUP, taskLinesProblem } from '@/lib/records/project-task-lines';
import { isPostgresDataSource } from '@/lib/db/data-source';

// #245 Slice E1 (rev E section 4.2): Horizon 1 persistence. When the adapter
// implements the record methods (DATA_SOURCE=postgres), reads/writes go through
// record_type/record/record_line; otherwise the fixture path is unchanged.

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  const { id } = await context.params;
  if (adapter.getRecord) {
    const instance = await adapter.getRecord(id);
    if (!instance) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: `Instance '${id}' not found.` } },
        { status: 404 },
      );
    }
    return NextResponse.json({ data: instance, meta: { persistence: 'horizon1_db' } });
  }
  const instance = getInstance(id);
  if (!instance) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: `Instance '${id}' not found.` } },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: instance });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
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
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } },
      { status: 400 },
    );
  }
  let incoming =
    typeof body.data === 'object' && body.data && !Array.isArray(body.data)
      ? textValues(body.data)
      : undefined;
  if (incoming) {
    delete incoming.created_by;
    delete incoming.created_at;
    delete incoming.id;
  }
  const current = adapter.getRecord ? await adapter.getRecord(id) : getInstance(id);
  // 1.0.24: a field sent beside "data" instead of inside it would be ignored.
  const misplaced = current ? recordTopLevelProblem(current.type_api_name, body, RECORD_BODY_KEYS.update) : null;
  if (misplaced) {
    return NextResponse.json({ error: { code: 'FIELD_OUTSIDE_DATA', message: misplaced } }, { status: 400 });
  }
  const currentData = (current?.data ?? {}) as Record<string, string>;
  let lines = body.lines as Array<{ id?: string; line_group?: string; data: Record<string, string> }> | undefined;
  if (current?.type_api_name === 'executive_project' && Array.isArray(lines)) {
    const problem = taskLinesProblem(
      lines
        .filter((line) => (line.line_group ?? TASK_LINE_GROUP) === TASK_LINE_GROUP)
        .map((line) => ({ id: line.id ?? '', data: line.data ?? {} })),
    );
    if (problem) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: problem } },
        { status: 400 },
      );
    }
  }
  if (current?.type_api_name === RENDER_DRIVER_TYPE) {
    if (incoming) incoming = preserveDriverHeaderData(currentData, incoming);
    lines = undefined;
    const nextStatus = body.status != null ? String(body.status) : current.status;
    if (driverLeavesActive(current.status, nextStatus)) {
      const pairingRows = adapter.listRecords
        ? await adapter.listRecords({ type_api_name: DRIVER_PAIRING_TYPE })
        : listInstances({ type_api_name: DRIVER_PAIRING_TYPE });
      const used = pairingsForDriver(pairingRows, id);
      if (used.length && body.confirm_driver_break !== true) {
        return NextResponse.json(
          {
            error: {
              code: 'DRIVER_IN_USE',
              message: `This driver is used by ${used.length} Element${used.length === 1 ? '' : 's'}. Confirm before it leaves Active.`,
              pairing_count: used.length,
            },
          },
          { status: 409 },
        );
      }
    }
  }
  if (current?.type_api_name === DRIVER_PAIRING_TYPE) {
    const merged = { ...currentData, ...(incoming ?? {}) };
    const stamped = await stampPairingFromDriver(merged);
    if (!stamped.ok) {
      return NextResponse.json(
        { error: { code: 'INVALID_PAIRING', message: stamped.message } },
        { status: 400 },
      );
    }
    incoming = stamped.data;
    const existing = conflictingPairing(
      await listPairingRecords(),
      String(incoming.target_record_type ?? ''),
      String(incoming.target_record_id ?? ''),
      String(incoming.driver_id ?? ''),
      id,
      inferSelectionMode(
        String(incoming.selection_mode ?? ''),
        String(incoming.target_record_id ?? ''),
        incoming.filter_json,
      ),
      incoming.filter_json,
    );
    if (existing) {
      return NextResponse.json(
        { error: { code: 'PAIRING_EXISTS', message: pairingConflictMessage(existing) } },
        { status: 409 },
      );
    }
  }
  const data =
    incoming !== undefined || session?.userId
      ? {
          ...currentData,
          ...(incoming ?? {}),
          ...(currentData.created_by ? { created_by: currentData.created_by } : {}),
          ...(currentData.created_at ? { created_at: currentData.created_at } : {}),
          ...(currentData.id ? { id: currentData.id } : { id }),
          ...(session?.userId ? { last_modified_by: String(session.userId) } : {}),
          updated_at: new Date().toISOString(),
        }
      : undefined;
  const input = {
    name: body.name != null ? String(body.name) : undefined,
    status: body.status != null ? String(body.status) : undefined,
    data,
    lines,
    // #249 Slice E2 (rev E section 2.5/3.2): org move + relations replace-in-full
    // (fixture path ignores both).
    org_id: body.org_id != null ? String(body.org_id) : undefined,
    relations: body.relations as Array<{
      record_id?: string;
      organization_id?: string;
      relation_kind?: string;
      data?: Record<string, unknown>;
    }> | undefined,
  } satisfies UpdateInstanceInput;
  // 1.0.35: bridges of a known kind join the kind's two types and carry only its fields.
  if (current && input.relations && isPostgresDataSource()) {
    const { checkRelationList } = await import('@/lib/relations/store');
    const relationsChecked = await checkRelationList(current.type_api_name, input.relations);
    if (!relationsChecked.ok) {
      return NextResponse.json({ error: { code: relationsChecked.code, message: relationsChecked.message } }, { status: relationsChecked.status });
    }
    input.relations = relationsChecked.relations;
  }
  // 1.0.15 save pipeline: derived fields, formulas, summaries, allocation checks.
  if (current) {
    const prepared = await prepareRecordWrite({
      typeApiName: current.type_api_name,
      data: input.data ?? { ...(current.data ?? {}) },
      lines: input.lines,
      current,
      status: input.status,
    });
    if (!prepared.ok) {
      return NextResponse.json({ error: { code: prepared.code, message: prepared.message } }, { status: 400 });
    }
    input.data = prepared.data as typeof input.data;
    if (prepared.lines) input.lines = prepared.lines;
  }
  if (adapter.updateRecord) {
    const result = await adapter.updateRecord(id, input);
    if (!result.ok) {
      const status = result.code === 'NOT_FOUND' ? 404 : 400;
      return NextResponse.json(
        { error: { code: result.code, message: result.message } },
        { status },
      );
    }
    await afterRecordWrite(result.instance, current);
    return NextResponse.json({ data: result.instance, meta: { persistence: 'horizon1_db' } });
  }
  const result = updateInstance(id, input);
  if (!result.ok) {
    const status = result.code === 'NOT_FOUND' ? 404 : 400;
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status },
    );
  }
  return NextResponse.json({ data: result.instance });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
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
  const { id } = await context.params;
  const existing = adapter.getRecord ? await adapter.getRecord(id) : getInstance(id);
  if (existing?.type_api_name === RENDER_DRIVER_TYPE) {
    const pairingRows = adapter.listRecords
      ? await adapter.listRecords({ type_api_name: DRIVER_PAIRING_TYPE })
      : listInstances({ type_api_name: DRIVER_PAIRING_TYPE });
    const used = pairingsForDriver(pairingRows, id);
    if (used.length) {
      return NextResponse.json(
        {
          error: {
            code: 'DRIVER_IN_USE',
            message: `${used.length} Element${used.length === 1 ? ' uses' : 's use'} this driver. Delete ${used.length === 1 ? 'it' : 'them'} first.`,
            pairing_count: used.length,
          },
        },
        { status: 409 },
      );
    }
  }
  if (existing?.type_api_name === 'driver_pairing') {
    const pb = normalizePageBuilder(getSiteSettingsFixture().page_builder);
    const usages = pairingCellUsages(pb, id);
    if (usages.length) {
      const first = usages[0];
      return NextResponse.json(
        {
          error: {
            code: 'PAIRING_IN_USE',
            message: `Remove this Element from ${usages.length} Cell${usages.length === 1 ? '' : 's'} first (e.g. ${first.canvas} / ${first.rowLabel} / Cell ${first.cellIndex + 1}).`,
            usages,
          },
        },
        { status: 409 },
      );
    }
  }
  // 1.0.41: the Schedule backups run on is not deleted from under them (a Schedule set to
  // another Status runs nothing, and Settings → Data retention says so).
  if (existing?.type_api_name === 'schedule' && getSiteSettingsFixture().backups?.schedule_id === id) {
    return NextResponse.json(
      {
        error: {
          code: 'SCHEDULE_IN_USE',
          message: 'Backups run on this schedule. Choose another schedule, or none, in Settings → Data retention (Backups) first.',
        },
      },
      { status: 409 },
    );
  }
  // 1.0.29 (state_stock.md §6): stock history stays whole. A record that moved stock, a product
  // with movements and a Location with stock on hand are not deleted.
  if (existing) {
    const { stockDeleteProblem } = await import('@/lib/stock/posting');
    const problem = await stockDeleteProblem(existing);
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 409 });
    }
    // 1.0.32: an invoice that shipments were made from stays, or they would point at nothing.
    const { invoiceDeleteProblem } = await import('@/lib/records/shipments');
    const held = await invoiceDeleteProblem(existing);
    if (held) {
      return NextResponse.json({ error: held }, { status: 409 });
    }
  }
  if (adapter.deleteRecord) {
    const deleted = await adapter.deleteRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: `Instance '${id}' not found.` } },
        { status: 404 },
      );
    }
    if (existing) await afterRecordDelete(existing);
    return NextResponse.json({ data: { deleted: true, id }, meta: { persistence: 'horizon1_db' } });
  }
  const deleted = deleteInstance(id);
  if (!deleted) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: `Instance '${id}' not found.` } },
      { status: 404 },
    );
  }
  return NextResponse.json({ data: { deleted: true, id } });
}
