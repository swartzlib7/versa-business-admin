/**
 * 1.0.30 (state_stock.md §6.5, decision 12): when a record's lines go out of stock, the cost each
 * went out at is written to the line it came from, if that line has no cost yet. Shipments: a
 * shipment line made from an invoice line fills that invoice line's Unit cost with the product's
 * average cost, so the invoice's Cost total and Margin calculate. A cost already there is never
 * changed, and un-posting the shipment does not clear it.
 */
import { adapter } from "@/lib/data/adapter";
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import { roundCost } from "@/lib/stock/cost";
import { readMovements, stockPostingOf } from "@/lib/stock/ledger";

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

/** Returns how many source lines got a cost. */
export async function writeCostBack(record: RecordInstance): Promise<number> {
  const cfg = stockPostingOf(record.type_api_name)?.cost_back;
  if (!cfg || !adapter.getRecord || !adapter.updateRecord) return 0;
  const sourceId = text(record.data?.[cfg.record_field]);
  if (!sourceId) return 0;
  // What each of this record's lines went out at (its live movements).
  const movements = await readMovements({ source: record.id, limit: 1000 });
  const reversed = new Set(movements.map((m) => m.reverses_id).filter(Boolean));
  const costOfLine = new Map<string, number>();
  for (const m of movements) {
    if (m.kind === "reversal" || reversed.has(m.id) || m.cost_unknown || !(m.qty < 0)) continue;
    if (m.source_line_id) costOfLine.set(m.source_line_id, m.unit_cost);
  }
  // 1.0.32: the movement's cost is per stock unit; the source line's cost is per ITS unit. A line
  // shipped as "2 box" of 10 each went out as 20: the cost of one box is 10 × the unit cost.
  const posting = stockPostingOf(record.type_api_name);
  const typedQty = posting?.qty_fallback_field;
  const costOfSource = new Map<string, number>();
  for (const line of record.lines ?? []) {
    const from = text(line.data?.[cfg.line_field]);
    const cost = costOfLine.get(line.id);
    if (!from || cost === undefined || costOfSource.has(from)) continue;
    const stockQty = Number(text(line.data?.[posting?.qty_field ?? ""]));
    const typed = typedQty ? Number(text(line.data?.[typedQty])) : NaN;
    const factor = stockQty > 0 && typed > 0 ? stockQty / typed : 1;
    costOfSource.set(from, cost * factor);
  }
  if (!costOfSource.size) return 0;
  const source = await adapter.getRecord(sourceId);
  if (!source) return 0;
  let filled = 0;
  const lines = (source.lines ?? []).map((line) => {
    const cost = costOfSource.get(line.id);
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(line.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
    if (cost !== undefined && text(data[cfg.unit_cost_field]) === "") {
      data[cfg.unit_cost_field] = String(roundCost(cost));
      filled++;
    }
    return { id: line.id, line_group: line.line_group ?? undefined, data };
  });
  if (!filled) return 0;
  const { prepareRecordWrite, afterRecordWrite } = await import("@/lib/records/pipeline");
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(source.data ?? {})) data[k] = v === null || v === undefined ? "" : String(v);
  data.updated_at = new Date().toISOString();
  const prepared = await prepareRecordWrite({ typeApiName: source.type_api_name, data, lines, current: source, checkFields: false });
  if (!prepared.ok) {
    console.warn(`Stock: could not write the cost back to ${source.name}: ${prepared.message}`);
    return 0;
  }
  const result = await adapter.updateRecord(source.id, { data: prepared.data, lines: prepared.lines ?? lines });
  if (!result.ok) return 0;
  await afterRecordWrite(result.instance, source);
  return filled;
}
