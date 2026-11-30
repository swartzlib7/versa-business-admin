/**
 * The clean-up step of a release (1.0.36, state_upgradability.md §11): what the release removed
 * (catalog/removed.ts) is taken out of this install's records.
 *
 * For every field removed in `version`: the values records and their lines still hold are written
 * to a file, then the key is taken out of every record and line of that type. A user is not a
 * record: a removed User field is a key of the user's data (table users), saved and taken out the
 * same way (1.0.39). For every record
 * type removed: its records are written to the file and deleted, then its row. For every picklist
 * value removed: records that hold it have that field emptied, after the file is written.
 *
 * The file is .data/removed/removed-<version>-<time>.json: one entry per value, with the record's
 * id and name. Nothing reads it; it is there so a removal can be looked up or put back by hand,
 * and it can be deleted once the upgrade has been checked. No file is written when nothing was held.
 *
 * The definitions themselves are gone from the release's seed, and catalog/removed.ts keeps them
 * from coming back out of the stored catalog. Runs once per install as an upgrade step.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { REMOVED_FIELDS, REMOVED_RECORD_TYPES, REMOVED_VALUES, USER_OBJECT } from "@/lib/catalog/removed";

export type RemovedEntry =
  | { kind: "field"; record_type: string; field: string; record_id: string; record_name: string; line_id?: string; value: string }
  | { kind: "record"; record_type: string; record_id: string; record_name: string; header: unknown; lines: unknown[] }
  | { kind: "value"; record_type: string; field: string; record_id: string; record_name: string; value: string };

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? (r as Row[]) : (((r as { rows?: Row[] })?.rows ?? []) as Row[]));
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export async function removeRetired(version: string): Promise<string | void> {
  const fields = REMOVED_FIELDS.filter((f) => f.removed_in === version);
  const types = REMOVED_RECORD_TYPES.filter((t) => t.removed_in === version);
  const values = REMOVED_VALUES.filter((v) => v.removed_in === version);
  if (!fields.length && !types.length && !values.length) return;

  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/lib/db/client");
  const { ensureRecordTypesFromRegistry } = await import("@/lib/db/records-store");
  // Record types carry today's names in the database before anything is matched by name.
  await ensureRecordTypesFromRegistry();
  const db = getDb();
  const typeIds = async (apiName: string): Promise<string[]> =>
    rowsOf(await db.execute(sql`SELECT id FROM record_type WHERE api_name = ${apiName}`)).map((r) => text(r.id));

  const entries: RemovedEntry[] = [];
  // What to do once the file is written. Nothing is taken out before that.
  const work: Array<() => Promise<unknown>> = [];
  const touchedFields = new Set<string>();

  // Whole record types first, so their fields below find nothing left to do.
  const goneTypes: string[] = [];
  for (const type of types) {
    for (const id of await typeIds(type.api_name)) {
      const records = rowsOf(await db.execute(sql`SELECT id, header FROM record WHERE record_type_id = ${id}`));
      for (const rec of records) {
        const lines = rowsOf(await db.execute(sql`SELECT id, line_group, data FROM record_line WHERE record_id = ${text(rec.id)}`));
        const header = (rec.header ?? {}) as Row;
        entries.push({ kind: "record", record_type: type.api_name, record_id: text(rec.id), record_name: text(header.name), header, lines });
      }
      work.push(() => db.execute(sql`DELETE FROM record WHERE record_type_id = ${id}`));
      work.push(() => db.execute(sql`DELETE FROM record_type WHERE id = ${id}`));
      goneTypes.push(type.label);
    }
  }

  for (const field of fields) {
    if (types.some((t) => t.api_name === field.object)) continue;
    if (field.object === USER_OBJECT) {
      const held = rowsOf(await db.execute(sql`SELECT id, name, data->>${field.api_name} AS value FROM users WHERE data ? ${field.api_name}`));
      for (const user of held) {
        if (!text(user.value).trim()) continue;
        entries.push({ kind: "field", record_type: USER_OBJECT, field: field.api_name, record_id: text(user.id), record_name: text(user.name), value: text(user.value) });
        touchedFields.add(`${field.object}.${field.api_name}`);
      }
      if (held.length) work.push(() => db.execute(sql`UPDATE users SET data = data - ${field.api_name} WHERE data ? ${field.api_name}`));
      continue;
    }
    for (const id of await typeIds(field.object)) {
      const held = rowsOf(
        await db.execute(sql`SELECT id, header->>'name' AS name, header->>${field.api_name} AS value FROM record WHERE record_type_id = ${id} AND header ? ${field.api_name}`),
      );
      for (const rec of held) {
        if (!text(rec.value).trim()) continue;
        entries.push({ kind: "field", record_type: field.object, field: field.api_name, record_id: text(rec.id), record_name: text(rec.name), value: text(rec.value) });
        touchedFields.add(`${field.object}.${field.api_name}`);
      }
      if (held.length) work.push(() => db.execute(sql`UPDATE record SET header = header - ${field.api_name} WHERE record_type_id = ${id} AND header ? ${field.api_name}`));
      const heldLines = rowsOf(
        await db.execute(sql`
          SELECT l.id, l.record_id, r.header->>'name' AS name, l.data->>${field.api_name} AS value
          FROM record_line l JOIN record r ON r.id = l.record_id
          WHERE r.record_type_id = ${id} AND l.data ? ${field.api_name}`),
      );
      for (const line of heldLines) {
        if (!text(line.value).trim()) continue;
        entries.push({ kind: "field", record_type: field.object, field: field.api_name, record_id: text(line.record_id), record_name: text(line.name), line_id: text(line.id), value: text(line.value) });
        touchedFields.add(`${field.object}.${field.api_name}`);
      }
      if (heldLines.length) {
        work.push(() =>
          db.execute(sql`
            UPDATE record_line SET data = data - ${field.api_name}
            WHERE data ? ${field.api_name} AND record_id IN (SELECT id FROM record WHERE record_type_id = ${id})`),
        );
      }
    }
  }

  if (values.length) {
    const { listAllFieldDefinitionsEverywhere } = await import("@/lib/fixtures/catalog");
    for (const value of values) {
      for (const field of listAllFieldDefinitionsEverywhere().filter((f) => f.value_set_api_name === value.value_set)) {
        for (const id of await typeIds(field.object_api_name)) {
          const held = rowsOf(
            await db.execute(sql`SELECT id, header->>'name' AS name FROM record WHERE record_type_id = ${id} AND header->>${field.api_name} = ${value.api_value}`),
          );
          for (const rec of held) {
            entries.push({ kind: "value", record_type: field.object_api_name, field: field.api_name, record_id: text(rec.id), record_name: text(rec.name), value: value.api_value });
          }
          if (held.length) {
            work.push(() => db.execute(sql`UPDATE record SET header = header - ${field.api_name} WHERE record_type_id = ${id} AND header->>${field.api_name} = ${value.api_value}`));
          }
        }
      }
    }
  }

  let file = "";
  if (entries.length) {
    const dir = path.join(process.cwd(), ".data", "removed");
    mkdirSync(dir, { recursive: true });
    file = path.join(dir, `removed-${version}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    // Written before anything is taken out: if this fails the step fails and nothing is removed.
    writeFileSync(file, JSON.stringify({ version, removed_at: new Date().toISOString(), entries }, null, 2), { mode: 0o600 });
  }
  for (const run of work) await run();

  const parts: string[] = [];
  const fieldValues = entries.filter((e) => e.kind === "field").length;
  const fromUsers = entries.some((e) => e.kind === "field" && e.record_type === USER_OBJECT);
  if (fieldValues) parts.push(`${fieldValues} stored value(s) of ${touchedFields.size} removed field(s) taken out of the records${fromUsers ? " and users" : ""}`);
  const pickValues = entries.filter((e) => e.kind === "value").length;
  if (pickValues) parts.push(`${pickValues} record(s) no longer hold a removed picklist value`);
  const records = entries.filter((e) => e.kind === "record").length;
  if (goneTypes.length) parts.push(`record type(s) removed: ${[...new Set(goneTypes)].join(", ")}${records ? ` (${records} record(s))` : ""}`);
  if (!parts.length) return;
  return `${parts.join("; ")}.${file ? ` What was held is saved in ${file}.` : ""}`;
}
