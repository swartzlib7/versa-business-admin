/**
 * Record actions (1.0.15, state_records_pipeline.md § Actions): Clone (any
 * record type), Convert to invoice (Transactions) and Create shipment (an
 * invoice, 1.0.26). Each creates the new record through the save pipeline,
 * like any other write.
 */
import { randomUUID } from "node:crypto";
import { adapter } from "@/lib/data/adapter";
import { listFieldDefinitions, unusedRetiredFields } from "@/lib/fixtures/catalog";
import { createInstance, getInstance, updateInstance, type RecordInstance } from "@/lib/fixtures/record-instances";
import { getRecordType } from "@/lib/fixtures/record-types";
import { afterRecordWrite, isIntegrated, objectFor, prepareRecordWrite, type WriteLine } from "@/lib/records/pipeline";

export type ActionResult =
  | { ok: true; instance: RecordInstance }
  | { ok: false; status: number; code: string; message: string };

const AUDIT = ["id", "external_id", "created_by", "created_at", "last_modified_by", "updated_at"];

async function getRecord(id: string): Promise<RecordInstance | null> {
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

/** Header and lines copied for a new record: new line ids, links between lines kept. */
function copyContent(source: RecordInstance): { data: Record<string, string>; lines: WriteLine[] } {
  const fields = listFieldDefinitions(objectFor(source.type_api_name));
  const drop = new Set([
    ...AUDIT,
    ...fields.filter((f) => f.read_only).map((f) => f.api_name),
    // 1.0.26: a copy takes the next number, not the source's.
    ...fields.filter((f) => f.auto_number).map((f) => f.api_name),
  ]);
  // 1.0.35: a retired field's value stays on the record that holds it; a copy starts without it,
  // on the record and on its lines (1.0.36). Only fields nothing uses any more: one that code
  // still writes (a Driver Pairing's Record mode) is copied like any other.
  const retired = new Set(unusedRetiredFields(objectFor(source.type_api_name)).map((f) => f.api_name));
  for (const name of retired) drop.add(name);
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(source.data ?? {})) if (!drop.has(k)) data[k] = String(v ?? "");
  // Lines get new ids; a line that points at another line (e.g. a parent task) follows the copy.
  const idMap = new Map((source.lines ?? []).map((line) => [line.id, randomUUID()]));
  // A copy does not take another share of a bill: allocation links start empty.
  const allocationLinks = fields.filter((f) => f.allocation).map((f) => f.api_name);
  const lines: WriteLine[] = (source.lines ?? []).map((line) => {
    const lineData: Record<string, string> = {};
    for (const [k, v] of Object.entries(line.data ?? {})) {
      if (retired.has(k)) continue;
      const text = String(v ?? "");
      lineData[k] = allocationLinks.includes(k) ? "" : (idMap.get(text) ?? text);
    }
    return { id: idMap.get(line.id), line_group: line.line_group, data: lineData };
  });
  return { data, lines };
}

type Target = Pick<RecordInstance, "type_api_name" | "parent_kind" | "parent_api_name" | "org_id">;

