/**
 * Shipments (1.0.26, state_shipments.md). A shipment records what left in boxes for a customer.
 * Made from an invoice, each line keeps the invoice line it fills (`line_source_line_id`), so an
 * invoice can ship in several parts:
 *
 *   Ordered         the invoice line's quantity
 *   Shipped before  what this invoice's earlier shipments shipped of that line
 *   Shipped         what this shipment sends (starts as what is still owed)
 *   Backordered     Ordered - Shipped before - Shipped (a formula, never below 0)
 *
 * "Earlier" means created before this one; every status counts, so a Draft shipment already
 * holds its quantities and a second shipment never offers them again.
 *
 * 1.0.30: an invoice line ticked Information only is never shipped. An invoice line that a Shipped
 * or Delivered shipment was made from can't be removed (LINE_ON_SHIPMENT); a shipment whose lines
 * no longer match its invoice says so (shipmentNotices) and can take the lines again
 * (retakeLinesFromInvoice) while it is not shipped.
 */
import { adapter } from "@/lib/data/adapter";
import { listInstances, getInstance, type RecordInstance } from "@/lib/fixtures/record-instances";
import { foldRecordTypeApiName } from "@/lib/catalog/name-aliases";
import { isPrimaryAddress } from "@/lib/records/location-primary";
import { primaryOrganization } from "@/lib/organizations/primary-org";
import type { WriteLine } from "@/lib/records/pipeline";

export const SHIPMENT_TYPE = "production_shipment";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v));
  return text(v) !== "" && Number.isFinite(n) ? n : 0;
};
const qty = (n: number) => String(Math.round(n * 1000) / 1000);

async function listRecords(type: string): Promise<RecordInstance[]> {
  return adapter.listRecords ? adapter.listRecords({ type_api_name: type }) : listInstances({ type_api_name: type });
}

async function getRecord(id: string): Promise<RecordInstance | null> {
  return adapter.getRecord ? adapter.getRecord(id) : (getInstance(id) ?? null);
}

const createdOf = (r: RecordInstance) => text(r.data?.created_at) || text(r.created_at);

/**
 * Quantity per invoice line already on this invoice's other shipments. `before`: only shipments
 * created before that time (an existing shipment counts the ones made before it).
 */
export async function shippedBefore(
  invoiceId: string,
  opts: { exceptId?: string; before?: string } = {},
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!invoiceId) return out;
  for (const shipment of await listRecords(SHIPMENT_TYPE)) {
    if (shipment.id === opts.exceptId) continue;
    if (text(shipment.data?.source_invoice_id) !== invoiceId) continue;
    if (opts.before && !(createdOf(shipment) < opts.before)) continue;
    for (const line of shipment.lines ?? []) {
      const source = text(line.data?.line_source_line_id);
      if (source) out.set(source, (out.get(source) ?? 0) + num(line.data?.line_qty_shipped));
    }
  }
  return out;
}

/** Save pipeline step: each line taken from an invoice gets its Shipped before again. */
export async function withShippedBefore(
  data: Record<string, string>,
  lines: WriteLine[],
  current: RecordInstance | null | undefined,
): Promise<WriteLine[]> {
  const invoiceId = text(data.source_invoice_id);
  if (!invoiceId || !lines.some((line) => text(line.data.line_source_line_id))) return lines;
  const earlier = await shippedBefore(invoiceId, {
    exceptId: current?.id,
    before: current ? createdOf(current) || undefined : undefined,
  });
  return lines.map((line) => {
    const source = text(line.data.line_source_line_id);
    if (!source) return line;
    return { ...line, data: { ...line.data, line_qty_previous: qty(earlier.get(source) ?? 0) } };
  });
}

type Built =
  | { ok: true; name: string; data: Record<string, string>; lines: WriteLine[] }
  | { ok: false; status: number; code: string; message: string };

/** The Location to ship to or from: the organization's Primary address, else its only one. */
async function locationFor(orgId: string): Promise<string> {
  if (!orgId) return "";
  const mine = (await listRecords("location")).filter((row) => text(row.data?.organization_id) === orgId);
  return (mine.find((row) => isPrimaryAddress(row.data?.is_primary)) ?? (mine.length === 1 ? mine[0] : undefined))?.id ?? "";
}

/** SKU for a line: the product's own SKU, else its only variant's. */
function skuOf(product: RecordInstance | null): string {
  if (!product) return "";
  const own = text(product.data?.sku);
  if (own) return own;
  const variants = (product.lines ?? []).filter((line) => text(line.data?.sku) || text(line.data?.variant_name));
  if (variants.length !== 1) return "";
  return [text(variants[0].data?.variant_name), text(variants[0].data?.sku)].filter(Boolean).join(" · ");
}

const truthy = (v: unknown) => /^(true|1|yes)$/i.test(text(v));
const SHIPPED = new Set(["shipped", "delivered"]);
const isInvoice = (r: RecordInstance) =>
  foldRecordTypeApiName(r.type_api_name) === "treasury_transaction" && text(r.data?.document_kind) === "invoice";

