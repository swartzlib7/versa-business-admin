/**
 * The columns a list type opens with (1.0.50, OI-61). A plain list (not Header and lines) used to
 * open with its first four fields whatever was set: Show as column was stored on its fields and
 * read by nothing. Now the fields with Show as column on are the columns, Name first; with none
 * on, the first four as before. Each person can still add and remove columns with Columns.
 */
type ColumnField = { api_name: string; show_in_column?: boolean; active?: boolean };

export function defaultListColumns<F extends ColumnField>(fields: F[]): string[] {
  const chosen = fields.filter((f) => f.show_in_column === true && f.active !== false).map((f) => f.api_name);
  if (!chosen.length) return fields.slice(0, 4).map((f) => f.api_name);
  const hasName = fields.some((f) => f.api_name === "name" && f.active !== false);
  return hasName ? ["name", ...chosen.filter((key) => key !== "name")] : chosen;
}
