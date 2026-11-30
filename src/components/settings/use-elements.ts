"use client";

import { useEffect, useSyncExternalStore } from "react";
import { codeKeyFromDriverRecord, pairingFromRecord, type ListedRecord } from "@/lib/public/driver-pairings";

/**
 * The Elements as the canvas builder needs them (1.0.38). A Cell stores only which Element it
 * places; its name, its driver and what it selects are read from here, so a Cell can never show
 * something its Element no longer says.
 */
export type ElementInfo = {
  id: string;
  name: string;
  /** False when the Element is not Active: a Cell that places it paints nothing. */
  active: boolean;
  /** The driver's Code key: its Render outputs and paging come from the driver's code. */
  codeKey: string;
  driverName: string;
  /** False when the driver is not Active: its Elements paint nothing. */
  driverActive: boolean;
  recordType: string;
  recordId: string;
};

type State = { byId: ReadonlyMap<string, ElementInfo>; loaded: boolean };

const EMPTY: State = { byId: new Map(), loaded: false };
let state: State = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function isActive(row: ListedRecord | undefined): boolean {
  return String(row?.status ?? row?.data?.status ?? "active") === "active";
}

async function list(type: string): Promise<ListedRecord[]> {
  const res = await fetch(`/api/records?type=${type}&parent_kind=environment&parent=custom`, { credentials: "include" });
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: ListedRecord[] };
  return json.data ?? [];
}

/** Read the Elements and their drivers again (the builder opens, or an Element may have changed). */
export function reloadElements(): Promise<void> {
  if (loading) return loading;
  loading = Promise.all([list("driver_pairing"), list("render_driver")])
    .then(([pairings, drivers]) => {
      const byId = new Map<string, ElementInfo>();
      for (const row of pairings) {
        const fields = pairingFromRecord(row);
        if (!fields) continue;
        const driver = drivers.find((item) => item.id === fields.driver_id);
        byId.set(row.id, {
          id: row.id,
          name: row.name?.trim() || "Element",
          active: isActive(row),
          codeKey: codeKeyFromDriverRecord(driver),
          driverName: driver?.name?.trim() || "Rendering Driver",
          driverActive: Boolean(driver) && isActive(driver),
          recordType: fields.target_record_type,
          recordId: fields.target_record_id,
        });
      }
      state = { byId, loaded: true };
    })
    .catch(() => {
      state = { byId: state.byId, loaded: true };
    })
    .finally(() => {
      loading = null;
      for (const listener of listeners) listener();
    });
  return loading;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Every Element by id. `loaded` is false until the first answer. */
export function useElements(): State {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  useEffect(() => {
    if (!state.loaded) void reloadElements();
  }, []);
  return snapshot;
}
