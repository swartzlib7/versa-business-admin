"use client";

/**
 * A product's stock (1.0.29, state_stock.md §9): on hand, average cost and value; per Location with
 * reorder levels and flags; the last movements with their documents. Read from the stock ledger
 * (GET /api/stock/products/<id>); nothing here is typed.
 */
import { useEffect, useState } from "react";
import { useTwinSlot } from "@/components/zones/twin-slot-context";
import { FLAG_CLASS, FLAG_LABEL, fmtMoney, fmtQty, fmtUnitCost } from "@/components/stock/format";

type Row = { location_id: string; location: string; qty: number; unit: string; reorder_level: number | null; value: number; flags: string[] };
type Move = { id: string; posted_at: string; document: string; document_type_label: string; kind: string; location: string; qty: number; unit_cost: number; reverses_id: string };
type Stock = {
  product: { stock_unit: string; stocked: boolean; units: Array<{ unit: string; factor: number }> };
  locations: Row[];
  totals: { qty: number; value: number; avg_cost: number; has_cost: boolean; check_cost: boolean };
  movements: Move[];
  bom?: { lines: Array<{ product_id: string; product: string; qty: number; unit: string; avg_cost: number; cost: number; has_cost: boolean; has_bom: boolean }>; cost_per_one: number; complete: boolean };
  used_in?: Array<{ product_id: string; product: string; qty: number; unit: string }>;
};

const KIND_LABEL: Record<string, string> = {
  receipt: "Received",
  count: "Count correction",
  out: "Out",
  move_out: "Moved out",
  move_in: "Moved in",
  run_out: "Used in a run",
  run_in: "Made",
  reversal: "Taken back (status set back)",
};

