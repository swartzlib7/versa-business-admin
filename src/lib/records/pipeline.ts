/**
 * Record save pipeline (1.0.15, state_records_pipeline.md § Architecture
 * decision). Every records write - create, update, add line, clone, convert -
 * goes through here, from the screen, the API, agents and scripts alike.
 *
 *   prepareRecordWrite (before saving)
 *     0. Only fields the type has (1.0.24, known-fields.ts); Required fields filled (1.0.28,
 *        required-check.ts, checked after the calculations); filtered lookups hold offered records
 *        (1.0.25, lookup-check.ts); Attachments hold stored files (1.0.23)
 *        New records: an empty Status takes the field's default (1.0.26). Number automatically
 *        fields can't be typed or changed (NUMBER_IS_AUTOMATIC); they are numbered in the insert
 *        itself (src/lib/db/record-numbers.ts)
 *     1. Statistics: derived header fields (Frequency start, Target per step); a statistic
 *        fed from a type with a ready feed takes it when Date and Value are empty (1.0.26)
 *        Shipments: each line from an invoice gets its Shipped before (1.0.26, shipments.ts)
 *        Print templates: a real target type and a layout that names real fields (1.0.27)
 *        Stock (1.0.29): posted records keep their stock lines (STOCK_POSTED); Unit fields take
 *        the product's units and fill the stock quantity; records being posted are checked
 *        (src/lib/stock/posting.ts). 1.0.30: Shipments post leniently (only stocked lines)
 *        Transactions (1.0.30): a line a shipped shipment was made from stays (LINE_ON_SHIPMENT)
 *     2. Integrated-record rule: a record with an External ID keeps what the
 *        integration wrote - steps 3-5 are skipped
 *     2b. Fields taken from a linked record (1.0.47, taken-from.ts): filled while empty
 *     3. Line Formula fields and calculated defaults, per line
 *     4. Header Summary fields (totals of the lines)
 *     5. Header Formula fields and calculated defaults
 *     6. Allocation: a bill's Allocated / Remaining, and the over-allocation
 *        check (a save is refused when it would take a bill past its total)
 *   afterRecordWrite (after saving)
 *     7. Bills this record allocates to get their Allocated / Remaining again
 *     8. Records that move stock post or reverse their movements (src/lib/stock/ledger.ts);
 *        lines that went out give their cost to the lines they came from (1.0.30, cost-back.ts);
 *        an organization the record uses in a Collaboration list gets that list's tick (1.0.53,
 *        organizations/use-ticks.ts); statistics fed by this record type are recomputed
 *
 * Future triggers / flows plug in as more steps here.
 */
import "@/lib/catalog/install-durable";
import { adapter } from "@/lib/data/adapter";
import { getValueSetByApiName, listAllFieldDefinitions, listFieldDefinitions, listValueSetItemsAll, type FieldDefinition } from "@/lib/fixtures/catalog";
import { getInstance, listInstances, updateInstance, type RecordInstance } from "@/lib/fixtures/record-instances";
import { getRecordType } from "@/lib/fixtures/record-types";
import { textValues } from "@/lib/records/text-values";
import { checkKnownFields } from "@/lib/records/known-fields";
import { deriveStatHeaderData } from "@/lib/statistics/model";
import { computeSummaryValues } from "@/lib/records/summary-fields";
import { applyRowCalculations, fieldsForPlacement } from "@/lib/records/calculated-fields";
import { refreshAfterRecordWrite } from "@/lib/statistics/record-source";
import { isSampleExternalId } from "@/lib/sample-data/pack";
import { groupFields, lineGroupKey, mainGroupKey, normaliseLineGroups } from "@/lib/records/line-groups";

export type WriteLine = { id?: string; line_group?: string; data: Record<string, string> };

export type PrepareResult =
  | { ok: true; data: Record<string, string>; lines?: WriteLine[] }
  | { ok: false; code: string; message: string };

