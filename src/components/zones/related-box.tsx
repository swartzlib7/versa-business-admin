"use client";

/**
 * "Related" (1.0.35, state_zone_erd.md "The model as confirmed"): the bridging records of the
 * open record, from either end, one list per kind of bridge its type takes part in
 * (relations/kinds.ts). Each row is one bridge: the record (or organization) at the other end,
 * the bridge's own fields (an integration's Timing on a Schedule), and Remove. Add offers the
 * records of the other type that are not bridged yet, alphabetically.
 *
 * The box knows no kind by name: headings, fields and the note under a heading (when a Schedule's
 * next time is, which timer an Integration runs on) all come from GET /api/records/<id>/relations.
 *
 * 1.0.51: the same box on an organization's form (`organizationId`): its Locations, each with
 * the Primary address tick, from GET /api/organizations/<id>/relations. A tick field of a bridge
 * is a checkbox.
 *
 * 1.0.42: "Used by", first in the box: how many things follow this record (the bridged records
 * that use it, per type, and the settings that name it), so a change to it can be weighed first.
 */
import { useCallback, useEffect, useState } from "react";
import { sortByLabel } from "@/lib/ui/sort-options";
import { isTicked, type RelationField } from "@/lib/relations/kinds";

type Row = { id: string; record_id?: string; organization_id?: string; name: string; status?: string; data: Record<string, unknown>; summary?: string };
type Group = {
  kind: string;
  side: "source" | "target";
  label: string;
  add_label: string;
  other_type: string;
  other_type_label: string;
  fields: RelationField[];
  note?: string;
  rows: Row[];
};
type UsedBy = { total: number; parts: Array<{ type: string; label: string; count: number }>; settings: Array<{ label: string; detail: string; href?: string; link?: string }> };
type OtherRow = { id: string; target_name?: string; source_name?: string; target_type_label?: string; source_type_label?: string; relation_kind: string };
type Choice = { id: string; name: string };

const input = "rounded-md border border-input bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const button = "rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50";

async function call(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      credentials: "include",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return null;
    const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return json?.error?.message ?? `The request failed (${res.status}).`;
  } catch {
    return "The request did not reach the server.";
  }
}

/** Timing against the Schedule's time: at the time, or minutes after or before it. Keyed by its value, so a saved change redraws it. */
function TimingField({ value, disabled, onChange, name }: { value: number; disabled?: boolean; onChange: (minutes: number) => void; name: string }) {
  const [when, setWhen] = useState<"at" | "after" | "before">(value === 0 ? "at" : value > 0 ? "after" : "before");
  const [minutes, setMinutes] = useState(String(Math.abs(value) || 15));
  const send = (nextWhen: typeof when, nextMinutes: string) => {
    const n = Math.max(1, Math.round(Number(nextMinutes)) || 0);
    const next = nextWhen === "at" ? 0 : nextWhen === "after" ? n : -n;
    if (next !== value) onChange(next);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {when !== "at" ? (
        <>
          <input
            type="number"
            min={1}
            step={1}
            aria-label={`${name}: minutes`}
            data-related-minutes
            className={`${input} w-16`}
            value={minutes}
            disabled={disabled}
            onChange={(e) => setMinutes(e.target.value)}
            onBlur={() => send(when, minutes)}
            onKeyDown={(e) => {
              if (e.key === "Enter") send(when, minutes);
            }}
          />
          <span className="text-xs text-muted-foreground">minutes</span>
        </>
      ) : null}
      {/* A sequence, not an alphabetical list: before, at, after. */}
      <select
        aria-label={`${name}: before, at or after the time`}
        data-related-when
        className={input}
        value={when}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value as typeof when;
          setWhen(next);
          send(next, minutes);
        }}
      >
        <option value="before">before the time</option>
        <option value="at">at the time</option>
        <option value="after">after the time</option>
      </select>
    </span>
  );
}

