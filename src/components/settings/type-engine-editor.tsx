"use client";

import { sortByLabel } from "@/lib/ui/sort-options";

/**
 * Records Editor (1.0.30, state_stock.md §10): what a Header-and-lines record type does beyond
 * holding fields: more tables of lines, moving stock when its status is reached, a ready feed
 * for statistics, and its money (1.0.46: the amount field, what a record counts as, and whether an
 * open record shows In, Out, Made and Net). Custom Record types set these here; built-in types show what the release set.
 * The server checks every name (type-properties.ts).
 */
type Field = { api_name: string; label: string; data_type: string; zone_role?: "header" | "list" | null; lookup_object_api_name?: string | null };
type LineGroup = { key: string; label: string };
type Posting = {
  kind: string;
  status_field: string;
  post_values: string[];
  location_field: string;
  to_location_field?: string;
  product_field: string;
  qty_field: string;
  value_field?: string;
  unit_cost_field?: string;
  on_hand_field?: string;
  line_group?: string;
  lenient?: boolean;
};
type Feed = { read_from: string; date_field: string; value_field: string; filter_field?: string; filter_value?: string };
type SetAction = { key?: string; label: string; set?: { field: string; value: string }; when?: Array<{ field: string; value: string; not?: boolean }>; then?: string; message?: string };
type Money = { amount_field: string; kind_field?: string; currency_field?: string; in?: string; out?: string; made?: string };
export type EngineDraft = { line_groups?: LineGroup[] | null; stock_posting?: Posting | null; statistic_feed?: Feed | null; actions?: SetAction[] | null; money?: Money | null; shows_money?: boolean | null };
const MONEY_FIGURES = [
  { key: "in", label: "In" },
  { key: "out", label: "Out" },
  { key: "made", label: "Made" },
] as const;
const countsAs = (m: Money) =>
  MONEY_FIGURES.filter((f) => (m[f.key] ?? "").trim())
    .map((f) => `${f.label}: ${(m[f.key] ?? "").trim() === "*" ? "every record" : m[f.key]}`)
    .join("; ");

const inputCls = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const KIND_LABEL: Record<string, string> = {
  receipt: "In: lines come into stock at their cost",
  out: "Out: lines leave stock at average cost",
  move: "Move: out of one Location into another",
  count: "Count: lines set what is on hand",
};

function Pick({ label, value, options, onChange, optional }: { label: string; value: string; options: Field[]; onChange: (v: string) => void; optional?: boolean }) {
  return (
    <label className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{optional ? "(none)" : "Choose…"}</option>
        {sortByLabel(options, (f) => f.label).map((f) => (
          <option key={f.api_name} value={f.api_name}>
            {f.label} ({f.api_name})
          </option>
        ))}
      </select>
    </label>
  );
}