const CENT = 0.01;
const money = (n: number) => String(Math.round(n * 100) / 100);
const num = (v: unknown) => {
  const n = Number(String(v ?? "").trim());
  return String(v ?? "").trim() !== "" && Number.isFinite(n) ? n : 0;
};

export function objectFor(typeApiName: string): string {
  return getRecordType(typeApiName)?.object_api_name || typeApiName;
}

/**
 * Integrated = came from another system (Wave today): it has an External ID.
 * Sample-pack records (`ba_sample:` ids, 1.0.16) are VBA's own and calculate
 * like any other record.
 */
export function isIntegrated(data: Record<string, unknown> | null | undefined): boolean {
  const id = String(data?.external_id ?? "").trim();
  return id !== "" && !isSampleExternalId(id);
}

async function getRecord(id: string): Promise<RecordInstance | null> {
  if (adapter.getRecord) return adapter.getRecord(id);
  return getInstance(id) ?? null;
}

async function listRecords(typeApiName: string): Promise<RecordInstance[]> {
  if (adapter.listRecords) return adapter.listRecords({ type_api_name: typeApiName });
  return listInstances({ type_api_name: typeApiName });
}

// ── Allocation (bill matching) ─────────────────────────────────────────────

type AllocationField = FieldDefinition & {
  allocation: NonNullable<FieldDefinition["allocation"]>;
  lookup_object_api_name: string;
};

function allocationFields(): AllocationField[] {
  return listAllFieldDefinitions().filter(
    (f): f is AllocationField => f.data_type === "lookup" && !!f.allocation && !!f.lookup_object_api_name,
  );
}

/** Sum of every line portion pointing at `targetId`, optionally leaving one record out. */
async function allocatedTo(targetId: string, targetObject: string, exceptRecordId?: string): Promise<number> {
  let total = 0;
  const byType = new Map<string, AllocationField[]>();
  for (const f of allocationFields()) {
    if (f.lookup_object_api_name !== targetObject) continue;
    byType.set(f.object_api_name, [...(byType.get(f.object_api_name) ?? []), f]);
  }
  for (const [type, fields] of byType) {
    for (const record of await listRecords(type)) {
      if (record.id === exceptRecordId) continue;
      for (const line of record.lines ?? []) {
        for (const f of fields) {
          if (String(line.data?.[f.api_name] ?? "") === targetId) total += num(line.data?.[f.allocation.amount_field]);
        }
      }
    }
  }
  return total;
}

/** The record's own lines: is any bill taken past its total? */
async function overAllocation(
  objectApiName: string,
  recordId: string | undefined,
  lines: WriteLine[],
): Promise<string | null> {
  const fields = allocationFields().filter((f) => f.object_api_name === objectApiName);
  for (const f of fields) {
    const mine = new Map<string, number>();
    for (const line of lines) {
      const target = String(line.data?.[f.api_name] ?? "").trim();
      if (target) mine.set(target, (mine.get(target) ?? 0) + num(line.data?.[f.allocation.amount_field]));
    }
    for (const [targetId, portion] of mine) {
      const target = await getRecord(targetId);
      if (!target) return `${f.label}: the linked record no longer exists.`;
      const total = num(target.data?.[f.allocation.target_total_field]);
      const others = await allocatedTo(targetId, f.lookup_object_api_name, recordId);
      if (others + portion > total + CENT) {
        const left = Math.max(0, total - others);
        return `${target.name || "That bill"} has ${money(left)} left to allocate; these lines take ${money(portion)}.`;
      }
    }
  }
  return null;
}