/**
 * The invoice lines that ship: those with a Product (if none has one, every line), with a
 * quantity, and not ticked Information only (1.0.30).
 */
export function shippableInvoiceLines(invoice: RecordInstance): NonNullable<RecordInstance["lines"]> {
  const lines = (invoice.lines ?? []).filter((line) => !truthy(line.data?.line_info_only));
  const withProduct = lines.filter((line) => text(line.data?.line_product_id));
  return (withProduct.length ? withProduct : lines).filter((line) => num(line.data?.line_quantity) > 0);
}

type OwedLines = { ok: true; lines: WriteLine[] } | { ok: false; status: number; code: string; message: string };

/** Shipment lines for what the invoice still owes, not counting shipment `exceptId`. */
async function owedLines(invoice: RecordInstance, exceptId?: string): Promise<OwedLines> {
  const candidates = shippableInvoiceLines(invoice);
  if (!candidates.length) {
    return { ok: false, status: 409, code: "NOTHING_TO_SHIP", message: "This invoice has no lines with a quantity to ship." };
  }
  const earlier = await shippedBefore(invoice.id, { exceptId });
  const products = new Map<string, RecordInstance | null>();
  const lines: WriteLine[] = [];
  for (const line of candidates) {
    const ordered = num(line.data?.line_quantity);
    const before = earlier.get(line.id) ?? 0;
    const owed = ordered - before;
    if (owed <= 0) continue;
    const productId = text(line.data?.line_product_id);
    if (productId && !products.has(productId)) products.set(productId, await getRecord(productId));
    const product = productId ? products.get(productId) ?? null : null;
    lines.push({
      data: {
        line_product_id: productId,
        line_sku: skuOf(product),
        line_description: text(line.data?.line_description) || text(product?.name),
        line_qty_ordered: qty(ordered),
        line_qty_previous: qty(before),
        line_qty_shipped: qty(owed),
        // 1.0.32: the invoice line's unit (quantities on the shipment line are in it too).
        ...(text(line.data?.line_uom) ? { line_uom: text(line.data?.line_uom) } : {}),
        line_source_line_id: line.id,
      },
    });
  }
  if (!lines.length) {
    return { ok: false, status: 409, code: "NOTHING_TO_SHIP", message: "Every line of this invoice is already on a shipment. Nothing is left to ship." };
  }
  return { ok: true, lines };
}

/**
 * A new shipment for what an invoice still owes. The invoice's lines with a Product are shipped
 * (if none has a Product, every line with a quantity); lines already fully shipped are left out.
 */
export async function buildShipmentFromInvoice(invoice: RecordInstance): Promise<Built> {
  if (!isInvoice(invoice)) {
    return { ok: false, status: 400, code: "NOT_AN_INVOICE", message: "Only an invoice (a Transaction with Document kind Invoice) can be shipped." };
  }
  const owed = await owedLines(invoice);
  if (!owed.ok) return owed;
  const lines = owed.lines;
  const customer = text(invoice.data?.counterparty_organization_id);
  let issuer = text(invoice.data?.issuer_organization_id);
  if (!issuer && adapter.listOrganizations) issuer = primaryOrganization(await adapter.listOrganizations())?.id ?? "";
  const number = text(invoice.data?.document_number);
  const name = `Shipment for ${number ? `invoice ${number}` : invoice.name || "invoice"}`;
  const data: Record<string, string> = {
    name,
    status: "draft",
    source_invoice_id: invoice.id,
    customer_org_id: customer,
    ship_to_location_id: await locationFor(customer),
    ship_from_location_id: await locationFor(issuer),
  };
  const project = text(invoice.data?.project_id);
  if (project) data.project_id = project;
  for (const [k, v] of Object.entries(data)) if (!v) delete data[k];
  return { ok: true, name, data, lines };
}

// ── 1.0.30: correcting an invoice that has shipments ────────────────────────

const numberOf = (shipment: RecordInstance) => text(shipment.data?.shipment_number) || shipment.name || "a shipment";

/**
 * LINE_ON_SHIPMENT: an invoice line that a Shipped or Delivered shipment was made from can't be
 * removed (the shipment would point at nothing). Lines on a Draft or Packed shipment may go: that
 * shipment then shows a notice and takes its lines again.
 */
export async function removedLineOnShipment(
  invoice: RecordInstance,
  sentLines: WriteLine[],
): Promise<{ code: string; message: string } | null> {
  if (!isInvoice(invoice)) return null;
  const kept = new Set(sentLines.map((line) => text(line.id)).filter(Boolean));
  const removed = new Map((invoice.lines ?? []).filter((line) => !kept.has(line.id)).map((line) => [line.id, line]));
  if (!removed.size) return null;
  const hits: string[] = [];
  for (const shipment of await listRecords(SHIPMENT_TYPE)) {
    if (text(shipment.data?.source_invoice_id) !== invoice.id) continue;
    if (!SHIPPED.has(text(shipment.data?.status) || text(shipment.status))) continue;
    if ((shipment.lines ?? []).some((line) => removed.has(text(line.data?.line_source_line_id)))) hits.push(numberOf(shipment));
  }
  if (!hits.length) return null;
  const list = [...new Set(hits)].join(", ");
  return {
    code: "LINE_ON_SHIPMENT",
    message:
      `A line you removed was shipped on ${list}. To correct this invoice: 1) set ${hits.length === 1 ? "that shipment" : "those shipments"} back to Draft ` +
      `(that returns the stock); 2) change the invoice; 3) on the shipment, click "Take the lines from the invoice again" and check Shipped; ` +
      `4) set it to Shipped again. Nothing was saved.`,
  };
}

