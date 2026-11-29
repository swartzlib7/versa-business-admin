"use client";

/**
 * Records Editor → Picklist (1.0.32, open item OI-20): a picklist's own label and description, and
 * each value's label, developer value and whether it is offered. A value has a developer value
 * (what records store) and a label (what people see). Changing the developer value rewrites every
 * record and line that holds it; the editor shows how many first. What ships with VBA is shown
 * but not changed here (a new release would put it back).
 */
import { useCallback, useEffect, useState } from "react";

type Item = { id: string; api_value: string; label: string; sort_order: number; active: boolean; is_system?: boolean };
type Detail = { api_name: string; label: string; description?: string; is_system?: boolean; keeps_order?: boolean; items: Item[] };
type Usage = { records: number; lines: number; defaults: number; rules?: number; by_type: Array<{ label: string; records: number; lines: number }> };

const inputCls = "w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const btn = "rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50";

async function call(path: string, init?: RequestInit) {
  const res = await fetch(path, { credentials: "include", headers: { "Content-Type": "application/json" }, ...init });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error?.message ?? "That did not work.");
  return json;
}

export function PicklistEditor({ apiName, onChanged }: { apiName: string; onChanged: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [name, setName] = useState({ label: "", description: "" });
  const [editing, setEditing] = useState<{ from: string; label: string; value: string; active: boolean } | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const path = "/api/catalog/value-sets/" + encodeURIComponent(apiName);

  const apply = useCallback((json: { data?: Detail | null } | null) => {
    const d = json?.data ?? null;
    setDetail(d);
    if (d) setName({ label: d.label, description: d.description ?? "" });
  }, []);
  const load = useCallback(() => call(path + "?all=1").then(apply).catch(() => undefined), [path, apply]);
  useEffect(() => {
    let live = true;
    void call(path + "?all=1")
      .then((json) => {
        if (live) apply(json);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [path, apply]);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError("");
    setSaid("");
    try {
      setSaid(await work());
      await load();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  const openItem = (item: Item) => {
    setEditing({ from: item.api_value, label: item.label, value: item.api_value, active: item.active });
    setUsage(null);
    void call(path + "?usage=" + encodeURIComponent(item.api_value))
      .then((json) => setUsage(json.data as Usage))
      .catch(() => setUsage(null));
  };

  if (!detail) return null;
  const used = usage ? usage.records + usage.lines : 0;
  const rules = usage?.rules ?? 0;
  return (
    <div className="mb-4 space-y-3 rounded-md border border-border p-3" data-picklist-editor>
      {detail.is_system ? (
        <p className="text-xs text-muted-foreground">This picklist comes with VBA: its name stays as the release has it. Values you add to it are yours to change.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Picklist label</span>
            <input className={inputCls} value={name.label} aria-label="Picklist label" onChange={(e) => setName((s) => ({ ...s, label: e.target.value }))} />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Description</span>
            <input className={inputCls} value={name.description} aria-label="Picklist description" onChange={(e) => setName((s) => ({ ...s, description: e.target.value }))} />
          </label>
          <button
            type="button"
            className={btn}
            disabled={busy || !name.label.trim() || (name.label === detail.label && name.description === (detail.description ?? ""))}
            onClick={() => void run(async () => { await call(path, { method: "PATCH", body: JSON.stringify(name) }); return "Picklist saved."; })}
          >
            Save name
          </button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="py-1 pr-3 font-medium">Label (what people see)</th>
              <th className="py-1 pr-3 font-medium">Developer value (what records store)</th>
              <th className="py-1 pr-3 font-medium">Offered</th>
              <th className="py-1 font-medium" />
            </tr>
          </thead>
          <tbody>
            {detail.items.map((item) => (
              <tr key={item.id} className="border-t border-border/60">
                <td className="py-1.5 pr-3">{item.label}</td>
                <td className="py-1.5 pr-3 font-mono text-xs">{item.api_value}</td>
                <td className="py-1.5 pr-3">{item.active ? "Yes" : "Hidden"}</td>
                <td className="py-1.5 text-right">
                  {item.is_system ? (
                    <span className="text-xs text-muted-foreground">comes with VBA</span>
                  ) : (
                    <button type="button" className={btn} disabled={busy} onClick={() => openItem(item)} aria-label={"Edit value " + item.api_value}>
                      Edit
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing ? (
        <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3" data-picklist-value-form>
          <div className="grid gap-2 sm:grid-cols-3 sm:items-end">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Label</span>
              <input className={inputCls} value={editing.label} aria-label="Value label" onChange={(e) => setEditing((s) => (s ? { ...s, label: e.target.value } : s))} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Developer value</span>
              <input
                className={inputCls + " font-mono"}
                value={editing.value}
                aria-label="Developer value"
                onChange={(e) => setEditing((s) => (s ? { ...s, value: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") } : s))}
              />
            </label>
            <label className="flex items-center gap-2 pb-1.5 text-sm">
              <input type="checkbox" checked={editing.active} onChange={(e) => setEditing((s) => (s ? { ...s, active: e.target.checked } : s))} />
              Offered in lists
            </label>
          </div>
          <p className="text-xs text-muted-foreground" data-picklist-usage>
            {usage
              ? used
                ? `Used on ${usage.records} record${usage.records === 1 ? "" : "s"} and ${usage.lines} line${usage.lines === 1 ? "" : "s"}` +
                  (usage.by_type.length ? " (" + usage.by_type.map((u) => `${u.label}: ${u.records + u.lines}`).join(", ") + ")" : "") +
                  "."
                : "Not used on any record yet."
              : "Counting where it is used…"}
            {rules ? ` Named by ${rules} rule${rules === 1 ? "" : "s"} (filters, buttons, posting values).` : ""}
            {editing.value !== editing.from
              ? used || rules
                ? ` Changing the developer value rewrites ${used + rules === 1 ? "it" : "all of them"}.`
                : ""
              : " Changing the label changes nothing on the records."}
            {editing.active ? "" : " Hidden: no longer offered; records that hold it keep it."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn}
              disabled={busy || !editing.label.trim() || !editing.value.trim()}
              onClick={() => {
                const rename = editing.value !== editing.from;
                if (rename && (used || rules) && !window.confirm(`Rename "${editing.from}" to "${editing.value}" on ${used} record${used === 1 ? "" : "s and lines"}${rules ? ` and in ${rules} rule${rules === 1 ? "" : "s"}` : ""}? Scripts that send the old value must be changed too.`)) return;
                void run(async () => {
                  const json = await call(path, {
                    method: "PATCH",
                    body: JSON.stringify({ api_value: editing.from, label: editing.label, active: editing.active, ...(rename ? { new_api_value: editing.value } : {}) }),
                  });
                  const r = json?.meta?.rewritten ?? { records: 0, lines: 0 };
                  const ruled = Number(json?.meta?.rules ?? 0);
                  setEditing(null);
                  return rename
                    ? `Renamed: ${r.records} record${r.records === 1 ? "" : "s"}, ${r.lines} line${r.lines === 1 ? "" : "s"} and ${ruled} rule${ruled === 1 ? "" : "s"} updated.`
                    : "Value saved.";
                });
              }}
            >
              Save value
            </button>
            <button type="button" className={btn} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {said ? <p className="text-sm text-emerald-600" data-picklist-said>{said}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