/** For a target type (a bill): its Allocated / Remaining, and the "Amount below allocated" check. */
async function allocationTotals(
  objectApiName: string,
  recordId: string | undefined,
  data: Record<string, string>,
): Promise<{ data: Record<string, string> } | { problem: string }> {
  const pointing = allocationFields().filter((f) => f.lookup_object_api_name === objectApiName);
  if (!pointing.length) return { data };
  const config = pointing[0].allocation;
  // Only records the lookup offers (e.g. document_kind = bill) carry allocation totals.
  const filter = pointing[0].lookup_filter;
  if (filter?.field && String(data[filter.field] ?? "") !== filter.value) {
    const cleared = { ...data, [config.target_allocated_field]: "" };
    if (config.target_remaining_field) cleared[config.target_remaining_field] = "";
    return { data: cleared };
  }
  // A new bill has nothing allocated yet.
  const allocated = recordId ? await allocatedTo(recordId, objectApiName) : 0;
  const total = num(data[config.target_total_field]);
  if (allocated > total + CENT) {
    return { problem: `The amount can't be lower than the ${money(allocated)} already allocated to lines.` };
  }
  const next = { ...data, [config.target_allocated_field]: money(allocated) };
  if (config.target_remaining_field) next[config.target_remaining_field] = money(total - allocated);
  return { data: next };
}

// ── The pipeline ───────────────────────────────────────────────────────────

