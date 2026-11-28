/**
 * Record notices (1.0.30): what staff should know about an open record that its own fields don't
 * say, with the steps to put it right. Read by `GET /api/records/<id>/notices` and shown in a box
 * at the top of the open record.
 *
 *   Shipments   the invoice changed after the shipment was made (shipments.ts); the shipment is on
 *               the never-post list (shipped before stock was kept)
 */
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import { foldRecordTypeApiName } from "@/lib/catalog/name-aliases";
import type { RecordNotice } from "@/lib/records/shipments";

export type { RecordNotice };

export async function recordNotices(record: RecordInstance): Promise<RecordNotice[]> {
  const type = foldRecordTypeApiName(record.type_api_name);
  const out: RecordNotice[] = [];
  if (type === "production_shipment") {
    const { shipmentNotices } = await import("@/lib/records/shipments");
    out.push(...(await shipmentNotices(record)));
    const { isPostingSkipped } = await import("@/lib/stock/ledger");
    if (await isPostingSkipped(record.id).catch(() => false)) {
      out.push({
        code: "SHIPPED_BEFORE_STOCK",
        level: "info",
        message: "This shipment left before stock was kept (before version 1.0.30), so it takes nothing out of stock, whatever is saved on it.",
      });
    }
  }
  return out;
}
