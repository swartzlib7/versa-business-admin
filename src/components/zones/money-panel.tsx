"use client";

/**
 * "Money" (1.0.46, state_payee_payments_project_costs.md §4.1): on a record whose type shows it
 * (Projects), what came In, what went Out, what it cost to make (Made) and what is left (Net),
 * read from the records that name it. Nothing is stored; it is worked out when the record opens.
 */
import { useEffect, useState } from "react";
import type { MoneyOnRecord } from "@/lib/records/money";
import { useTwinSlot } from "@/components/zones/twin-slot-context";

const money = (raw: string) => {
  const n = Number(raw);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : raw;
};

const FIGURES = [
  { key: "in", label: "In" },
  { key: "out", label: "Out" },
  { key: "made", label: "Made" },
] as const;

export function MoneyPanel({ recordId, accent }: { recordId: string; accent: string }) {
  const { linesEpoch } = useTwinSlot();
  const [data, setData] = useState<MoneyOnRecord | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/records/${recordId}/money`, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: null }))
      .then((json: { data?: MoneyOnRecord | null }) => setData(json.data ?? null))
      .catch(() => undefined);
    return () => controller.abort();
  }, [recordId, linesEpoch]);

  if (!data) return null;
  const counted = data.counted.in + data.counted.out + data.counted.made;
  if (!counted && !data.left_out.count) return null;
  return (
    <section className="rounded-lg border border-border bg-card/40 p-4" style={{ boxShadow: `inset 3px 0 0 ${accent}` }} aria-label="Money">
      <h3 className="mb-3 text-sm font-semibold tracking-tight">Money</h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FIGURES.map((f) => (
          <div key={f.key} data-money={f.key}>
            <dt className="text-xs text-muted-foreground">
              {f.label} · {data.counted[f.key]}
            </dt>
            <dd className="text-lg font-semibold tabular-nums">{money(data[f.key])}</dd>
            <p className="text-[11px] text-muted-foreground">{data.sources[f.key].join("; ") || "Nothing counts here"}</p>
          </div>
        ))}
        <div data-money="net">
          <dt className="text-xs text-muted-foreground">Net</dt>
          <dd className="text-lg font-semibold tabular-nums">{money(data.net)}</dd>
          <p className="text-[11px] text-muted-foreground">In less Out less Made</p>
        </div>
      </dl>
      {data.left_out.count ? (
        <p className="mt-3 text-xs text-muted-foreground" data-money="left-out">
          Left out, {money(data.left_out.amount)}: {data.left_out.records.map((r) => `${r.name} (${money(r.amount)}, named by ${r.named_by})`).join("; ")}. A stock receipt names{" "}
          {data.left_out.count === 1 ? "it" : "them"}, so the cost went into stock and counts as Made when a run uses that stock.
        </p>
      ) : null}
    </section>
  );
}