function BridgeFields({ fields, data, disabled, onChange, name }: { fields: RelationField[]; data: Record<string, unknown>; disabled?: boolean; onChange: (key: string, value: unknown) => void; name: string }) {
  return (
    <>
      {fields.map((field) => (
        <label key={field.api_name} className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" title={field.help}>
          <span>{field.label}</span>
          {field.data_type === "offset_minutes" ? (
            <TimingField key={String(Math.round(Number(data[field.api_name]) || 0))} name={`${name}, ${field.label}`} value={Math.round(Number(data[field.api_name]) || 0)} disabled={disabled} onChange={(v) => onChange(field.api_name, v)} />
          ) : field.data_type === "choice" ? (
            <select
              className={input}
              aria-label={`${name}, ${field.label}`}
              data-related-choice={field.api_name}
              value={String(data[field.api_name] ?? "")}
              disabled={disabled}
              onChange={(e) => onChange(field.api_name, e.target.value)}
            >
              <option value="">Not said</option>
              {(field.options ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : field.data_type === "tick" ? (
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              aria-label={`${name}, ${field.label}`}
              data-related-tick={field.api_name}
              checked={isTicked(data[field.api_name])}
              disabled={disabled}
              onChange={(e) => onChange(field.api_name, e.target.checked)}
            />
          ) : (
            <input
              className={input}
              aria-label={`${name}, ${field.label}`}
              defaultValue={String(data[field.api_name] ?? "")}
              disabled={disabled}
              onBlur={(e) => {
                if (e.target.value !== String(data[field.api_name] ?? "")) onChange(field.api_name, e.target.value);
              }}
            />
          )}
        </label>
      ))}
    </>
  );
}

function AddRow({ group, base, onDone }: { group: Group; base: string; onDone: (error: string | null) => void }) {
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [picked, setPicked] = useState("");
  const [data, setData] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const organization = group.other_type === "organization";
  useEffect(() => {
    const controller = new AbortController();
    const url = organization ? "/api/organizations" : `/api/records?type=${encodeURIComponent(group.other_type)}`;
    void fetch(url, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json: { data?: Array<{ id: string; name?: string; status?: string }> }) => {
        const taken = new Set(group.rows.map((row) => row.record_id ?? row.organization_id));
        const open = (json.data ?? []).filter((row) => row.id && row.status !== "archived" && !taken.has(row.id));
        setChoices(sortByLabel(open.map((row) => ({ id: row.id, name: row.name || row.id })), (c) => c.name));
      })
      .catch(() => setChoices([]));
    return () => controller.abort();
  }, [group.other_type, group.rows, organization]);

  const add = async () => {
    if (!picked) return;
    setBusy(true);
    const error = await call(base, "POST", {
      kind: group.kind,
      ...(organization ? { organization_id: picked } : { record_id: picked }),
      data,
    });
    setBusy(false);
    onDone(error);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border p-2" data-related-adding={group.kind}>
      {choices === null ? (
        <span className="text-xs text-muted-foreground">Loading {group.other_type_label}…</span>
      ) : choices.length === 0 ? (
        <span className="text-xs text-muted-foreground">No {group.other_type_label} left to add.</span>
      ) : (
        <>
          <select className={`${input} min-w-48`} aria-label={group.add_label} data-related-pick value={picked} disabled={busy} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Pick from {group.other_type_label}…</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <BridgeFields fields={group.fields} data={data} disabled={busy} name={group.add_label} onChange={(key, value) => setData((d) => ({ ...d, [key]: value }))} />
          <button type="button" className={button} data-related-confirm disabled={busy || !picked} onClick={() => void add()}>
            Add
          </button>
        </>
      )}
      <button type="button" className={button} disabled={busy} onClick={() => onDone(null)}>
        Cancel
      </button>
    </div>
  );
}

export function RelatedBox({ recordId, organizationId, accent }: { recordId?: string; organizationId?: string; accent: string }) {
  // The open record's bridges, or the open organization's.
  const base = organizationId ? `/api/organizations/${encodeURIComponent(organizationId)}/relations` : `/api/records/${encodeURIComponent(recordId ?? "")}/relations`;
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [other, setOther] = useState<OtherRow[]>([]);
  const [usedBy, setUsedBy] = useState<UsedBy | null>(null);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(base, { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: {} }))
      .then((json: { data?: { groups?: Group[]; other?: OtherRow[]; used_by?: UsedBy | null } }) => {
        setGroups(json.data?.groups ?? []);
        setOther(json.data?.other ?? []);
        setUsedBy(json.data?.used_by ?? null);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [base, epoch]);

  const act = useCallback(async (key: string, run: () => Promise<string | null>) => {
    setBusy(key);
    setError("");
    const problem = await run();
    setBusy("");
    if (problem) setError(problem);
    setEpoch((n) => n + 1);
  }, []);

  if (!groups || (!groups.length && !other.length)) return null;
  return (
    <section className="rounded-lg border border-border bg-card/40 p-4" style={{ boxShadow: `inset 3px 0 0 ${accent}` }} aria-label="Related" data-related-box>
      <h3 className="mb-3 text-sm font-semibold tracking-tight">Related</h3>
      {error ? (
        <p className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert" data-related-error>
          {error}
        </p>
      ) : null}
      {usedBy ? (
        <div className="mb-4 rounded-md border border-border/70 bg-muted/30 px-3 py-2 text-sm" data-related-used-by={usedBy.total}>
          <p>
            <span className="font-medium">Used by {usedBy.total}</span>
            {usedBy.total ? (
              <span className="text-muted-foreground">
                {" · "}
                {[...usedBy.settings.map((s) => s.label), ...usedBy.parts.map((p) => `${p.label} ${p.count}`)].join(" · ")}
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {usedBy.total ? "A change to this record reaches each of them." : "Nothing follows this record yet, so a change to it reaches nothing else."}
          </p>
          {usedBy.settings.map((s) => (
            <p key={s.label} className="mt-1 text-xs" data-related-setting-use={s.label}>
              <span className="font-medium">{s.label}:</span> {s.detail}
              {s.href ? (
                <>
                  {" "}
                  <a href={s.href} className="font-semibold underline-offset-2 hover:underline" style={{ color: accent }}>
                    {s.link ?? "Open"}
                  </a>
                </>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}
      <div className="space-y-5">
        {groups.map((group) => {
          const key = `${group.kind}:${group.side}`;
          return (
            <div key={key} data-related-group={group.kind} data-related-side={group.side}>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {group.label} · {group.rows.length}
              </p>
              {group.note ? (
                <p className="mt-1 text-xs text-muted-foreground" data-related-note>
                  {group.note}
                </p>
              ) : null}
              <ul className="mt-2 space-y-1.5">
                {group.rows.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-border/70 px-3 py-2 text-sm" data-related-row={row.id}>
                    <span className="min-w-28 flex-1 font-medium" data-related-name>
                      {row.name}
                    </span>
                    <BridgeFields
                      fields={group.fields}
                      data={row.data}
                      disabled={busy !== ""}
                      name={row.name}
                      onChange={(field, value) => void act(row.id, () => call(`/api/relations/${encodeURIComponent(row.id)}`, "PATCH", { data: { [field]: value } }))}
                    />
                    <button
                      type="button"
                      className={button}
                      data-related-remove
                      disabled={busy !== ""}
                      aria-label={`Remove ${row.name} from ${group.label}`}
                      onClick={() => void act(row.id, () => call(`/api/relations/${encodeURIComponent(row.id)}`, "DELETE"))}
                    >
                      Remove
                    </button>
                    {row.summary ? (
                      <span className="basis-full text-xs text-muted-foreground" data-related-summary>
                        {row.summary}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="mt-2">
                {adding === key ? (
                  <AddRow
                    group={group}
                    base={base}
                    onDone={(problem) => {
                      setAdding("");
                      setError(problem ?? "");
                      setEpoch((n) => n + 1);
                    }}
                  />
                ) : (
                  <button type="button" className="text-xs font-semibold underline-offset-2 hover:underline" style={{ color: accent }} data-related-add={group.kind} onClick={() => setAdding(key)}>
                    + {group.add_label}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {other.length ? (
          <div data-related-group="other">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Other links · {other.length}</p>
            <ul className="mt-2 space-y-1.5">
              {other.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-x-3 rounded-md border border-border/70 px-3 py-2 text-sm">
                  <span className="flex-1 font-medium">{row.target_name ?? row.source_name}</span>
                  <span className="text-xs text-muted-foreground">
                    {row.target_type_label ?? row.source_type_label ?? "Organization"} · {row.relation_kind}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}


