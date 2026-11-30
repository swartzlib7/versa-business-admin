"use client";

import { useRecordTypeLabels } from "@/components/catalog/use-record-type-labels";

/** A record type's label in a list cell. */
export function RecordTypeName({ type }: { type: string }) {
  const label = useRecordTypeLabels();
  return <>{label(type.trim())}</>;
}
