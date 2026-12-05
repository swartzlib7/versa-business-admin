/**
 * 1.0.44 (OI-60): in one list of a record type, a label names one field.
 *
 * A list is what a person sees side by side: the header fields of a type, or one table of its
 * lines (a Header-and-lines type may have several, `src/lib/records/line-groups.ts`). Two active
 * fields with one label in the same list cannot be told apart in the list's columns, in the
 * Columns picker or in the Filter. Projects has a header Status and a task Status by design:
 * those are two lists.
 *
 * Pure (fields in, answer out), so the rule has a unit test and a screen can use it too.
 */
import { fieldGroup, mainGroupKey } from "@/lib/records/line-groups";

export type LabelledField = {
  api_name: string;
  label: string;
  active?: boolean;
  zone_role?: "header" | "list" | null;
  line_group?: string | null;
};

/** Two labels are the same when they read the same: case and spacing do not make a new label. */
export function labelKey(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/** The list a field is shown in: "header", or "lines:<group>" for one table of lines. */
export function fieldListKey(field: LabelledField, fields: LabelledField[]): string {
  return field.zone_role === "list" ? "lines:" + fieldGroup(field, mainGroupKey(fields)) : "header";
}

/**
 * The other active field of the type that already has this field's label in the same list, or null.
 * `fields` are the type's fields; the field itself may be among them (it is matched by api_name).
 */
export function fieldWithSameLabel<F extends LabelledField>(field: LabelledField, fields: F[]): F | null {
  const all: LabelledField[] = [...fields.filter((f) => f.api_name !== field.api_name), field];
  const key = labelKey(field.label);
  const list = fieldListKey(field, all);
  return (
    fields.find(
      (f) => f.api_name !== field.api_name && f.active !== false && labelKey(f.label) === key && fieldListKey(f, all) === list,
    ) ?? null
  );
}

/** Did a change move the field to a label or a list it was not in, or bring it back from hidden? */
export function labelPlaceChanged(before: LabelledField, after: LabelledField, fields: LabelledField[]): boolean {
  if (before.active === false && after.active !== false) return true;
  if (labelKey(before.label) !== labelKey(after.label)) return true;
  const others = fields.filter((f) => f.api_name !== before.api_name);
  return fieldListKey(before, [...others, before]) !== fieldListKey(after, [...others, after]);
}
