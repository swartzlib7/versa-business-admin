"use client";

import { useEffect, useState } from "react";

/** The name shown for an Element whose driver takes records of every type (Organization board). */
export const EVERY_RECORD_TYPE_LABEL = "Every record type";

const TTL_MS = 30_000;
let cached: { at: number; labels: Promise<Map<string, string>> } | null = null;

/** One request serves every cell of a listing; a renamed type shows after half a minute. */
export function loadRecordTypeLabels(): Promise<Map<string, string>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.labels;
  const labels = fetch("/api/catalog/record-types?include_inactive=1", { credentials: "include" })
    .then((res) => (res.ok ? res.json() : { data: [] }))
    .then((json: { data?: Array<{ api_name: string; label: string }> }) => new Map((json.data ?? []).map((row) => [row.api_name, row.label])))
    .catch(() => {
      cached = null;
      return new Map<string, string>();
    });
  cached = { at: Date.now(), labels };
  return labels;
}

/**
 * The label of a record type as the Records Editor names it ("Projects", not "executive_project"),
 * for the Element picker and the Elements listing. Until the catalog answers, the api name shows.
 */
export function useRecordTypeLabels(): (type: string | undefined) => string {
  const [labels, setLabels] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void loadRecordTypeLabels().then((map) => {
      if (live) setLabels(map);
    });
    return () => {
      live = false;
    };
  }, []);
  return (type) => {
    if (!type) return "";
    if (type === "*") return EVERY_RECORD_TYPE_LABEL;
    return labels?.get(type) ?? type;
  };
}