export type RecordNotice = { code: string; level: "warning" | "info"; message: string; steps?: string[] };

/** What staff should know about an open shipment: does it still match its invoice? */
export async function shipmentNotices(shipment: RecordInstance): Promise<RecordNotice[]> {
  const invoiceId = text(shipment.data?.source_invoice_id);
  if (!invoiceId) return [];
  const fromInvoice = (shipment.lines ?? []).filter((line) => text(line.data?.line_source_line_id));
  if (!fromInvoice.length) return [];
  const invoice = await getRecord(invoiceId);
  const shipped = SHIPPED.has(text(shipment.data?.status) || text(shipment.status));
  const steps = shipped
    ? [
        "Set this shipment's Status back to Draft (that returns its stock).",
        'Click "Take the lines from the invoice again".',
        "Check Shipped and the boxes on each line.",
        "Set Status to Shipped again.",
      ]
    : ['Click "Take the lines from the invoice again".', "Check Shipped and the boxes on each line."];
  if (!invoice) {
    return [{ code: "INVOICE_GONE", level: "warning", message: "The invoice this shipment was made from no longer exists. Its lines stay as they are; Shipped before is no longer worked out." }];
  }
  const byId = new Map((invoice.lines ?? []).map((line) => [line.id, line]));
  const ships = new Set(shippableInvoiceLines(invoice).map((line) => line.id));
  let gone = 0;
  let changed = 0;
  for (const line of fromInvoice) {
    const source = byId.get(text(line.data?.line_source_line_id));
    if (!source || !ships.has(source.id)) gone++;
    else if (text(source.data?.line_product_id) !== text(line.data?.line_product_id) || num(source.data?.line_quantity) !== num(line.data?.line_qty_ordered)) changed++;
  }
  if (!gone && !changed) return [];
  const number = text(invoice.data?.document_number) || invoice.name;
  const parts = [
    gone ? `${gone} line${gone === 1 ? "" : "s"} no longer on the invoice (removed, or marked Information only)` : "",
    changed ? `${changed} line${changed === 1 ? "" : "s"} with another product or quantity there` : "",
  ].filter(Boolean);
  return [
    {
      code: "INVOICE_CHANGED",
      level: "warning",
      message: `Invoice ${number} changed after this shipment was made: ${parts.join("; ")}.`,
      steps,
    },
  ];
}

/** A shipment not yet shipped takes its lines from its invoice again (what the invoice still owes). */
export async function retakeLinesFromInvoice(shipment: RecordInstance): Promise<OwedLines> {
  if (foldRecordTypeApiName(shipment.type_api_name) !== SHIPMENT_TYPE) {
    return { ok: false, status: 400, code: "NOT_A_SHIPMENT", message: "Only a shipment takes lines from an invoice." };
  }
  const invoiceId = text(shipment.data?.source_invoice_id);
  if (!invoiceId) return { ok: false, status: 400, code: "NO_INVOICE", message: "This shipment has no Invoice. Choose its Invoice first." };
  const status = text(shipment.data?.status) || text(shipment.status);
  if (SHIPPED.has(status)) {
    return { ok: false, status: 409, code: "SHIPMENT_SHIPPED", message: `This shipment is ${status}. Set its Status back to Draft first (that returns its stock), then take the lines again.` };
  }
  const invoice = await getRecord(invoiceId);
  if (!invoice || !isInvoice(invoice)) {
    return { ok: false, status: 409, code: "NO_INVOICE", message: "The invoice this shipment was made from no longer exists." };
  }
  return owedLines(invoice, shipment.id);
}

/** 1.0.32: an invoice with shipments is not deleted (409 INVOICE_HAS_SHIPMENTS): delete or re-point them first. */
export async function invoiceDeleteProblem(record: RecordInstance): Promise<{ code: string; message: string } | null> {
  if (!isInvoice(record)) return null;
  const mine = (await listRecords(SHIPMENT_TYPE)).filter((s) => text(s.data?.source_invoice_id) === record.id);
  if (!mine.length) return null;
  const list = mine.map(numberOf).slice(0, 6).join(", ");
  return {
    code: "INVOICE_HAS_SHIPMENTS",
    message: `${record.name || "This invoice"} has ${mine.length} shipment${mine.length === 1 ? "" : "s"} (${list}). Delete ${mine.length === 1 ? "it" : "them"} first, or set the invoice's Status to show it is no longer wanted and keep it.`,
  };
}
