/**
 * What has left VBA for good (1.0.36, state_upgradability.md §11 "Retiring and removing").
 *
 * The life of a shipped field, record type, picklist or picklist value that is no longer wanted:
 *   1. Retired. It is hidden and its definition says so (`retired` in fixtures/catalog.ts): since
 *      when, what to use now, and which code still reads or writes it. While nothing does, a save
 *      that sets a new value is refused. Records keep the values they hold.
 *   2. Removed, in a later release, once no code reads or writes it. Its definition is deleted
 *      from the seed, the code that only served it is deleted with it, and it is listed here.
 *      On the first start of that release the clean-up step (upgrade/remove-retired.ts) writes
 *      the values records still hold to a file and takes them out of the records.
 *
 * This list is what the clean-up step works from, what keeps a removed definition from coming
 * back out of an install's stored catalog, and what stops a later release giving an old name a
 * second meaning (lifecycle.test.ts). Entries are never edited; a list this short may stay.
 */

export type RemovedField = {
  /** Record type api_name (today's name). */
  object: string;
  api_name: string;
  label: string;
  removed_in: string;
  /** What to use now, or why it went. */
  note: string;
};

/** A removed record type takes its fields, layouts and records with it. */
export type RemovedRecordType = { api_name: string; label: string; removed_in: string; note: string };

export type RemovedValue = { value_set: string; api_value: string; label: string; removed_in: string; note: string };

/** A removed picklist takes its values with it. A field made on an install that still uses it keeps the install's copy. */
export type RemovedValueSet = { api_name: string; label: string; removed_in: string; note: string };

const POLICY = "Nothing read or wrote it. A policy has Owner (owner_id) and, on its lines, Title and Body.";
const MILESTONE = "Nothing read or wrote it. A project's lines are its tasks (migration 0020 copied milestones to tasks).";
const TICKET = "Nothing read or wrote it. An inspection has Summary and its lines.";
const DRIVER = "Nothing read it. A driver's recipe, inputs and outputs live in product code, not on the record.";
const CYCLE = "The six homepage steps live in Page Builder, Branding, Cycle Strip. The record type had been retired and held no records.";
const ELEMENT = "Nothing read it. An Element says which records a driver shows: its driver, selection, record and filter. How they are displayed (Render output, page, pager) is set on each Cell.";
const PAGE_ELEMENT = "An early list of what a canvas Cell could show, from before Elements. Nothing filled or read it. What a Cell shows is an Element (Page Builder, Canvas, Elements).";

export const REMOVED_FIELDS: RemovedField[] = [
  { object: "executive_policy", api_name: "scope", label: "Scope", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "owner", label: "Owner (text)", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "summary", label: "Summary", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "line_title", label: "Line title", removed_in: "1.0.36", note: POLICY },
  { object: "executive_policy", api_name: "line_notes", label: "Line notes", removed_in: "1.0.36", note: POLICY },
  { object: "executive_project", api_name: "milestone_title", label: "Milestone title", removed_in: "1.0.36", note: MILESTONE },
  { object: "executive_project", api_name: "milestone_date", label: "Milestone date", removed_in: "1.0.36", note: MILESTONE },
  { object: "inspection_report", api_name: "ticket_subject", label: "Ticket subject", removed_in: "1.0.36", note: TICKET },
  { object: "inspection_report", api_name: "ticket_status", label: "Ticket status", removed_in: "1.0.36", note: TICKET },
  { object: "inspection_report", api_name: "ticket_notes", label: "Ticket notes", removed_in: "1.0.36", note: TICKET },
  { object: "render_driver", api_name: "recipe_key", label: "Recipe key", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "recipe_label", label: "Recipe", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "recipe_tiles", label: "Tiles", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "inputs_json", label: "Inputs", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "outputs_json", label: "Outputs", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "supports_filter", label: "Supports filter", removed_in: "1.0.36", note: DRIVER },
  { object: "render_driver", api_name: "supports_pagination", label: "Supports pagination", removed_in: "1.0.36", note: DRIVER },
  { object: "driver_pairing", api_name: "target_kind", label: "Target kind", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "record_mode", label: "Record mode", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "input_map_json", label: "Input map", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "page_size", label: "Page size", removed_in: "1.0.38", note: ELEMENT },
  { object: "driver_pairing", api_name: "page", label: "Page", removed_in: "1.0.38", note: ELEMENT },
];

export const REMOVED_RECORD_TYPES: RemovedRecordType[] = [
  { api_name: "executive_task", label: "Tasks", removed_in: "0.7", note: "A project's lines are its tasks (migration 0020 copied the Task records to lines, 2026-10-14)." },
  { api_name: "cycle_strip", label: "Cycle Strip", removed_in: "1.0.36", note: CYCLE },
  { api_name: "page_element", label: "Elements (legacy palette)", removed_in: "1.0.36", note: PAGE_ELEMENT },
];

export const REMOVED_VALUE_SETS: RemovedValueSet[] = [
  { api_name: "page_element_driver", label: "Element driver", removed_in: "1.0.36", note: PAGE_ELEMENT },
  { api_name: "page_element_kind", label: "Element kind", removed_in: "1.0.36", note: PAGE_ELEMENT },
  { api_name: "driver_pairing_target_kind", label: "Pairing target kind", removed_in: "1.0.38", note: ELEMENT },
  { api_name: "driver_pairing_record_mode", label: "Pairing record mode", removed_in: "1.0.38", note: ELEMENT },
];

export const REMOVED_VALUES: RemovedValue[] = [
  { value_set: "public_html_slot", api_value: "contacts", label: "Contacts", removed_in: "1.0.36", note: "Nothing read or wrote it. The homepage Contacts section is filled from Organization, Contacts." },
];

const fieldKeys = new Set(REMOVED_FIELDS.map((f) => `${f.object}::${f.api_name}`));
const typeKeys = new Set(REMOVED_RECORD_TYPES.map((t) => t.api_name));
const valueKeys = new Set(REMOVED_VALUES.map((v) => `${v.value_set}::${v.api_value}`));
const setKeys = new Set(REMOVED_VALUE_SETS.map((v) => v.api_name));

export function removedField(object: string, apiName: string): RemovedField | undefined {
  if (!fieldKeys.has(`${object}::${apiName}`)) return undefined;
  return REMOVED_FIELDS.find((f) => f.object === object && f.api_name === apiName);
}

/** A removed field, or any field of a removed record type. */
export function isRemovedField(object: string, apiName: string): boolean {
  return typeKeys.has(object) || fieldKeys.has(`${object}::${apiName}`);
}

export function isRemovedRecordType(apiName: string): boolean {
  return typeKeys.has(apiName);
}

export function isRemovedValue(valueSet: string, apiValue: string): boolean {
  return valueKeys.has(`${valueSet}::${apiValue}`);
}

export function isRemovedValueSet(apiName: string): boolean {
  return setKeys.has(apiName);
}
