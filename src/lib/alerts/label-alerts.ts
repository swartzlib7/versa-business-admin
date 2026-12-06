/**
 * The alert for a label a release brought that a field of this install already had (1.0.50, OI-65).
 *
 * In one list of a record type a label names one field (catalog/field-labels.ts, 1.0.44): the rule
 * refuses a field this install makes or renames into a label that is taken. A release is not
 * asked: when it adds a field to a shipped type (say "Rate" on Organizations), the field is merged
 * in at the first start, and an install whose own field there is already labelled "Rate" then has
 * two. Records Editor marks both, but nobody is told. This line tells the administrators, names
 * the pairs, and goes when one of each pair is renamed or hidden.
 *
 * Only a pair of one shipped field and one field of the install's own is told: two shipped fields
 * never share a label (a unit test holds that), and two of the install's own are refused when made.
 */
import type { AdminAlert } from "@/lib/alerts/admin-alerts";
import { fieldWithSameLabel, type LabelledField } from "@/lib/catalog/field-labels";

type Field = LabelledField & { object_api_name: string };
export type LabelPair = { object: string; object_label: string; label: string; shipped: string; own: string };

/** The pairs, in the order of the objects' labels. `isShipped`: did the field come with the release? */
export function sameLabelPairs(fields: Field[], isShipped: (field: Field) => boolean, objectLabel: (object: string) => string): LabelPair[] {
  const byObject = new Map<string, Field[]>();
  for (const field of fields) byObject.set(field.object_api_name, [...(byObject.get(field.object_api_name) ?? []), field]);
  const pairs: LabelPair[] = [];
  for (const [object, own] of byObject) {
    for (const field of own) {
      if (field.active === false || isShipped(field)) continue;
      const other = fieldWithSameLabel(field, own);
      if (other && isShipped(other)) pairs.push({ object, object_label: objectLabel(object), label: other.label, shipped: other.api_name, own: field.api_name });
    }
  }
  return pairs.sort((a, b) => a.object_label.localeCompare(b.object_label) || a.label.localeCompare(b.label));
}

const SHOWN = 3;

export function labelAlert(pairs: LabelPair[]): AdminAlert[] {
  if (!pairs.length) return [];
  const one = (p: LabelPair) => `${p.object_label} has two fields labelled "${p.label}": one that came with a release (${p.shipped}) and one of your own (${p.own})`;
  const text =
    pairs.length === 1
      ? `${one(pairs[0])}. In a list, in Columns and in the Filter they cannot be told apart. Give one of them another label.`
      : `${pairs.length} labels are on two fields of one record type, one that came with a release and one of your own: ${pairs.slice(0, SHOWN).map((p) => `"${p.label}" on ${p.object_label} (${p.shipped}, ${p.own})`).join("; ")}${pairs.length > SHOWN ? `; and ${pairs.length - SHOWN} more` : ""}. In a list they cannot be told apart. Give one of each pair another label.`;
  return [{ key: "same-label", text, href: "/records-editor?tab=fields", link: "Open Records Editor → Field" }];
}

/** The alert for this install's catalog as it stands. */
export async function labelAlerts(): Promise<AdminAlert[]> {
  const { listAllFieldDefinitionsEverywhere, listSeedFieldDefinitions } = await import("@/lib/fixtures/catalog");
  const { getRecordType } = await import("@/lib/fixtures/record-types");
  const shipped = new Set(listSeedFieldDefinitions().map((f) => `${f.object_api_name}::${f.api_name}`));
  return labelAlert(
    sameLabelPairs(
      listAllFieldDefinitionsEverywhere(),
      (f) => shipped.has(`${f.object_api_name}::${f.api_name}`),
      (object) => getRecordType(object)?.label ?? (object === "organization" ? "Organizations" : object),
    ),
  );
}
