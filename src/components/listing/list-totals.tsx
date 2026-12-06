"use client";

/**
 * Totals on a record list (1.0.47, state_listing_toolbar.md §1.8): the Totals button of a record
 * list and its box. Group the type's records by one field, add up number fields per group, with
 * conditions that must all hold. Everything is worked out by GET /api/records/totals, so the
 * figures here and over the API are the same. What was last chosen is kept per record type, in
 * this browser.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { TotalsChoices, TotalsResult } from "@/lib/records/list-totals";

type Condition = { field: string; value: string };
type Choice = { group_by: string; per: string; total: string[]; where: Condition[]; show: string[] };

const EMPTY: Choice = { group_by: "", per: "month", total: [], where: [], show: [] };
const selectCls = "rounded-md border border-input bg-background px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring";
const buttonCls = "rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50";
const DATE_HINT = "2026, 2026-03, or 2026-01-01..2026-03-31";

function storedChoice(type: string): Choice {
  try {
    const raw = JSON.parse(window.localStorage.getItem(`vba.totals.${type}`) ?? "null");
    if (!raw || typeof raw !== "object") return EMPTY;
    return {
      group_by: String(raw.group_by ?? ""),
      per: String(raw.per ?? "month"),
      total: Array.isArray(raw.total) ? raw.total.map(String) : [],
      where: Array.isArray(raw.where) ? raw.where.map((w: Condition) => ({ field: String(w.field ?? ""), value: String(w.value ?? "") })) : [],
      show: Array.isArray(raw.show) ? raw.show.map(String) : [],
    };
  } catch {
    return EMPTY;
  }
}

function amount(value: string, money: boolean): string {
  const n = Number(value);
  if (value === "" || !Number.isFinite(n)) return "";
  return money ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toLocaleString(undefined, { maximumFractionDigits: 6 });
}

/** The query GET /api/records/totals takes for a choice. */
function queryOf(type: string, choice: Choice): string {
  const q = new URLSearchParams({ type, group_by: choice.group_by, per: choice.per });
  if (choice.total.length) q.set("total", choice.total.join(","));
  if (choice.show.length) q.set("show", choice.show.join(","));
  for (const w of choice.where) q.append("where", `${w.field}:${w.value}`);
  return q.toString();
}

