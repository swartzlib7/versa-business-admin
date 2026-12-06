"use client";

import { sortByLabel } from "@/lib/ui/sort-options";
import { useEffect, useRef, useState } from "react";
import { dependsOnLabel, lookupFilterWant, lookupRowMatches, type LookupFilter } from "@/lib/catalog/lookup-filter";
import { inList, listsLabel, listUsed, orgListOf, type OrganizationListUse } from "@/lib/organizations/lists";
import { cn } from "@/lib/utils";

type OrgRow = { id: string; name?: string; data?: Record<string, unknown> };

const isPrimary = (o: OrgRow) => (o as { is_primary?: boolean }).is_primary === true || o.data?.is_primary === true;

export function OrganizationLookupField({
  label,
  value,
  onChange,
  required,
  readOnly,
  filter,
  listUse,
  values,
}: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  required?: boolean;
  readOnly?: boolean;
  /** 1.0.15 lookup filter: only organizations whose field equals a value; 1.0.25: or this record's own field. */
  filter?: LookupFilter | null;
  /**
   * 1.0.53: the Collaboration list this field uses the organization in (a Project's Customer, a
   * bill's Counterparty). The organizations ticked for it are offered first; any other can still be
   * picked, and saving the record ticks the list on it.
   */
  listUse?: OrganizationListUse | null;
  /** 1.0.25: this record's values, for a filter that compares with one of its fields. */
  values?: Record<string, unknown> | null;
}) {
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  // 1.0.25: a filter on this record's own field (Ship to → the Customer's Locations).
  const { want, waiting } = filter ? lookupFilterWant(filter, values) : { want: "", waiting: false };
  const lastWant = useRef<string | null>(null);
  useEffect(() => {
    // The field it depends on changed: the old pick belongs to the old value, so clear it.
    if (filter?.from_field && lastWant.current !== null && lastWant.current !== want && value) onChange?.("");
    lastWant.current = want;
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
  const base =
    "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/organizations", { credentials: "include", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json: { data?: OrgRow[] }) => setOrgs(json.data ?? []))
      .catch(() => setOrgs([]));
    return () => controller.abort();
  }, []);

  const selected = orgs.find((o) => o.id === value);
  const lists = selected ? listsLabel(selected) : "";
  const display = selected?.name
    ? lists
      ? `${selected.name} · ${lists}`
      : selected.name
    : value || "—";
  const list = listUsed(listUse, values);
  const offered = sortByLabel(orgs, (o) => o.name ?? o.id).filter(
    (o) => !filter || o.id === value || (!waiting && lookupRowMatches(filter, o as Record<string, unknown>, want)),
  );
  const option = (o: OrgRow) => (
    <option key={o.id} value={o.id}>
      {o.name ?? o.id}
    </option>
  );

  if (readOnly) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
          {required ? " *" : ""}
        </span>
        <p className="text-sm">{display}</p>
      </div>
    );
  }

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">
        {label}
        {required ? " *" : ""}
      </span>
      <select className={cn(base)} value={value} data-organization-list={list ?? undefined} onChange={(e) => onChange?.(e.target.value)}>
        <option value="">{waiting && filter ? `Pick ${dependsOnLabel(filter)} first` : "Select organization…"}</option>
        {list ? (
          <>
            {/* The list the field uses first; the rest can be picked too, and the save ticks the list on it. */}
            <optgroup label={orgListOf(list).plural}>{offered.filter((o) => inList(o, list)).map(option)}</optgroup>
            <optgroup label={`Other organizations (picking one ticks ${orgListOf(list).label} on it)`}>{offered.filter((o) => !inList(o, list) && !isPrimary(o)).map(option)}</optgroup>
            {/* The Primary Org is in no list and a save never ticks it, so it is not under that heading. */}
            {offered.some(isPrimary) ? <optgroup label="The Primary Org (it takes no tick)">{offered.filter(isPrimary).map(option)}</optgroup> : null}
          </>
        ) : (
          offered.map(option)
        )}
      </select>
    </label>
  );
}

/** Organization names for listings (1.0.15): one fetch per page, shared by every cell. */
let orgNamesPromise: Promise<Map<string, string>> | null = null;
export function loadOrgNames(): Promise<Map<string, string>> {
  orgNamesPromise ??= fetch("/api/organizations", { credentials: "include" })
    .then((r) => (r.ok ? r.json() : { data: [] }))
    .then((json: { data?: OrgRow[] }) => new Map((json.data ?? []).map((o) => [o.id, o.name ?? o.id])))
    .catch(() => {
      orgNamesPromise = null;
      return new Map<string, string>();
    });
  return orgNamesPromise;
}

export function OrganizationName({ id }: { id: string }) {
  const [names, setNames] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void loadOrgNames().then((map) => live && setNames(map));
    return () => {
      live = false;
    };
  }, []);
  return <>{names?.get(id) ?? (names ? id : "…")}</>;
}
