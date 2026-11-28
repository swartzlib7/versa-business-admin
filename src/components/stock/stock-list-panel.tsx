"use client";

/**
 * Production → Stock (1.0.29, state_stock.md §9): every product at every Location with stock, a
 * movement or a reorder level, with on hand, reorder level, average cost, value and flags
 * (GET /api/stock). Filters: Location, Below zero / Low, what the products are for. Export CSV.
 */
import { sortByLabel } from "@/lib/ui/sort-options";
import { useEffect, useMemo, useState } from "react";
import { FLAG_CLASS, FLAG_LABEL, fmtMoney, fmtQty, fmtUnitCost } from "@/components/stock/format";

type Row = {
  product_id: string;
  product: string;
  sku: string;
  location_id: string;
  location: string;
  qty: number;
  unit: string;
  reorder_level: number | null;
  avg_cost: number;
  value: number;
  flags: string[];
};

const SHOW = [
  { key: "", label: "All" },
  { key: "below_zero", label: "Below zero" },
  { key: "low", label: "Low" },
];

export function StockListPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [location, setLocation] = useState("");
  const [flag, setFlag] = useState("");
  const [kind, setKind] = useState("");

  // Every Location in the list's rows, for the filter (read once, unfiltered).
  const [locations, setLocations] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/stock", { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json: { data?: Row[] }) => {
        const seen = new Map<string, string>();
        for (const r of json.data ?? []) seen.set(r.location_id, r.location);
        setLocations([...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (location) q.set("location", location);
    if (flag) q.set("flag", flag);
    if (kind) q.set("kind", kind);
    return q.toString();
  }, [location, flag, kind]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/stock" + (query ? "?" + query : ""), { credentials: "include", signal: controller.signal })
      .then(async (r) => {
        const json = await r.json().catch(() => null);
        if (!r.ok) throw new Error(json?.error?.message ?? "Could not read stock.");
        return json as { data: Row[] };
      })
      .then((json) => {
        setRows(json.data);
        setError("");
      })
      .catch((e: unknown) => {
        if ((e as { name?: string }).name !== "AbortError") setError((e as Error).message);
      });
    return () => controller.abort();
  }, [query]);

  const total = (rows ?? []).reduce((s, r) => s + r.value, 0);
  const control = "rounded-md border border-border bg-background px-2 py-1.5 text-sm";
  return (
    <section className="space-y-3" aria-label="Stock">
      <p className="text-sm text-muted-foreground">
        What is on hand at each Location, from the stock ledger. Stock comes in with Stock Receipts, is corrected with Stock Counts, and
        is valued at average cost.
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Location
            <select className={control} value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">All Locations</option>
              {sortByLabel(locations, (l) => l.name).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <div role="group" aria-label="Show" className="flex gap-1">
            {SHOW.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={flag === s.key}
                onClick={() => setFlag(s.key)}
                className={"rounded-full border px-3 py-1.5 text-sm " + (flag === s.key ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted")}
              >
                {s.label}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Products
            <select className={control} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All</option>
              <option value="sold">Sold</option>
              <option value="made">Made here</option>
              <option value="used">Used in production</option>
            </select>
          </label>
        </div>
        <a className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted" href={"/api/stock?format=csv" + (query ? "&" + query : "")}>
          Export CSV
        </a>
      </div>
      {error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      {rows && !rows.length ? (
        <p className="text-sm text-muted-foreground">
          Nothing to show. Tick Holds stock on a Location, then enter opening stock with a Stock Count or receive stock with a Stock Receipt.
        </p>
      ) : null}
      {rows?.length ? (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-3 py-2 font-normal">Product</th>
                <th className="px-3 py-2 font-normal">SKU</th>
                <th className="px-3 py-2 font-normal">Location</th>
                <th className="px-3 py-2 text-right font-normal">On hand</th>
                <th className="px-3 py-2 font-normal">Unit</th>
                <th className="px-3 py-2 text-right font-normal">Reorder level</th>
                <th className="px-3 py-2 text-right font-normal">Avg cost</th>
                <th className="px-3 py-2 text-right font-normal">Value</th>
                <th className="px-3 py-2 font-normal">Flag</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.product_id + "|" + r.location_id} className="border-b border-border/60 last:border-0">
                  <td className="px-3 py-2">{r.product}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.sku}</td>
                  <td className="px-3 py-2">{r.location}</td>
                  <td className={"px-3 py-2 text-right tabular-nums" + (r.qty < 0 ? " font-semibold text-red-700 dark:text-red-300" : "")}>{fmtQty(r.qty)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.unit}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{r.reorder_level === null ? "—" : fmtQty(r.reorder_level)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtUnitCost(r.avg_cost)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtMoney(r.value)}</td>
                  <td className="px-3 py-2">
                    {r.flags.map((f) => (
                      <span key={f} className={"mr-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs " + (FLAG_CLASS[f] ?? "")}>
                        {FLAG_LABEL[f] ?? f}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="px-3 py-2 font-semibold" colSpan={7}>
                  Total value ({rows.length} row{rows.length === 1 ? "" : "s"})
                </td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtMoney(total)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
