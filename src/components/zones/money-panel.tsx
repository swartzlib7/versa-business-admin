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

const SHOWN = 50;

export function MoneyPanel({ recordId, accent }: { recordId: string; accent: string }) {
  const { linesEpoch } = useTwinSlot();
  const [data, setData] = useState<MoneyOnRecord | null>(null);
  // 1.0.50 (OI-70): the figure whose records are listed, as "<figure>|<currency>".
  const [open, setOpen] = useState<string | null>(null);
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
  // 1.0.50 (OI-69): one set of figures per currency. One currency, or none named: the one set as before.
  const several = data.currencies.length > 1;
  const sets = several ? data.by_currency : [{ currency: data.currencies[0] ?? "", in: data.in, out: data.out, made: data.made, net: data.net, counted: data.counted }];
  const [openFigure, openCurrency] = (open ?? "|").split("|") as [(typeof FIGURES)[number]["key"] | "", string];
  const listed = openFigure ? data.records[openFigure].filter((r) => !several || r.currency === openCurrency) : [];
  const openLabel = FIGURES.find((f) => f.key === openFigure)?.label ?? "";
  return (
    <section className="rounded-lg border border-border bg-card/40 p-4" style={{ boxShadow: `inset 3px 0 0 ${accent}` }} aria-label="Money">
      <h3 className="mb-3 text-sm font-semibold tracking-tight">Money</h3>
      {several ? (
        <p className="mb-3 text-xs text-muted-foreground" data-money="currencies">
          The records are in {data.currencies.length} currencies. Amounts in different currencies are not added together: each has its own figures.
        </p>
      ) : null}
      <div className="space-y-4">
        {sets.map((set) => (
          <div key={set.currency || "none"} data-money-currency={several ? set.currency || "none" : undefined}>
            {several ? <p className="mb-1.5 text-xs font-medium">{set.currency || "No currency named"}</p> : null}
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {FIGURES.map((f) => {
                const key = `${f.key}|${several ? set.currency : ""}`;
                return (
                  <div key={f.key} data-money={f.key}>
                    <dt className="text-xs text-muted-foreground">
                      {set.counted[f.key] ? (
                        <button
                          type="button"
                          className="underline decoration-dotted underline-offset-2 hover:text-foreground"
                          aria-expanded={open === key}
                          title={`Show the ${set.counted[f.key] === 1 ? "record" : `${set.counted[f.key]} records`} ${f.label} adds up`}
                          data-money-open={f.key}
                          onClick={() => setOpen(open === key ? null : key)}
                        >
                          {f.label} · {set.counted[f.key]}
                        </button>
                      ) : (
                        <>
                          {f.label} · {set.counted[f.key]}
                        </>
                      )}
                    </dt>
                    <dd className="text-lg font-semibold tabular-nums">{money(set[f.key])}</dd>
                    <p className="text-[11px] text-muted-foreground">{data.sources[f.key].join("; ") || "Nothing counts here"}</p>
                  </div>
                );
              })}
              <div data-money="net">
                <dt className="text-xs text-muted-foreground">Net</dt>
                <dd className="text-lg font-semibold tabular-nums">{money(set.net)}</dd>
                <p className="text-[11px] text-muted-foreground">In less Out less Made</p>
              </div>
            </dl>
          </div>
        ))}
      </div>
      {openFigure && listed.length ? (
        <div className="mt-3 border-t border-border/60 pt-3" data-money-records={openFigure}>
          <p className="mb-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{openLabel}</span>
            {several ? ` · ${openCurrency || "no currency named"}` : ""} · {listed.length} {listed.length === 1 ? "record" : "records"}, largest first
          </p>
          <table className="w-full text-left text-sm">
            <tbody>
              {listed.slice(0, SHOWN).map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 pr-3">{r.name}</td>
                  <td className="py-1.5 pr-3 text-muted-foreground">{r.type_label}</td>
                  <td className="py-1.5 text-right tabular-nums">{money(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {listed.length > SHOWN ? <p className="mt-1 text-xs text-muted-foreground">and {listed.length - SHOWN} more, each smaller than these.</p> : null}
        </div>
      ) : null}
      {data.left_out.count ? (
        <p className="mt-3 text-xs text-muted-foreground" data-money="left-out">
          Left out{several ? "" : `, ${money(data.left_out.amount)}`}: {data.left_out.records.map((r) => `${r.name} (${money(r.amount)}, named by ${r.named_by})`).join("; ")}. A stock receipt names{" "}
          {data.left_out.count === 1 ? "it" : "them"}, so the cost went into stock and counts as Made when a run uses that stock.
        </p>
      ) : null}
    </section>
  );
}