export async function prepareRecordWrite(args: {
  typeApiName: string;
  data: Record<string, string>;
  /** Lines sent with this write (undefined = lines unchanged). */
  lines?: WriteLine[];
  /** The record as stored before this write (null for a new record). */
  current?: RecordInstance | null;
  /**
   * 1.0.24: refuse fields the type does not have (default). False only where nothing was typed:
   * copies of stored records (clone, convert), integration copies (the sender's own fields) and
   * the sample pack.
   */
  checkFields?: boolean;
  /** 1.0.49: the record's Status as sent beside `data` (it is the `status` field). Checked like the field. */
  status?: string;
  /** 1.0.31: fill a production run's materials from the Bill of Materials now (the button). */
  refillMaterials?: boolean;
}): Promise<PrepareResult> {
  const type = args.typeApiName;
  const object = objectFor(type);
  const fields = listFieldDefinitions(object);
  // 1.0.22: values are stored as text; a JSON list sent as a value is kept as its JSON text.
  let data = textValues(args.data);
  let lines = args.lines?.map((line) => ({ ...line, data: textValues(line.data) }));

  // 0. Only fields the type has (1.0.24).
  if (args.checkFields !== false) {
    const checked = checkKnownFields({
      object,
      label: getRecordType(type)?.label ?? type,
      data,
      lines,
      baseline: args.current?.data ?? null,
      baselineLines: args.current?.lines ?? null,
    });
    if (!checked.ok) return { ok: false, code: checked.code ?? "UNKNOWN_FIELD", message: checked.message };
    data = checked.data;
    lines = checked.lines;
    // 1.0.49 (OI-41): a pick list field, and the record's Status, holds a value of its pick list.
    if (fields.some((f) => (f.data_type === "picklist" || f.data_type === "multipicklist") && f.value_set_api_name)) {
      const { pickListProblem } = await import("@/lib/records/pick-list-check");
      const valuesOf = (name: string) => {
        const set = getValueSetByApiName(name);
        return set ? listValueSetItemsAll(set.id).map((i) => ({ api_value: i.api_value, label: i.label })) : null;
      };
      const sentStatus = String(args.status ?? "").trim();
      const problem = pickListProblem({
        fields,
        data: sentStatus ? { ...data, status: sentStatus } : data,
        lines,
        baseline: args.current ? { ...(args.current.data ?? {}), status: args.current.data?.status ?? args.current.status } : null,
        baselineLines: args.current?.lines ?? null,
        valuesOf,
        alsoAccepted: { status: (valuesOf("record_status") ?? []).map((v) => v.api_value) },
      });
      if (problem) return { ok: false, code: "NOT_IN_PICK_LIST", message: problem };
    }
    // 1.0.25: a filtered lookup holds a record its filter offers (only changed values are checked).
    if (fields.some((f) => f.data_type === "lookup" && f.lookup_filter)) {
      const { lookupFilterProblem } = await import("@/lib/records/lookup-check");
      const problem = await lookupFilterProblem({ object, data, lines, current: args.current });
      if (problem) return { ok: false, code: "LOOKUP_NOT_OFFERED", message: problem };
    }
  }

  // 1.0.29: several tables of lines (a Product's Units, Reorder Levels): each line in its group,
  // holding only its group's fields (line-groups.ts).
  const declaredGroups = getRecordType(type)?.line_groups ?? [];
  if (lines && declaredGroups.length) {
    const grouped = normaliseLineGroups({ fields, declared: declaredGroups, lines, stored: args.current?.lines ?? null });
    if (!grouped.ok) {
      if (args.checkFields !== false) return { ok: false, code: "LINE_GROUP_INVALID", message: grouped.message };
    } else lines = grouped.lines;
  }
  const mainGroup = mainGroupKey(fields);
  /** The lines fields of the line's own group (every lines field when the type has one group). */
  const lineFieldsOf = <F extends { api_name: string; zone_role?: "header" | "list" | null; line_group?: string | null }>(
    all: F[],
    line: { line_group?: string },
  ): F[] => (declaredGroups.length ? groupFields(all, lineGroupKey(line, mainGroup), mainGroup) : all);

  // Attachments (1.0.23): a changed Attachments field holds only files stored here, at most 10.
  if (fields.some((f) => f.data_type === "attachments")) {
    const { checkAttachmentFields } = await import("@/lib/records/record-files");
    const checked = checkAttachmentFields(object, data, args.current?.data);
    if (!checked.ok) return { ok: false, code: "VALIDATION_ERROR", message: checked.message };
  }

  // New records (1.0.26): an empty Status takes its default. (Number automatically fields get
  // their number in the insert itself: src/lib/db/record-numbers.ts.)
  if (!args.current) {
    const statusField = fields.find((f) => f.api_name === "status");
    if (!String(data.status ?? "").trim() && statusField?.default_value) data.status = statusField.default_value;
  }
  // 1.0.28: a new record's (or new line's) empty Required field takes its default value.
  if (args.checkFields !== false && fields.some((f) => f.is_required && f.default_value)) {
    const { fillRequiredDefaults } = await import("@/lib/records/required-check");
    if (!args.current) fillRequiredDefaults(object, data, "header");
    if (lines) {
      const known = new Set((args.current?.lines ?? []).map((l) => l.id));
      for (const line of lines) if (!line.id || !known.has(line.id)) fillRequiredDefaults(object, line.data, "list");
    }
  }
  // 1.0.26: a Number automatically field is the record's identity, given by VBA: never typed
  // on create, never changed after; an update that leaves it out keeps it. Copies (integration,
  // sample pack, Clone which empties it) skip this with checkFields: false.
  if (args.checkFields !== false) {
    for (const f of fields.filter((x) => x.auto_number && x.zone_role !== "list")) {
      const sent = String(data[f.api_name] ?? "").trim();
      const stored = String(args.current?.data?.[f.api_name] ?? "").trim();
      if (sent === stored) continue;
      if (args.current && sent === "") {
        data[f.api_name] = stored;
        continue;
      }
      return {
        ok: false,
        code: "NUMBER_IS_AUTOMATIC",
        message: `${f.label} is given by VBA when the record is first saved and can't be typed or changed ("${sent}" was sent). Leave it out. Nothing was saved.`,
      };
    }
  }

  // Stock (1.0.29, state_stock.md): a posted record keeps its stock lines (STOCK_POSTED); a copy of
  // a record that moves stock starts unposted; Unit fields take the product's units and work out
  // the quantity in its stock unit; a record being posted has what the ledger needs.
  const posting = getRecordType(type)?.stock_posting;
  if (posting || fields.some((f) => f.unit_of) || object === "production_product" || object === "location") {
    const { stockLockProblem, stockPrepare } = await import("@/lib/stock/posting");
    const locked = await stockLockProblem({ typeApiName: type, fields, data, lines, current: args.current });
    if (locked) return { ok: false, ...locked };
    if (posting && !args.current && args.checkFields === false) {
      const statusField = fields.find((f) => f.api_name === posting.status_field);
      data[posting.status_field] = statusField?.default_value ?? "";
    }
    // 1.0.31: a production run's material lines follow its product's Bill of Materials (production.ts).
    if (posting?.kind === "run") {
      const { prefillRunLines } = await import("@/lib/stock/production");
      const { isPostedStatus, postingStatus } = await import("@/lib/stock/ledger");
      const posted = isPostedStatus(posting, postingStatus(posting, { data, status: args.current?.status ?? "" }));
      lines = await prefillRunLines({ cfg: posting, fields, mainGroup: mainGroupKey(fields), data, lines, current: args.current, posted, force: args.refillMaterials });
    }
    const { applyUnitFields } = await import("@/lib/stock/units");
    const unitProblem = await applyUnitFields({
      fields,
      data,
      lines,
      lineFields: (line) => new Set(lineFieldsOf(fields, line).map((f) => f.api_name)),
    });
    if (unitProblem && args.checkFields !== false) return { ok: false, code: "UNIT_NOT_FOR_PRODUCT", message: unitProblem };
    if (args.checkFields !== false) {
      const problem = await stockPrepare({ typeApiName: type, object, fields, data, lines, current: args.current });
      if (problem) return { ok: false, ...problem };
    }
  }

  // Shipments (1.0.26): lines taken from an invoice count what earlier shipments sent.
  if (lines && object === "production_shipment") {
    const { withShippedBefore } = await import("@/lib/records/shipments");
    lines = await withShippedBefore(data, lines, args.current);
  }
  // 1.0.30: an invoice line a shipped shipment was made from stays (LINE_ON_SHIPMENT). Not for
  // integrated invoices: the system they come from decides their lines, and the shipment says so.
  if (lines && args.current && object === "treasury_transaction" && args.checkFields !== false && !isIntegrated(data)) {
    const { removedLineOnShipment } = await import("@/lib/records/shipments");
    const problem = await removedLineOnShipment(args.current, lines);
    if (problem) return { ok: false, ...problem };
  }

  // Print templates (1.0.27): a template prints a real type and its layout names real fields.
  if (object === "print_template") {
    const { printTemplateProblem } = await import("@/lib/print/layout-fields");
    const problem = printTemplateProblem(data);
    if (problem) return { ok: false, code: "PRINT_TEMPLATE_INVALID", message: `${problem} Nothing was saved.` };
  }

  // 1. Statistics derived fields
  if (type === "statistics") {
    // 1.0.26: a source type with a ready feed (Shipments: units shipped) fills Date and Value left empty.
    const feed = getRecordType(String(data.source_record_type ?? "").trim())?.statistic_feed;
    if (feed && !String(data.source_date_field ?? "").trim() && !String(data.source_value_field ?? "").trim()) {
      data.source_read_from = feed.read_from;
      data.source_date_field = feed.date_field;
      data.source_value_field = feed.value_field;
      if (feed.filter_field && !String(data.source_filter_field ?? "").trim()) {
        data.source_filter_field = feed.filter_field;
        data.source_filter_value = feed.filter_value ?? "";
      }
    }
    // 1.0.21: a statistic always has its own Time zone; a new one takes the install's.
    const { installTimeZone } = await import("@/lib/settings/install-time-zone");
    const { isTimeZone } = await import("@/lib/statistics/time-zone");
    const zone = String(data.time_zone ?? "").trim();
    if (zone && !isTimeZone(zone)) {
      return { ok: false, code: "VALIDATION_ERROR", message: `Time zone "${zone}" is not a zone name. Use one such as America/New_York or UTC.` };
    }
    // Left empty: keep the statistic's zone (clearing it never moves a graph), else the install's.
    data.time_zone = zone || String(args.current?.data?.time_zone ?? "").trim() || installTimeZone();
    data = deriveStatHeaderData(data, installTimeZone());
  }

  // 2-5. Calculations, unless the record is integrated
  if (!isIntegrated(data)) {
    // 1.0.47: fields that take their value from a linked record (a bill's Withhold % from its
    // Counterparty), before the calculations that read them.
    if (fields.some((f) => f.taken_from && f.active !== false)) {
      const { applyTakenFrom } = await import("@/lib/records/taken-from");
      await applyTakenFrom({
        fields,
        data,
        before: args.current?.data ?? null,
        lines,
        linesBefore: new Map((args.current?.lines ?? []).map((line) => [line.id, line.data ?? {}])),
        targetOf: async (lookup, id) => {
          const target = getRecordType(lookup.lookup_object_api_name ?? "")?.object_api_name || lookup.lookup_object_api_name || "";
          if (target === "organization") return adapter.getOrganization ? ((await adapter.getOrganization(id)) as unknown as Record<string, unknown> | null) : null;
          return ((await getRecord(id)) as unknown as Record<string, unknown> | null) ?? null;
        },
      });
    }
    const lineFields = fieldsForPlacement(fields, "list");
    if (lines) {
      const before = new Map((args.current?.lines ?? []).map((line) => [line.id, line.data ?? {}]));
      lines = lines.map((line) => ({
        ...line,
        data: applyRowCalculations(lineFieldsOf(lineFields, line), line.data, line.id ? before.get(line.id) ?? null : null),
      }));
    }
    const effective = lines ?? (args.current?.lines ?? []).map((line) => ({ data: line.data ?? {} }));
    if (fields.some((f) => f.data_type === "summary" && f.summary)) {
      data = { ...data, ...computeSummaryValues(fields, effective.map((line) => line.data)) };
    }
    data = applyRowCalculations(fieldsForPlacement(fields, "header"), data, args.current?.data ?? null);
  }

  // 1.0.31: a production run's cost figures (an estimate while open, the posted ones once Done).
  if (posting?.kind === "run") {
    const { runCostsStep } = await import("@/lib/stock/posting");
    await runCostsStep({ typeApiName: type, data, lines, current: args.current });
  }

  // 1.0.28: Required fields (after the calculations, which may fill them).
  if (args.checkFields !== false && fields.some((f) => f.is_required)) {
    const { requiredProblem } = await import("@/lib/records/required-check");
    const problem = requiredProblem({
      object,
      data,
      lines,
      current: args.current,
      lineFields: declaredGroups.length ? (line) => new Set(lineFieldsOf(fields, line).map((f) => f.api_name)) : undefined,
    });
    if (problem) return { ok: false, code: "REQUIRED_FIELD", message: problem };
  }

  // 6. Allocation: this record's lines, and this record as a bill.
  // 1.0.20: a copy received from another VBA install (External ID "<integration id>:<source id>")
  // keeps the source's figures: none of the invoices that allocate to it exist here.
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:./.test(String(data.external_id ?? ""))) {
    return { ok: true, data, lines };
  }
  const effectiveLines = lines ?? (args.current?.lines ?? []).map((line) => ({ id: line.id, data: line.data ?? {} }));
  const over = await overAllocation(object, args.current?.id, effectiveLines);
  if (over) return { ok: false, code: "OVER_ALLOCATED", message: over };
  const totals = await allocationTotals(object, args.current?.id, data);
  if ("problem" in totals) return { ok: false, code: "BELOW_ALLOCATED", message: totals.problem };
  data = totals.data;

  return { ok: true, data, lines };
}

