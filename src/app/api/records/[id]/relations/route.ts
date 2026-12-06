import { NextResponse } from 'next/server';
import { eq, inArray, or } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import {
  organizations as organizationsTable,
  record as recordTable,
  recordRelations as recordRelationsTable,
  recordType as recordTypeTable,
} from '@/lib/db/schema';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { addBridge, relatedGroups } from '@/lib/relations/store';
// Registers the words the Related box shows for an integration on a Schedule.
import '@/lib/integrations/schedule-links';
// Registers the words for an Event on a Schedule: when it next happens (1.0.52).
import '@/lib/events/schedule-links';
// Registers the setting that can name a Schedule: the one backups run on (1.0.42).
import '@/lib/retention/backup-uses';

// #249 Slice E2 (rev E section 3.2): both-way relation navigation. Returns
// outbound relations (this record -> targets) and inbound relations
// (sources -> this record), with resolved display names and record type
// labels so the UI renders navigation without extra fetches.
//
// 1.0.35 (state_zone_erd.md "The model as confirmed"): also `groups`, one per kind of bridge this
// record's type takes part in (src/lib/relations/kinds.ts), empty ones included, each with its
// heading from this end, the bridge's own fields, and its rows. `other` lists bridges of a kind
// that is not in the list of kinds. 1.0.42: `used_by`, what uses this record (the bridged records
// that follow it, per type, and the settings that name it; null for a type nothing can use), so a
// change to it can be weighed first. POST adds one bridge:
//   { "kind": "schedule_integration", "record_id": "<the other end>", "data": { "offset_minutes": 15 } }
// from either end (or "organization_id" for a kind that joins an organization). A bridge's own
// fields are changed, and a bridge removed, at /api/relations/<bridge id>.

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
  const db = getDb();

  const rows = await db
    .select()
    .from(recordRelationsTable)
    .where(
      or(
        eq(recordRelationsTable.sourceRecordId, id),
        eq(recordRelationsTable.targetRecordId, id),
      ),
    )
    .orderBy(recordRelationsTable.createdAt);

  // Batch-resolve record sources/targets (name + type label from header JSONB).
  const recordIds = [
    ...new Set(
      rows.flatMap((r) =>
        [r.sourceRecordId, r.targetRecordId].filter(
          (v): v is string => !!v && v !== id,
        ),
      ),
    ),
  ];
  const recordInfo = new Map<string, { name: string; type_label: string }>();
  if (recordIds.length) {
    const recRows = await db
      .select({
        id: recordTable.id,
        header: recordTable.header,
        typeApiName: recordTypeTable.apiName,
        typeLabel: recordTypeTable.label,
      })
      .from(recordTable)
      .innerJoin(
        recordTypeTable,
        eq(recordTable.recordTypeId, recordTypeTable.id),
      )
      .where(inArray(recordTable.id, recordIds));
    for (const rec of recRows) {
      const header = (rec.header ?? {}) as Record<string, unknown>;
      const name =
        typeof header.name === 'string'
          ? header.name
          : typeof header.Name === 'string'
            ? header.Name
            : rec.id;
      recordInfo.set(rec.id, {
        name,
        type_label: rec.typeLabel || rec.typeApiName,
      });
    }
  }

  const orgIds = [
    ...new Set(
      rows
        .map((r) => r.targetOrganizationId)
        .filter((v): v is string => !!v),
    ),
  ];
  const orgInfo = new Map<string, string>();
  if (orgIds.length) {
    const orgRows = await db
      .select({ id: organizationsTable.id, name: organizationsTable.name })
      .from(organizationsTable)
      .where(inArray(organizationsTable.id, orgIds));
    for (const org of orgRows) orgInfo.set(org.id, org.name);
  }

  const outbound = rows
    .filter((r) => r.sourceRecordId === id)
    .map((r) =>
      r.targetRecordId
        ? {
            id: r.id,
            direction: 'outbound' as const,
            target_record_id: r.targetRecordId,
            target_name:
              recordInfo.get(r.targetRecordId)?.name ?? r.targetRecordId,
            target_type_label: recordInfo.get(r.targetRecordId)?.type_label,
            target_kind: 'record' as const,
            relation_kind: r.relationKind,
            data: r.data ?? {},
          }
        : {
            id: r.id,
            direction: 'outbound' as const,
            target_organization_id: r.targetOrganizationId ?? '',
            target_name:
              orgInfo.get(r.targetOrganizationId ?? '') ??
              r.targetOrganizationId ??
              '',
            target_kind: 'organization' as const,
            relation_kind: r.relationKind,
            data: r.data ?? {},
          },
    );
  const inbound = rows
    .filter((r) => r.targetRecordId === id)
    .map((r) => ({
      id: r.id,
      direction: 'inbound' as const,
      source_record_id: r.sourceRecordId,
      source_name: recordInfo.get(r.sourceRecordId)?.name ?? r.sourceRecordId,
      source_type_label: recordInfo.get(r.sourceRecordId)?.type_label,
      relation_kind: r.relationKind,
      data: r.data ?? {},
    }));

  const related = await relatedGroups(id);
  const otherIds = new Set((related?.other ?? []).map((b) => b.id));
  return NextResponse.json({
    data: {
      outbound,
      inbound,
      groups: related?.groups ?? [],
      used_by: related?.used_by ?? null,
      other: [...outbound, ...inbound].filter((row) => otherIds.has(row.id)),
    },
  });
}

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
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } }, { status: 400 });
  }
  const result = await addBridge(id, body);
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  }
  return NextResponse.json({ data: result.bridge }, { status: 201 });
}
