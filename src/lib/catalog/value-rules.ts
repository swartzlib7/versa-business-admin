/**
 * Rules that name a picklist value (1.0.33, open item OI-22). A filter or a condition names values
 * as text: one value, or several separated by commas ("shipped, delivered"), compared without
 * regard to case. When a value's developer value is renamed, or it is deleted with a replacement,
 * these helpers find and rewrite it there. No disk or DB access here.
 */

const parts = (stored: unknown) =>
  String(stored ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

/** Does a rule's value text name `value` (alone, or as one of a comma list)? */
export function namesValue(stored: unknown, value: string): boolean {
  const want = value.trim().toLowerCase();
  return !!want && parts(stored).some((p) => p.toLowerCase() === want);
}

/** The rule's value text with `from` swapped for `to` (other values and their order kept, no doubles). */
export function swapNamedValue(stored: unknown, from: string, to: string): string {
  const want = from.trim().toLowerCase();
  const out: string[] = [];
  for (const p of parts(stored)) {
    const next = p.toLowerCase() === want ? to : p;
    if (!out.some((seen) => seen.toLowerCase() === next.toLowerCase())) out.push(next);
  }
  return out.join(", ");
}

/**
 * One rule slot: `value` is the text held now, `set` writes the new text. Counts 1 when the slot
 * names `from`; rewrites it when `to` is given (null only counts).
 */
export function renameInSlot(value: unknown, set: (next: string) => void, from: string, to: string | null): number {
  if (!namesValue(value, from)) return 0;
  if (to !== null) set(swapNamedValue(value, from, to));
  return 1;
}