async function createThroughPipeline(
  source: Target,
  name: string,
  status: string,
  data: Record<string, string>,
  lines: WriteLine[],
  userId: string | null,
  checkFields = false,
): Promise<ActionResult> {
  const stamped = {
    ...data,
    ...(userId ? { created_by: userId, last_modified_by: userId } : {}),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const prepared = await prepareRecordWrite({ typeApiName: source.type_api_name, data: stamped, lines, current: null, checkFields });
  if (!prepared.ok) return { ok: false, status: 400, code: prepared.code, message: prepared.message };
  const input = {
    type_api_name: source.type_api_name,
    parent_kind: source.parent_kind,
    parent_api_name: source.parent_api_name,
    name,
    status,
    data: prepared.data,
    lines: prepared.lines ?? lines,
    ...(source.org_id ? { org_id: source.org_id } : {}),
  };
  const result = adapter.createRecord
    ? await adapter.createRecord(input, { createdBy: userId })
    : createInstance(input);
  if (!result.ok) return { ok: false, status: 400, code: result.code, message: result.message };
  await afterRecordWrite(result.instance, null);
  return { ok: true, instance: result.instance };
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Clone any record: "Copy of …", new id, audit reset, External ID cleared. */
export async function cloneRecord(id: string, userId: string | null): Promise<ActionResult> {
  const source = await getRecord(id);
  if (!source) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  const { data, lines } = copyContent(source);
  let status = source.status;
  if (source.type_api_name === "treasury_transaction") {
    // A copied document starts as a draft of its own.
    for (const k of ["document_number", "paid_date", "converted_from_id"]) delete data[k];
    data.status = "draft";
    status = "draft";
  }
  // 1.0.29: a copy of a record that moves stock (a receipt, a count) starts unposted.
  const posting = getRecordType(source.type_api_name)?.stock_posting;
  if (posting) {
    const statusField = listFieldDefinitions(objectFor(source.type_api_name)).find((f) => f.api_name === posting.status_field);
    const start = statusField?.default_value ?? "";
    data[posting.status_field] = start;
    if (posting.status_field === "status") status = start;
  }
  const name = `Copy of ${source.name || "record"}`;
  data.name = name;
  return createThroughPipeline(source, name, status, data, lines, userId);
}

/** Quote or estimate -> invoice. Not for integrated records (Wave owns those). */
export async function convertToInvoice(id: string, userId: string | null): Promise<ActionResult> {
  const source = await getRecord(id);
  if (!source) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  if (source.type_api_name !== "treasury_transaction") {
    return { ok: false, status: 400, code: "NOT_A_TRANSACTION", message: "Only Treasury transactions convert to an invoice." };
  }
  const kind = String(source.data?.document_kind ?? "");
  if (kind !== "quote" && kind !== "estimate") {
    return { ok: false, status: 400, code: "NOT_CONVERTIBLE", message: "Only a quote or an estimate converts to an invoice." };
  }
  if (isIntegrated(source.data)) {
    return {
      ok: false,
      status: 409,
      code: "INTEGRATED",
      message: "This record came from an integration (it has an External ID). Convert it there, not in VBA.",
    };
  }
  if (String(source.data?.status ?? "") === "converted") {
    return { ok: false, status: 409, code: "ALREADY_CONVERTED", message: "This estimate is already converted to an invoice." };
  }
  const { data, lines } = copyContent(source);
  for (const k of ["document_number", "paid_date", "expiry_date", "due_date"]) delete data[k];
  // "Bracket estimate" -> "Bracket invoice"; otherwise "<name> (invoice)".
  const invoiceName = /\b(estimate|quote)\b/i.test(source.name)
    ? source.name.replace(/\b(estimate|quote)\b/i, (w) => (w[0] === w[0].toUpperCase() ? "Invoice" : "invoice"))
    : `${source.name} (invoice)`;
  Object.assign(data, {
    document_kind: "invoice",
    status: "draft",
    transaction_date: today(),
    converted_from_id: source.id,
    name: invoiceName,
  });
  const created = await createThroughPipeline(source, invoiceName, "draft", data, lines, userId);
  if (!created.ok) return created;
  const marked = { ...(source.data ?? {}), status: "converted", updated_at: new Date().toISOString(), ...(userId ? { last_modified_by: userId } : {}) };
  if (adapter.updateRecord) {
    const result = await adapter.updateRecord(source.id, { status: "converted", data: marked });
    // 1.0.20: the estimate marked Converted is a change like any other for integrations.
    if (result.ok) {
      const { queueRecordChange } = await import("@/lib/integrations/queue");
      await queueRecordChange(result.instance, "upsert").catch((err) => console.warn("Integration queue failed for", source.id, err));
    }
  } else updateInstance(source.id, { status: "converted", data: marked });
  return created;
}

/**
 * Invoice -> shipment (1.0.26, shipments.ts): a Draft shipment of what the invoice still owes.
 * Integrated invoices (from Wave) ship too: the shipment is VBA's own record.
 */
export async function createShipmentFromInvoice(id: string, userId: string | null): Promise<ActionResult> {
  const source = await getRecord(id);
  if (!source) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  const { SHIPMENT_TYPE, buildShipmentFromInvoice } = await import("@/lib/records/shipments");
  const built = await buildShipmentFromInvoice(source);
  if (!built.ok) return built;
  const target = { type_api_name: SHIPMENT_TYPE, parent_kind: "faculty", parent_api_name: "production", org_id: source.org_id };
  return createThroughPipeline(target, built.name, "draft", built.data, built.lines, userId, true);
}

/** Vendor bill -> Stock Receipt (1.0.29, state_stock.md §6.1): a Draft receipt of what the bill still has to receive. */
export async function receiveStockFromBill(id: string, userId: string | null): Promise<ActionResult> {
  const source = await getRecord(id);
  if (!source) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  const { RECEIPT_TYPE, buildReceiptFromBill } = await import("@/lib/stock/actions");
  const built = await buildReceiptFromBill(source);
  if (!built.ok) return built;
  const target = { type_api_name: RECEIPT_TYPE, parent_kind: "faculty", parent_api_name: "production", org_id: source.org_id };
  return createThroughPipeline(target, built.name, "draft", built.data, built.lines, userId, true);
}

/**
 * 1.0.30 (state_shipments.md §8): a shipment not yet shipped takes its lines from its invoice again,
 * after the invoice was corrected. Saved through the pipeline like any other change.
 */
export async function shipmentLinesFromInvoice(id: string, userId: string | null): Promise<ActionResult> {
  const current = await getRecord(id);
  if (!current || !adapter.updateRecord) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  const { retakeLinesFromInvoice } = await import("@/lib/records/shipments");
  const built = await retakeLinesFromInvoice(current);
  if (!built.ok) return built;
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(current.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
  if (userId) data.last_modified_by = userId;
  data.updated_at = new Date().toISOString();
  const prepared = await prepareRecordWrite({ typeApiName: current.type_api_name, data, lines: built.lines, current });
  if (!prepared.ok) return { ok: false, status: 400, code: prepared.code, message: prepared.message };
  const result = await adapter.updateRecord(id, { data: prepared.data, lines: prepared.lines ?? built.lines });
  if (!result.ok) return { ok: false, status: 400, code: result.code, message: result.message };
  await afterRecordWrite(result.instance, current);
  return { ok: true, instance: result.instance };
}

/**
 * 1.0.31 (state_stock.md §6.2): a production run not yet Done fills its material lines from its
 * product's Bill of Materials for the quantity made. Planned is the bill's figure; a Used that
 * staff changed is kept. Saved through the pipeline like any other change.
 */
export async function fillRunMaterials(id: string, userId: string | null): Promise<ActionResult> {
  const current = await getRecord(id);
  if (!current || !adapter.updateRecord) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  const cfg = getRecordType(current.type_api_name)?.stock_posting;
  if (cfg?.kind !== "run" || !cfg.output) {
    return { ok: false, status: 400, code: "NOT_A_RUN", message: "Only a production run is filled from a Bill of Materials." };
  }
  const status = String(current.data?.[cfg.status_field] ?? current.status ?? "");
  if (cfg.post_values.includes(status)) {
    return { ok: false, status: 409, code: "STOCK_POSTED", message: `This run is ${status}: its materials have left stock. Set Status back first, then fill it again.` };
  }
  const productId = String(current.data?.[cfg.output.product_field] ?? "").trim();
  const product = productId ? await getRecord(productId) : null;
  if (!product) return { ok: false, status: 400, code: "NO_PRODUCT", message: "Choose the Product and the Quantity made first." };
  const { bomOf } = await import("@/lib/stock/production");
  if (!bomOf(product).length) {
    return { ok: false, status: 409, code: "NO_BILL_OF_MATERIALS", message: `${product.name} has no Bill of Materials. Add its materials on the product (Production → Products), or add the material lines here by hand.` };
  }
  if (!(Number(String(current.data?.[cfg.output.qty_field] ?? "")) > 0)) {
    return { ok: false, status: 400, code: "NO_QUANTITY", message: "Enter the Quantity made first: the materials are worked out from it." };
  }
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(current.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
  if (userId) data.last_modified_by = userId;
  data.updated_at = new Date().toISOString();
  const prepared = await prepareRecordWrite({ typeApiName: current.type_api_name, data, current, refillMaterials: true });
  if (!prepared.ok) return { ok: false, status: 400, code: prepared.code, message: prepared.message };
  const result = await adapter.updateRecord(id, { data: prepared.data, ...(prepared.lines ? { lines: prepared.lines } : {}) });
  if (!result.ok) return { ok: false, status: 400, code: result.code, message: result.message };
  await afterRecordWrite(result.instance, current);
  return { ok: true, instance: result.instance };
}

/** 1.0.32: does a button's condition hold for this record? `value`: any of these (commas); empty = the field is empty. */
export function conditionHolds(data: Record<string, unknown> | null | undefined, c: { field: string; value: string; not?: boolean }): boolean {
  const have = String(data?.[c.field] ?? "").trim();
  const want = String(c.value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
  const hit = want.length ? want.includes(have) : have === "";
  return c.not ? !hit : hit;
}

/**
 * 1.0.32: press a `set` button of the record's type: one header field takes the button's value,
 * saved through the pipeline like any edit.
 */
export async function runSetAction(id: string, key: string, userId: string | null): Promise<ActionResult> {
  const current = await getRecord(id);
  if (!current || !adapter.updateRecord) return { ok: false, status: 404, code: "NOT_FOUND", message: `Record '${id}' not found.` };
  const type = getRecordType(current.type_api_name);
  const action = (type?.actions ?? []).find((a) => a.key === key && a.set);
  if (!action?.set) return { ok: false, status: 400, code: "UNKNOWN_ACTION", message: `${type?.label ?? "This record type"} has no button "${key}" that sets a field.` };
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(current.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
  if (!("status" in data) && current.status) data.status = current.status;
  const off = [...(action.when ?? []).filter((c) => !conditionHolds(data, c)), ...(action.disabled_when ?? []).filter((c) => conditionHolds(data, c))];
  if (off.length) return { ok: false, status: 409, code: "ACTION_NOT_OFFERED", message: `"${action.label}" is not offered for this record as it stands (${off.map((c) => c.field).join(", ")}).` };
  data[action.set.field] = action.set.value;
  if (userId) data.last_modified_by = userId;
  data.updated_at = new Date().toISOString();
  const prepared = await prepareRecordWrite({ typeApiName: current.type_api_name, data, current });
  if (!prepared.ok) return { ok: false, status: 400, code: prepared.code, message: prepared.message };
  const result = await adapter.updateRecord(id, {
    ...(action.set.field === "status" ? { status: action.set.value } : {}),
    data: prepared.data,
    ...(prepared.lines ? { lines: prepared.lines } : {}),
  });
  if (!result.ok) return { ok: false, status: 400, code: result.code, message: result.message };
  await afterRecordWrite(result.instance, current);
  return { ok: true, instance: result.instance };
}