export function ProductStockPanel({ productId }: { productId: string }) {
  const { linesEpoch } = useTwinSlot();
  const [stock, setStock] = useState<Stock | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/stock/products/${productId}`, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((json: { data?: Stock | null }) => setStock(json.data ?? null))
      .catch(() => undefined);
    return () => controller.abort();
  }, [productId, linesEpoch]);

  if (!stock || !stock.product.stocked) return null;
  const unit = stock.product.stock_unit;
  const tile = "flex flex-col gap-1 rounded-md border border-border bg-card/40 px-3 py-2";
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card/40 p-4" aria-label="Stock">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight">Stock</h3>
        <span className="text-xs text-muted-foreground">
          From the stock ledger: receipts, counts, moves, production runs and shipments.
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className={tile}>
          <span className="text-xs uppercase tracking-wide text-muted-foreground">On hand</span>
          <span className="text-lg font-semibold tabular-nums">
            {fmtQty(stock.totals.qty)} {unit}
          </span>
          <span className="text-xs text-muted-foreground">
            at {stock.locations.length} Location{stock.locations.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className={tile}>
          <span className="text-xs uppercase tracking-wide text-muted-foreground">Average cost</span>
          <span className="text-lg font-semibold tabular-nums">{stock.totals.has_cost ? fmtUnitCost(stock.totals.avg_cost) : "—"}</span>
          <span className="text-xs text-muted-foreground">
            {stock.totals.has_cost ? `per ${unit}` : "No cost yet"}
            {stock.totals.check_cost ? " · Check cost" : ""}
          </span>
        </div>
        <div className={tile}>
          <span className="text-xs uppercase tracking-wide text-muted-foreground">Stock value</span>
          <span className="text-lg font-semibold tabular-nums">{fmtMoney(stock.totals.value)}</span>
          <span className="text-xs text-muted-foreground">
            {stock.product.units.length ? stock.product.units.map((u) => `1 ${u.unit} = ${fmtQty(u.factor)} ${unit}`).join(" · ") : "On hand × average cost"}
          </span>
        </div>
      </div>
      {stock.locations.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-1.5 pr-3 font-normal">Location</th>
                <th className="py-1.5 pr-3 text-right font-normal">On hand</th>
                <th className="py-1.5 pr-3 text-right font-normal">Reorder level</th>
                <th className="py-1.5 pr-3 text-right font-normal">Value</th>
                <th className="py-1.5 font-normal">Flag</th>
              </tr>
            </thead>
            <tbody>
              {stock.locations.map((r) => (
                <tr key={r.location_id} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 pr-3">{r.location}</td>
                  <td className={"py-1.5 pr-3 text-right tabular-nums" + (r.qty < 0 ? " font-semibold text-red-700 dark:text-red-300" : "")}>
                    {fmtQty(r.qty)} {r.unit}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-muted-foreground">{r.reorder_level === null ? "—" : `${fmtQty(r.reorder_level)} ${r.unit}`}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{fmtMoney(r.value)}</td>
                  <td className="py-1.5">
                    {r.flags
                      .filter((f) => f === "below_zero" || f === "low")
                      .map((f) => (
                        <span key={f} className={"mr-1 rounded-full px-2 py-0.5 text-xs " + FLAG_CLASS[f]}>
                          {FLAG_LABEL[f]}
                        </span>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No stock yet. Enter it with a Stock Count (opening stock) or a Stock Receipt.</p>
      )}
      {stock.bom?.lines.length ? (
        <div className="space-y-1" data-bom-cost>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cost of one, from its Bill of Materials (today&apos;s averages)</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Material</th>
                  <th className="py-1.5 pr-3 text-right font-medium">For one</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Average cost</th>
                  <th className="py-1.5 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {stock.bom.lines.map((b) => (
                  <tr key={b.product_id} className="border-t border-border/60">
                    <td className="py-1.5 pr-3">
                      {b.product}
                      {b.has_bom ? <span className="ml-2 text-xs text-muted-foreground">made here</span> : null}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">
                      {fmtQty(b.qty)} {b.unit}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{b.has_cost ? fmtUnitCost(b.avg_cost) : "no cost yet"}</td>
                    <td className="py-1.5 text-right tabular-nums">{b.has_cost ? fmtUnitCost(b.cost) : "—"}</td>
                  </tr>
                ))}
                <tr className="border-t border-border font-medium">
                  <td className="py-1.5 pr-3" colSpan={3}>
                    Materials for one {unit}
                    {stock.bom.complete ? "" : " (some materials have no cost yet)"}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{fmtUnitCost(stock.bom.cost_per_one)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Extra costs (machine time, labour) are added on each production run.</p>
        </div>
      ) : null}
      {stock.used_in?.length ? (
        <p className="text-sm" data-used-in>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Used in </span>
          {stock.used_in.map((u, i) => (
            <span key={u.product_id}>
              {i ? ", " : ""}
              {u.product} ({fmtQty(u.qty)} {u.unit || unit} for one)
            </span>
          ))}
        </p>
      ) : null}
      {stock.movements.length ? (
        <div className="overflow-x-auto">
          <h4 className="mb-1 text-xs font-medium text-muted-foreground">Movements (newest first; none is ever changed, a correction is a new one)</h4>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-1.5 pr-3 font-normal">Date</th>
                <th className="py-1.5 pr-3 font-normal">Document</th>
                <th className="py-1.5 pr-3 font-normal">Kind</th>
                <th className="py-1.5 pr-3 font-normal">Location</th>
                <th className="py-1.5 pr-3 text-right font-normal">Qty</th>
                <th className="py-1.5 text-right font-normal">Unit cost</th>
              </tr>
            </thead>
            <tbody>
              {stock.movements.map((m) => (
                <tr key={m.id} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 pr-3 text-muted-foreground">{m.posted_at.slice(0, 10)}</td>
                  <td className="py-1.5 pr-3">
                    {m.document} <span className="text-xs text-muted-foreground">{m.document_type_label}</span>
                  </td>
                  <td className="py-1.5 pr-3">{KIND_LABEL[m.kind] ?? m.kind}</td>
                  <td className="py-1.5 pr-3 text-muted-foreground">{m.location}</td>
                  <td className={"py-1.5 pr-3 text-right tabular-nums " + (m.qty < 0 ? "text-red-700 dark:text-red-300" : m.qty > 0 ? "text-emerald-700 dark:text-emerald-300" : "")}>
                    {m.qty > 0 ? "+" : ""}
                    {fmtQty(m.qty)} {unit}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{fmtUnitCost(m.unit_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
