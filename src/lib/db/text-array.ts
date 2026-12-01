/**
 * A list of texts as one Postgres array value (`'{"a","b"}'`), for `= ANY(${textArray(ids)}::text[])`.
 * A JavaScript array placed in a drizzle `sql` template becomes a list of parameters, one each;
 * this is one parameter however long the list is.
 */
export function textArray(values: string[]): string {
  return `{${values.map((v) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
}
