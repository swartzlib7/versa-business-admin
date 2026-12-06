"use client";

// 1.0.43: the names a lookup column shows, for the sort (src/lib/listing/sort-key.ts).
// 1.0.50: and for the Filter, which matches what a cell shows (OI-63).

import { useEffect, useState } from "react";
import { loadOrgNames } from "@/components/catalog/organization-lookup-field";
import { loadRecordOptions } from "@/components/catalog/record-multi-lookup-field";
import { loadRecordTypeLabels } from "@/components/catalog/use-record-type-labels";
import { loadUserNames } from "@/components/catalog/user-lookup-field";
import { nameSource, type SortField } from "@/lib/listing/sort-key";

function loadNames(source: string): Promise<Map<string, string>> {
  if (source === "organization") return loadOrgNames();
  if (source === "user") return loadUserNames();
  if (source === "record_type") return loadRecordTypeLabels();
  return loadRecordOptions(source.slice("records:".length)).then((rows) => new Map(rows.map((row) => [row.id, row.name])));
}

/**
 * The names a lookup column shows, by stored id. The cells of the column ask for the same list,
 * so sorting by it costs no further request. Null until loaded, and for a column that is no lookup.
 */
export function useSortNames(field: SortField | undefined): Map<string, string> | null {
  const source = nameSource(field);
  const [loaded, setLoaded] = useState<{ source: string; names: Map<string, string> } | null>(null);
  useEffect(() => {
    if (!source) return;
    let live = true;
    void loadNames(source).then((names) => {
      if (live) setLoaded({ source, names });
    });
    return () => {
      live = false;
    };
  }, [source]);
  return source && loaded?.source === source ? loaded.names : null;
}

/**
 * The names of several lookup columns at once, by where each takes its names (`nameSource`): the
 * columns the Filter has a condition on. Null for a source until it is loaded.
 */
export function useNamesBySource(fields: Array<SortField | undefined>): Map<string, Map<string, string>> {
  const sources = [...new Set(fields.map((field) => nameSource(field)).filter((s): s is string => !!s))].sort().join("|");
  const [loaded, setLoaded] = useState<Map<string, Map<string, string>>>(new Map());
  useEffect(() => {
    if (!sources) return;
    let live = true;
    for (const source of sources.split("|")) {
      void loadNames(source).then((names) => {
        if (live) setLoaded((was) => (was.get(source) === names ? was : new Map(was).set(source, names)));
      });
    }
    return () => {
      live = false;
    };
  }, [sources]);
  return loaded;
}
