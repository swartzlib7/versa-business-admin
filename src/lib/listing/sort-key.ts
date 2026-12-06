// 1.0.43: a list column sorts by what it shows, not by the stored value behind it. A pick list
// sorts by its labels, a number by its size, a linked record by its name.

import type { ListingField } from "@/components/listing/entity-listing";
import { isRecordTypeLookup } from "@/lib/catalog/lookup-targets";
import { displayDateValue } from "@/lib/datetime-display";
import { parseIdList, parseTextList } from "@/lib/records/list-values";
import { parseRecordFiles } from "@/lib/records/record-file-refs";

/** What one cell sorts by: its number when the column holds numbers, else its shown text. */
export type SortKey = { num: number | null; text: string };

/** The part of a field the sort reads. */
export type SortField = Pick<ListingField, "kind" | "options" | "optionLabels" | "hiddenLabels" | "secret" | "lookupObjectApiName">;

/**
 * Where a column's shown names come from: "organization", "user", "record_type" or
 * "records:<type>". Null when the column shows its stored value.
 */
export function nameSource(field: SortField | undefined): string | null {
  const target = field?.lookupObjectApiName;
  if (!field || !target || target === "record") return null;
  if (target === "render_driver") return "records:render_driver";
  if (target === "record_type") return "record_type";
  if (field.kind === "multi_lookup") return `records:${target}`;
  if (target === "user") return "user";
  if (field.kind !== "lookup") return null;
  if (target === "organization") return "organization";
  return isRecordTypeLookup(target) ? `records:${target}` : null;
}

function numberOf(raw: string): number | null {
  const text = raw.trim().replace(/,/g, "");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/** What a cell sorts by, from its field and stored value. `names` are a lookup column's names by id, null until loaded. */
export function sortKeyOf(field: SortField | undefined, raw: string, names: Map<string, string> | null): SortKey {
  if (!field) return { num: null, text: raw };
  if (field.secret) return { num: null, text: "" };
  if (nameSource(field)) {
    if (!names) return { num: null, text: raw };
    const ids = field.kind === "multi_lookup" ? parseIdList(raw) : raw.trim() ? [raw.trim()] : [];
    return { num: null, text: ids.map((id) => names.get(id) ?? "").join(", ") };
  }
  switch (field.kind) {
    case "select": {
      const i = field.options?.indexOf(raw) ?? -1;
      return { num: null, text: (i >= 0 ? field.optionLabels?.[i] : field.hiddenLabels?.[raw]) ?? raw };
    }
    case "number":
    case "slider":
    case "summary":
    case "formula":
      return { num: numberOf(raw), text: raw };
    case "boolean":
      return { num: null, text: raw === "true" || raw === "1" ? "Yes" : raw === "false" || raw === "0" ? "No" : raw };
    case "text_list":
      return { num: parseTextList(raw).length, text: "" };
    case "attachments":
      return { num: parseRecordFiles(raw).length, text: "" };
    default:
      return { num: null, text: raw };
  }
}

/**
 * What a cell shows, as text, for the list Filter (1.0.50, OI-63). The Filter matched the stored
 * value only, so typing a linked record's name found nothing (the cell holds its id), and a date
 * typed the way the column shows it ("5 Dec 2026") did not match "2026-12-05". `names` are a
 * lookup column's names by id, null until loaded.
 */
export function shownTextOf(field: SortField | undefined, raw: string, names: Map<string, string> | null): string {
  if (!field || field.secret) return "";
  if ((field.kind === "date" || field.kind === "datetime") && raw.trim()) return displayDateValue(raw, field.kind);
  if (nameSource(field) && !names) return "";
  return sortKeyOf(field, raw, names).text;
}

/** Numbers by size (an empty cell before every number); text as read, "Item 2" before "Item 10". */
export function compareSortKeys(a: SortKey, b: SortKey): number {
  if (a.num != null && b.num != null) return a.num - b.num;
  if (a.num != null && !b.text.trim()) return 1;
  if (b.num != null && !a.text.trim()) return -1;
  return a.text.localeCompare(b.text, undefined, { sensitivity: "base", numeric: true });
}