/** Allocation targets (bill ids) referenced by a record's lines. */
function allocationTargets(record: RecordInstance | null | undefined): Array<{ id: string; type: string }> {
  if (!record) return [];
  const object = objectFor(record.type_api_name);
  const out = new Map<string, string>();
  for (const f of allocationFields().filter((x) => x.object_api_name === object)) {
    for (const line of record.lines ?? []) {
      const target = String(line.data?.[f.api_name] ?? "").trim();
      if (target) out.set(target, f.lookup_object_api_name);
    }
  }
  return [...out].map(([id, type]) => ({ id, type }));
}

/** Re-total one bill after a line pointing at it changed (writes the bill directly). */
async function refreshAllocationTarget(targetId: string): Promise<void> {
  const target = await getRecord(targetId);
  if (!target) return;
  const totals = await allocationTotals(objectFor(target.type_api_name), target.id, { ...(target.data ?? {}) });
  if ("problem" in totals) return; // over-allocated by an older save; leave it for the operator to see
  const changed = Object.entries(totals.data).some(([k, v]) => String(target.data?.[k] ?? "") !== v);
  if (!changed) return;
  if (adapter.updateRecord) {
    const result = await adapter.updateRecord(target.id, { data: totals.data });
    // 1.0.20: a re-totalled bill is a change like any other for integrations.
    if (result.ok) await queueForIntegrations(result.instance, "upsert");
  } else updateInstance(target.id, { data: totals.data });
}

