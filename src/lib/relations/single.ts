/**
 * A tick that one bridge per record or organization may have on (1.0.51).
 *
 * A Location's bridge to an organization says "Primary address". An organization has one: turning
 * it on for one of its Locations turns it off on the others. The rule is on the bridge's field
 * (`single` in relations/kinds.ts), so it holds for every way a bridge is written: the Related
 * box, the relations API, and the `relations` list of a record save.
 */
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { recordRelations as relationsTable } from "@/lib/db/schema";
import { getRelationKind, isTicked } from "@/lib/relations/kinds";

/** After bridge `id` was written: every `single` tick it has on is turned off on its siblings. The number changed. */
export async function releaseOtherSingles(id: string): Promise<number> {
  const db = getDb();
  const rows = await db.select().from(relationsTable).where(eq(relationsTable.id, id)).limit(1);
  const bridge = rows[0];
  if (!bridge) return 0;
  const fields = (getRelationKind(bridge.relationKind)?.fields ?? []).filter((f) => f.single && isTicked((bridge.data ?? {})[f.api_name]));
  let changed = 0;
  for (const field of fields) {
    // The end the tick is counted at: the same organization (or target record), or the same source record.
    const sameEnd =
      field.single === "source"
        ? eq(relationsTable.sourceRecordId, bridge.sourceRecordId)
        : bridge.targetOrganizationId
          ? eq(relationsTable.targetOrganizationId, bridge.targetOrganizationId)
          : eq(relationsTable.targetRecordId, bridge.targetRecordId ?? "");
    const siblings = await db
      .select({ id: relationsTable.id, data: relationsTable.data })
      .from(relationsTable)
      .where(and(eq(relationsTable.relationKind, bridge.relationKind), sameEnd, ne(relationsTable.id, bridge.id)));
    for (const sibling of siblings) {
      if (!isTicked((sibling.data ?? {})[field.api_name])) continue;
      await db.update(relationsTable).set({ data: { ...(sibling.data ?? {}), [field.api_name]: false }, updatedAt: new Date() }).where(eq(relationsTable.id, sibling.id));
      changed += 1;
    }
  }
  return changed;
}
