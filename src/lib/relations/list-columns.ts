/**
 * List columns from bridges (1.0.51). A kind of bridge may give the list of its source type a
 * column holding the names at the other end (`list_column` in relations/kinds.ts): the Locations
 * list shows the Organizations each Location is used by. The names come with each record as the
 * API returns it (`relations`), so the list asks for nothing more. No I/O here.
 */
import { RELATION_KINDS } from "@/lib/relations/kinds";

const KEY = "__bridge:";

/** The columns the list of this record type gets from bridges, in the order of the kinds. */
export function bridgeColumnsOf(typeApiName: string): Array<{ key: string; label: string; kind: string }> {
  if (!typeApiName) return [];
  return RELATION_KINDS.filter((k) => k.list_column && k.source_type === typeApiName).map((k) => ({ key: KEY + k.api_name, label: k.list_column as string, kind: k.api_name }));
}

/** Each bridge column's value for one record: the names at the other end, in the order added, joined by ", ". */
export function bridgeCells(record: { type_api_name?: string; relations?: Array<{ relation_kind: string; target_name?: string }> }): Record<string, string> | undefined {
  const columns = bridgeColumnsOf(record.type_api_name ?? "");
  if (!columns.length) return undefined;
  const cells: Record<string, string> = {};
  for (const column of columns) {
    cells[column.key] = (record.relations ?? [])
      .filter((r) => r.relation_kind === column.kind)
      .map((r) => (r.target_name ?? "").trim())
      .filter(Boolean)
      .join(", ");
  }
  return cells;
}
