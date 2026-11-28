/**
 * Pick lists are alphabetical (1.0.31, design rule; state_open_items.md OI-17). Every list a person
 * picks from is sorted by what it shows, so an entry is found by its name. The one exception is a
 * list whose values follow a process or a sequence (Status: Draft, Packed, Shipped, Delivered;
 * Priority; units of time): that keeps its own order and is not passed through here.
 *
 * "Other" goes last, as people expect it.
 */
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const isOther = (label: string) => /^other\b/i.test(label.trim());

export function compareLabels(a: string, b: string): number {
  const ao = isOther(a);
  const bo = isOther(b);
  if (ao !== bo) return ao ? 1 : -1;
  return collator.compare(a.trim(), b.trim());
}

/** A copy of `items` in alphabetical order of `label(item)`. */
export function sortByLabel<T>(items: readonly T[], label: (item: T) => string | null | undefined): T[] {
  return [...items].sort((a, b) => compareLabels(String(label(a) ?? ""), String(label(b) ?? "")));
}

/** Picklist values and their labels (parallel arrays), in alphabetical order of the labels. */
export function sortOptionPairs(options: string[], labels?: string[]): { options: string[]; optionLabels?: string[] } {
  const pairs = options.map((value, i) => ({ value, label: labels?.[i] ?? value }));
  const sorted = sortByLabel(pairs, (p) => p.label);
  return { options: sorted.map((p) => p.value), optionLabels: labels ? sorted.map((p) => p.label) : undefined };
}