export async function afterRecordWrite(
  saved: RecordInstance,
  previous?: RecordInstance | null,
): Promise<void> {
  // 7. Bills referenced before or after this write
  const targets = new Map<string, string>();
  for (const t of [...allocationTargets(previous), ...allocationTargets(saved)]) targets.set(t.id, t.type);
  for (const id of targets.keys()) {
    try {
      await refreshAllocationTarget(id);
    } catch (err) {
      console.warn("Allocation refresh failed for", id, err);
    }
  }
  // 8. 1.0.29: a record that moves stock brings the ledger in line with its status (ledger.ts).
  if (getRecordType(saved.type_api_name)?.stock_posting) {
    try {
      const { syncStockPosting } = await import("@/lib/stock/ledger");
      const synced = await syncStockPosting(saved, String(saved.data?.last_modified_by ?? "") || null);
      // 1.0.30: lines that went out give their cost to the lines they came from (cost-back.ts).
      if (synced.posted > 0) {
        const { writeCostBack } = await import("@/lib/stock/cost-back");
        await writeCostBack(saved);
        // 1.0.31: a run that posted gets the figures the ledger worked out.
        const cfg = getRecordType(saved.type_api_name)?.stock_posting;
        if (cfg?.kind === "run") {
          const { writeRunCosts } = await import("@/lib/stock/production");
          await writeRunCosts(saved, cfg);
        }
      }
    } catch (err) {
      console.warn("Stock posting failed for", saved.id, err);
    }
  }
  // 8a. 1.0.53: an organization the record uses in a Collaboration list it is not ticked for gets the tick.
  try {
    const { tickListsUsedBy } = await import("@/lib/organizations/use-ticks");
    await tickListsUsedBy(saved);
  } catch (err) {
    console.warn("Organization lists not ticked for", saved.id, err);
  }
  // 8b. Statistics fed by this type (or this statistic itself)
  await refreshAfterRecordWrite(saved.type_api_name, saved.id);
  // 9. 1.0.20: integrations that send this record (state_integrations.md §3.5)
  await queueForIntegrations(saved, "upsert");
}

async function queueForIntegrations(record: RecordInstance, action: "upsert" | "delete"): Promise<void> {
  try {
    const { queueRecordChange } = await import("@/lib/integrations/queue");
    await queueRecordChange(record, action);
  } catch (err) {
    console.warn("Integration queue failed for", record.id, err);
  }
}

/** After a delete: bills the record allocated to, and statistics fed by its type. */
export async function afterRecordDelete(deleted: RecordInstance): Promise<void> {
  for (const t of allocationTargets(deleted)) {
    try {
      await refreshAllocationTarget(t.id);
    } catch (err) {
      console.warn("Allocation refresh failed for", t.id, err);
    }
  }
  await refreshAfterRecordWrite(deleted.type_api_name, deleted.id);
  await queueForIntegrations(deleted, "delete");
}