function csvOf(result: TotalsResult): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = [result.group_by.label, "Records", ...result.total.map((t) => t.label), ...result.show.map((s) => s.label)];
  const rows = result.groups.map((g) => [g.name, String(g.count), ...result.total.map((t) => g.totals[t.api_name] ?? ""), ...result.show.map((s) => g.shown?.[s.api_name] ?? "")]);
  rows.push(["All", String(result.all.count), ...result.total.map((t) => result.all.totals[t.api_name] ?? ""), ...result.show.map(() => "")]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

export function ListTotals({ recordType, accent }: { recordType: string; accent: string }) {
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<TotalsChoices | null>(null);
  const [choice, setChoice] = useState<Choice>(EMPTY);
  const [result, setResult] = useState<TotalsResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Condition>({ field: "", value: "" });

  useEffect(() => {
    if (!open) return;
    let live = true;
    void fetch(`/api/records/totals?type=${encodeURIComponent(recordType)}`, { credentials: "include" })
      .then((r) => r.json())
      .then((json) => {
        if (!live) return;
        if (json?.meta?.choices) setChoices(json.meta.choices as TotalsChoices);
        else setError(json?.error?.message ?? "The fields of this list could not be read.");
      })
      .catch(() => live && setError("The fields of this list could not be read."));
    return () => {
      live = false;
    };
  }, [open, recordType]);

  const groupField = choices?.group_fields.find((f) => f.api_name === choice.group_by);
  const isDate = groupField?.kind === "date" || groupField?.kind === "datetime";
  const showable = useMemo(() => (choice.group_by ? choices?.show_fields[choice.group_by] ?? [] : []), [choices, choice.group_by]);
  const draftField = choices?.where_fields.find((f) => f.api_name === draft.field);
  // On screen a condition is typed or picked; a linked record is named by its id, so those stay with the API.
  const conditionFields = useMemo(() => (choices?.where_fields ?? []).filter((f) => f.kind !== "lookup" && f.kind !== "multi_lookup"), [choices]);
  const labelOf = (api: string) => choices?.where_fields.find((f) => f.api_name === api)?.label ?? api;
  const valueLabel = (w: Condition) => {
    const f = choices?.where_fields.find((x) => x.api_name === w.field);
    if (w.value === "") return "is empty";
    return f?.options?.find((o) => o.value === w.value)?.label ?? (f?.kind === "boolean" ? (w.value === "true" ? "Yes" : "No") : w.value);
  };

  const change = (patch: Partial<Choice>) => {
    setResult(null);
    setChoice((c) => ({ ...c, ...patch }));
  };

  const run = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/records/totals?${queryOf(recordType, choice)}`, { credentials: "include" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setResult(null);
        setError(json?.error?.message ?? "The totals could not be worked out.");
        return;
      }
      setResult(json.data as TotalsResult);
      try {
        window.localStorage.setItem(`vba.totals.${recordType}`, JSON.stringify(choice));
      } catch {
        // No storage: the choice is not kept.
      }
    } finally {
      setBusy(false);
    }
  }, [recordType, choice]);

  const download = () => {
    if (!result) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csvOf(result)], { type: "text/csv" }));
    link.download = `${result.type_label} totals by ${result.group_by.label}.csv`.replace(/[\\/:*?"<>|]/g, " ");
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <>
      <button
        type="button"
        className={buttonCls}
        onClick={() => {
          setResult(null);
          setError("");
          setChoice(storedChoice(recordType));
          setOpen(true);
        }}
        title="Group this list by a field and add up its amounts"
        data-totals-open
      >
        Totals
      </button>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label="Totals" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 whitespace-normal" data-totals>
          <div className="mt-10 w-full max-w-3xl space-y-4 rounded-lg border border-border bg-background p-5 text-left shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">Totals{choices ? `: ${choices.type_label}` : ""}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Every record of this list is counted, whatever the list&apos;s Filter shows. Narrow it with &quot;Only where&quot;: all of those must hold.
                </p>
              </div>
              <button type="button" className={buttonCls} onClick={() => setOpen(false)} data-totals-close>
                Close
              </button>
            </div>

            {choices ? (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="w-24 font-medium" htmlFor="totals-group">Group by</label>
                  <select id="totals-group" className={selectCls} value={choice.group_by} onChange={(e) => change({ group_by: e.target.value, show: [] })} data-totals-group>
                    <option value="">Select…</option>
                    {choices.group_fields.map((f) => (
                      <option key={f.api_name} value={f.api_name}>{f.label}</option>
                    ))}
                  </select>
                  {isDate ? (
                    <select className={selectCls} value={choice.per} onChange={(e) => change({ per: e.target.value })} aria-label="Group a date by" data-totals-per>
                      <option value="year">by year</option>
                      <option value="month">by month</option>
                      <option value="day">by day</option>
                    </select>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-24 font-medium">Total</span>
                  {choice.total.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1" data-totals-total={t}>
                      {choices.total_fields.find((f) => f.api_name === t)?.label ?? t}
                      <button type="button" aria-label="Remove" onClick={() => change({ total: choice.total.filter((x) => x !== t) })}>×</button>
                    </span>
                  ))}
                  <select
                    className={selectCls}
                    value=""
                    onChange={(e) => e.target.value && change({ total: [...choice.total, e.target.value] })}
                    aria-label="Add a field to total"
                    data-totals-add-total
                  >
                    <option value="">{choice.total.length ? "Add another…" : "Records only (a count). Add a field…"}</option>
                    {choices.total_fields.filter((f) => !choice.total.includes(f.api_name)).map((f) => (
                      <option key={f.api_name} value={f.api_name}>{f.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-24 font-medium">Only where</span>
                  {choice.where.map((w, i) => (
                    <span key={`${w.field}-${i}`} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1" data-totals-where={`${w.field}:${w.value}`}>
                      {labelOf(w.field)}: {valueLabel(w)}
                      <button type="button" aria-label="Remove" onClick={() => change({ where: choice.where.filter((_, j) => j !== i) })}>×</button>
                    </span>
                  ))}
                  <select className={selectCls} value={draft.field} onChange={(e) => setDraft({ field: e.target.value, value: "" })} aria-label="Field of a condition" data-totals-where-field>
                    <option value="">Add a condition…</option>
                    {conditionFields.map((f) => (
                      <option key={f.api_name} value={f.api_name}>{f.label}</option>
                    ))}
                  </select>
                  {draftField ? (
                    <>
                      {draftField.options || draftField.kind === "boolean" ? (
                        <select className={selectCls} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} aria-label="Value of the condition" data-totals-where-value>
                          <option value="">(empty)</option>
                          {(draftField.options ?? [{ value: "true", label: "Yes" }]).map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className={`${selectCls} w-56`}
                          value={draft.value}
                          onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                          placeholder={draftField.kind === "date" || draftField.kind === "datetime" ? DATE_HINT : "the value (empty: has none)"}
                          aria-label="Value of the condition"
                          data-totals-where-value
                        />
                      )}
                      <button
                        type="button"
                        className={buttonCls}
                        onClick={() => {
                          change({ where: [...choice.where, { field: draft.field, value: draft.value.trim() }] });
                          setDraft({ field: "", value: "" });
                        }}
                        data-totals-add-where
                      >
                        Add
                      </button>
                    </>
                  ) : null}
                </div>

                {showable.length ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-24 font-medium">Show beside</span>
                    {choice.show.map((s) => (
                      <span key={s} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1" data-totals-show={s}>
                        {showable.find((f) => f.api_name === s)?.label ?? s}
                        <button type="button" aria-label="Remove" onClick={() => change({ show: choice.show.filter((x) => x !== s) })}>×</button>
                      </span>
                    ))}
                    <select
                      className={selectCls}
                      value=""
                      onChange={(e) => e.target.value && change({ show: [...choice.show, e.target.value] })}
                      aria-label={`Add a field of the ${groupField?.label ?? "linked record"} to show`}
                      data-totals-add-show
                    >
                      <option value="">A field of the {groupField?.label ?? "linked record"}…</option>
                      {showable.filter((f) => !choice.show.includes(f.api_name)).map((f) => (
                        <option key={f.api_name} value={f.api_name}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="rounded-md px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    style={{ backgroundColor: accent }}
                    disabled={!choice.group_by || busy}
                    onClick={() => void run()}
                    data-totals-run
                  >
                    {busy ? "Adding up…" : "Show totals"}
                  </button>
                  {result ? (
                    <button type="button" className={buttonCls} onClick={download} data-totals-csv>
                      Download (CSV)
                    </button>
                  ) : null}
                </div>
              </div>
            ) : !error ? (
              <p className="text-xs text-muted-foreground">Reading the fields…</p>
            ) : null}

            {error ? (
              <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert" data-totals-error>
                {error}
              </p>
            ) : null}

            {result ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm" data-totals-table>
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="px-2 py-1.5 font-medium">{result.group_by.label}</th>
                      <th className="px-2 py-1.5 text-right font-medium">Records</th>
                      {result.total.map((t) => (
                        <th key={t.api_name} className="px-2 py-1.5 text-right font-medium">{t.label}</th>
                      ))}
                      {result.show.map((s) => (
                        <th key={s.api_name} className="px-2 py-1.5 font-medium">{s.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.groups.map((g) => (
                      <tr key={g.key} className="border-b border-border/60" data-totals-row={g.key}>
                        <td className="px-2 py-1.5">{g.name}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{g.count}</td>
                        {result.total.map((t) => (
                          <td key={t.api_name} className="px-2 py-1.5 text-right tabular-nums" data-totals-cell={t.api_name}>{amount(g.totals[t.api_name] ?? "", t.is_money)}</td>
                        ))}
                        {result.show.map((s) => (
                          <td key={s.api_name} className="px-2 py-1.5" data-totals-shown={s.api_name}>{g.shown?.[s.api_name] ?? ""}</td>
                        ))}
                      </tr>
                    ))}
                    {!result.groups.length ? (
                      <tr>
                        <td className="px-2 py-3 text-xs text-muted-foreground" colSpan={2 + result.total.length + result.show.length}>No record meets the conditions.</td>
                      </tr>
                    ) : null}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold" data-totals-all>
                      <td className="px-2 py-1.5">All</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{result.all.count}</td>
                      {result.total.map((t) => (
                        <td key={t.api_name} className="px-2 py-1.5 text-right tabular-nums" data-totals-cell={t.api_name}>{amount(result.all.totals[t.api_name] ?? "", t.is_money)}</td>
                      ))}
                      {result.show.map((s) => (
                        <td key={s.api_name} />
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