export function TypeEngineEditor({
  isSystem,
  structure,
  fields,
  value,
  onChange,
}: {
  isSystem: boolean;
  structure: string;
  fields: Field[];
  value: EngineDraft;
  onChange: (patch: EngineDraft) => void;
}) {
  const groups = value.line_groups ?? [];
  const posting = value.stock_posting ?? null;
  const feed = value.statistic_feed ?? null;
  const buttons = value.actions ?? [];
  const money = value.money ?? null;
  const showsMoney = !!value.shows_money;
  const header = fields.filter((f) => f.zone_role !== "list");
  const lines = fields.filter((f) => f.zone_role === "list");
  const numeric = (list: Field[]) => list.filter((f) => ["number", "currency", "formula", "summary"].includes(f.data_type));
  const lookups = (list: Field[], target: string) => list.filter((f) => f.data_type === "lookup" && f.lookup_object_api_name === target);
  const headerLines = structure === "header_lines";

  if (isSystem) {
    if (!groups.length && !posting && !feed && !buttons.length && !money && !showsMoney) return null;
    return (
      <div className="space-y-1 rounded-md border border-border bg-muted/30 p-3 text-sm sm:col-span-2 lg:col-span-3" data-type-engine="built-in">
        <p className="text-xs font-medium text-muted-foreground">Set by VBA for this built-in type (a Custom Record type sets its own)</p>
        {groups.length ? <p>Lines tables: {groups.map((g) => `${g.label} (${g.key})`).join(", ")}</p> : null}
        {posting ? (
          <p>
            Moves stock: {KIND_LABEL[posting.kind] ?? posting.kind}, when {posting.status_field} is {posting.post_values.join(" or ")}, at {posting.location_field}
            {posting.to_location_field ? ` → ${posting.to_location_field}` : ""}; lines {posting.product_field} × {posting.qty_field}
            {posting.lenient ? "; lines without a stocked product are left alone" : ""}.
          </p>
        ) : null}
        {feed ? (
          <p>
            Statistics feed: {feed.value_field ? `adds up ${feed.value_field}` : "counts"} by {feed.date_field}
            {feed.filter_field ? `, only where ${feed.filter_field} is ${feed.filter_value}` : ""}.
          </p>
        ) : null}
        {buttons.length ? <p>Buttons: {buttons.map((b) => b.label).join(", ")}</p> : null}
        {money ? (
          <p data-type-money="built-in">
            Money: the amount is {money.amount_field}
            {money.kind_field ? `, one total per ${money.kind_field}` : ""}
            {money.currency_field ? `, each currency (${money.currency_field}) kept apart` : ""}
            {countsAs(money) ? `. Counts as ${countsAs(money)}` : ""}.
          </p>
        ) : null}
        {showsMoney ? <p data-type-shows-money="built-in">An open record shows Money: In, Out, Made and Net of the records that name it.</p> : null}
      </div>
    );
  }
  const setButton = (i: number, patch: Partial<SetAction>) => onChange({ actions: buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  const setGroup = (i: number, patch: Partial<LineGroup>) => onChange({ line_groups: groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  const setPosting = (patch: Partial<Posting>) =>
    onChange({ stock_posting: { ...(posting ?? { kind: "receipt", status_field: "status", post_values: [], location_field: "", product_field: "", qty_field: "" }), ...patch } });
  const setMoney = (patch: Partial<Money>) => onChange({ money: { ...(money ?? { amount_field: "" }), ...patch } });
  const setFeed = (patch: Partial<Feed>) => onChange({ statistic_feed: { ...(feed ?? { read_from: headerLines ? "lines" : "records", date_field: "", value_field: "" }), ...patch } });

  return (
    <div className="space-y-4 rounded-md border border-border p-3 sm:col-span-2 lg:col-span-3" data-type-engine="custom">
      {headerLines ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">More tables of lines</p>
          <p className="text-[11px] text-muted-foreground">
            Each is its own table under the main lines. After saving, put a lines field into a table from the field&apos;s own settings (Fields → the field → Lines table).
          </p>
          {groups.map((g, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input className={inputCls} value={g.label} placeholder="Label, e.g. Payments" aria-label="Lines table label" onChange={(e) => setGroup(i, { label: e.target.value })} />
              <input className={`${inputCls} font-mono`} value={g.key} placeholder="key, e.g. payments" aria-label="Lines table key" onChange={(e) => setGroup(i, { key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} />
              <button type="button" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted" onClick={() => onChange({ line_groups: groups.filter((_, j) => j !== i) })}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted" onClick={() => onChange({ line_groups: [...groups, { key: "", label: "" }] })}>
            Add a lines table
          </button>
        </div>
      ) : null}

      {headerLines ? (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!posting} onChange={(e) => (e.target.checked ? setPosting({}) : onChange({ stock_posting: null }))} />
            <span>Records of this type move stock</span>
          </label>
          {posting ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">How</span>
                <select className={inputCls} value={posting.kind} onChange={(e) => setPosting({ kind: e.target.value })} aria-label="How it moves stock">
                  {Object.entries(KIND_LABEL).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <Pick label="Status field" value={posting.status_field} options={header.filter((f) => ["picklist", "text"].includes(f.data_type))} onChange={(v) => setPosting({ status_field: v })} />
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Moves stock when Status is (commas = any)</span>
                <input className={inputCls} value={posting.post_values.join(", ")} placeholder="e.g. received" aria-label="Posting values" onChange={(e) => setPosting({ post_values: e.target.value.split(",").map((v) => v.trim()).filter(Boolean) })} />
              </label>
              <Pick label={posting.kind === "move" ? "From (Location)" : "Location"} value={posting.location_field} options={lookups(header, "location")} onChange={(v) => setPosting({ location_field: v })} />
              {posting.kind === "move" ? <Pick label="To (Location)" value={posting.to_location_field ?? ""} options={lookups(header, "location")} onChange={(v) => setPosting({ to_location_field: v })} /> : null}
              <Pick label="Product on a line" value={posting.product_field} options={lookups(lines, "production_product")} onChange={(v) => setPosting({ product_field: v })} />
              <Pick label="Quantity on a line (in the stock unit)" value={posting.qty_field} options={numeric(lines)} onChange={(v) => setPosting({ qty_field: v })} />
              {posting.kind === "receipt" ? <Pick label="Line cost (total, optional)" value={posting.value_field ?? ""} options={numeric(lines)} onChange={(v) => setPosting({ value_field: v || undefined })} optional /> : null}
              {posting.kind === "count" ? (
                <>
                  <Pick label="Cost per stock unit for new stock (optional)" value={posting.unit_cost_field ?? ""} options={numeric(lines)} onChange={(v) => setPosting({ unit_cost_field: v || undefined })} optional />
                  <Pick label="On hand, filled while counting (optional)" value={posting.on_hand_field ?? ""} options={lines.filter((f) => f.data_type === "number")} onChange={(v) => setPosting({ on_hand_field: v || undefined })} optional />
                </>
              ) : null}
              {groups.length ? (
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Lines table</span>
                  <select className={inputCls} value={posting.line_group ?? ""} onChange={(e) => setPosting({ line_group: e.target.value || undefined })} aria-label="Stock lines table">
                    <option value="">Main lines</option>
                    {groups.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {posting.kind === "out" ? (
                <label className="flex items-center gap-2 pt-6 text-sm">
                  <input type="checkbox" checked={!!posting.lenient} onChange={(e) => setPosting({ lenient: e.target.checked || undefined })} />
                  <span>Leave lines without a stocked product alone</span>
                </label>
              ) : null}
              <p className="text-[11px] text-muted-foreground sm:col-span-2 lg:col-span-3">
                The Location must hold stock. Setting Status back takes the movements out again; while posted, the lines stay as they are.
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2" data-type-buttons>
        <p className="text-xs font-medium text-muted-foreground">Buttons on an open record</p>
        <p className="text-[11px] text-muted-foreground">
          Each button sets one header field and saves, for example &ldquo;Mark received&rdquo; sets Status to received. Show it only while a field has a value, if you like.
        </p>
        {buttons.map((b, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_1.2fr_1fr_auto] lg:items-end">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Button label</span>
              <input className={inputCls} value={b.label} placeholder="e.g. Mark received" aria-label="Button label" onChange={(e) => setButton(i, { label: e.target.value })} />
            </label>
            <Pick label="Sets" value={b.set?.field ?? ""} options={header.filter((f) => !["formula", "summary"].includes(f.data_type))} onChange={(v) => setButton(i, { set: { field: v, value: b.set?.value ?? "" } })} />
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">to</span>
              <input className={inputCls} value={b.set?.value ?? ""} placeholder="e.g. received" aria-label="Button value" onChange={(e) => setButton(i, { set: { field: b.set?.field ?? "", value: e.target.value } })} />
            </label>
            <Pick label="Show only while (optional)" value={b.when?.[0]?.field ?? ""} options={header} optional onChange={(v) => setButton(i, { when: v ? [{ field: v, value: b.when?.[0]?.value ?? "" }] : [] })} />
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">is (commas = any)</span>
              <input className={inputCls} value={b.when?.[0]?.value ?? ""} disabled={!b.when?.[0]?.field} aria-label="Button condition value" onChange={(e) => setButton(i, { when: [{ field: b.when?.[0]?.field ?? "", value: e.target.value }] })} />
            </label>
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted" onClick={() => onChange({ actions: buttons.filter((_, j) => j !== i) })}>
              Remove
            </button>
          </div>
        ))}
        <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted" onClick={() => onChange({ actions: [...buttons, { label: "", set: { field: "", value: "" } }] })}>
          Add a button
        </button>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!feed} onChange={(e) => (e.target.checked ? setFeed({}) : onChange({ statistic_feed: null }))} />
          <span>Ready feed for statistics (a statistic that names this type with Date and Value empty takes it)</span>
        </label>
        {feed ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {headerLines ? (
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Read from</span>
                <select className={inputCls} value={feed.read_from} onChange={(e) => setFeed({ read_from: e.target.value, value_field: "" })} aria-label="Read from">
                  <option value="lines">Lines</option>
                  <option value="records">Records (header fields)</option>
                </select>
              </label>
            ) : null}
            <Pick label="Date field" value={feed.date_field} options={(feed.read_from === "records" ? header : fields).filter((f) => ["date", "datetime"].includes(f.data_type))} onChange={(v) => setFeed({ date_field: v })} />
            <Pick label="Value to add up (none = count)" value={feed.value_field} options={numeric(feed.read_from === "records" ? header : lines)} onChange={(v) => setFeed({ value_field: v })} optional />
            <Pick label="Only where (optional)" value={feed.filter_field ?? ""} options={fields} onChange={(v) => setFeed({ filter_field: v || undefined })} optional />
            {feed.filter_field ? (
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">equals (commas = any)</span>
                <input className={inputCls} value={feed.filter_value ?? ""} aria-label="Filter value" onChange={(e) => setFeed({ filter_value: e.target.value })} />
              </label>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="space-y-2" data-type-money="custom">
        <p className="text-xs font-medium text-muted-foreground">Money</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!money} onChange={(e) => (e.target.checked ? setMoney({}) : onChange({ money: null }))} />
          <span>Records of this type have an amount (Linked from totals it)</span>
        </label>
        {money ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Pick label="Amount field" value={money.amount_field} options={numeric(header)} onChange={(v) => setMoney({ amount_field: v })} />
            <Pick label="Kind field (optional: one total per kind)" value={money.kind_field ?? ""} options={header.filter((f) => ["picklist", "text"].includes(f.data_type))} onChange={(v) => setMoney({ kind_field: v || undefined })} optional />
            <Pick label="Currency field (optional: each currency kept apart)" value={money.currency_field ?? ""} options={header.filter((f) => ["picklist", "text"].includes(f.data_type) && f.api_name !== money.kind_field)} onChange={(v) => setMoney({ currency_field: v || undefined })} optional />
            <p className="text-[11px] text-muted-foreground sm:col-span-2 lg:col-span-3">
              On a record that shows Money, a record of this type counts in one figure. Write the kinds that count (commas = any), or * for every record. Leave all three empty to count in none.
            </p>
            {MONEY_FIGURES.map((f) => (
              <label key={f.key} className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Counts as {f.label}</span>
                <input
                  className={inputCls}
                  value={money[f.key] ?? ""}
                  placeholder={money.kind_field ? "a kind, or *" : "* for every record"}
                  aria-label={`Counts as ${f.label}`}
                  onChange={(e) => setMoney({ [f.key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        ) : null}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showsMoney} onChange={(e) => onChange({ shows_money: e.target.checked })} />
          <span>An open record of this type shows Money: In, Out, Made and Net of the records that name it</span>
        </label>
      </div>
    </div>
  );
}
