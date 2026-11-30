/**
 * What is hidden, retired or removed on this install, and the upgrade steps it has run
 * (1.0.36, state_upgradability.md §11). Server only. One report, read by Records Editor → Retired
 * and by GET /api/catalog/retired, so an admin and an agent see the same list.
 *
 * Nothing here is kept by hand: retired and internal fields come from the marks on the release's
 * definitions (fixtures/catalog.ts), removed things from catalog/removed.ts, steps from
 * upgrade/steps.ts, and "hidden on this install" from comparing the live catalog with the seed.
 */
import {
  listAllFieldDefinitionsEverywhere,
  listAllValueSets,
  listSeedFieldDefinitions,
  listSeedValueSetItems,
  type FieldDefinition,
} from "@/lib/fixtures/catalog";
import { getRecordType } from "@/lib/fixtures/record-types";
import { REMOVED_FIELDS, REMOVED_RECORD_TYPES, REMOVED_VALUES, REMOVED_VALUE_SETS } from "@/lib/catalog/removed";
import { OLDEST_UPGRADE_FROM, UPGRADE_STEPS, stepsPastTheFloor } from "@/lib/upgrade/steps";

export type RetiredRow = {
  kind: "field" | "value";
  /** Record type api_name, or the picklist's for a value. */
  object: string;
  object_label: string;
  api_name: string;
  label: string;
  retired_in: string;
  use: string;
  read_by: string;
  written_by: string;
  /** True when nothing reads or writes it: a later release can remove it. */
  unused: boolean;
  /** Records (and lines) on this install that still hold a value. null: not counted (no database). */
  holding: number | null;
};

export type LifecycleReport = {
  retired: RetiredRow[];
  internal: Array<{ object: string; object_label: string; api_name: string; label: string; why: string }>;
  hidden_here: Array<{ object: string; object_label: string; api_name: string; label: string; shipped: boolean }>;
  removed: Array<{ kind: "field" | "record_type" | "value" | "value_set"; object: string; object_label: string; api_name: string; label: string; removed_in: string; note: string }>;
  steps: Array<{ key: string; since: string; what: string; done: boolean; past_the_floor: boolean }>;
  oldest_upgrade_from: string | null;
};

const USER_OBJECTS = new Set(["user"]);

function objectLabel(object: string): string {
  if (object === "user") return "Users";
  return getRecordType(object)?.label ?? REMOVED_RECORD_TYPES.find((t) => t.api_name === object)?.label ?? object;
}

function fieldRow(f: FieldDefinition): RetiredRow {
  return {
    kind: "field",
    object: f.object_api_name,
    object_label: objectLabel(f.object_api_name),
    api_name: f.api_name,
    label: f.label,
    retired_in: f.retired?.in ?? "",
    use: f.retired?.use ?? "",
    read_by: f.retired?.read_by ?? "",
    written_by: f.retired?.written_by ?? "",
    unused: !f.retired?.read_by && !f.retired?.written_by,
    holding: null,
  };
}

/** The report without counts: works with no database (tests, fixture mode). */
export function lifecycleReport(stepsDone: string[] = []): LifecycleReport {
  const seedFields = new Map(listSeedFieldDefinitions().map((f) => [`${f.object_api_name}::${f.api_name}`, f]));
  const live = listAllFieldDefinitionsEverywhere();
  const retired: RetiredRow[] = [];
  const internal: LifecycleReport["internal"] = [];
  const hiddenHere: LifecycleReport["hidden_here"] = [];
  for (const f of live) {
    const seed = seedFields.get(`${f.object_api_name}::${f.api_name}`);
    if (seed?.retired) retired.push(fieldRow({ ...f, retired: seed.retired }));
    else if (seed?.internal) internal.push({ object: f.object_api_name, object_label: objectLabel(f.object_api_name), api_name: f.api_name, label: f.label, why: seed.internal });
    else if (f.active === false) hiddenHere.push({ object: f.object_api_name, object_label: objectLabel(f.object_api_name), api_name: f.api_name, label: f.label, shipped: !!seed });
  }
  const sets = new Map(listAllValueSets().map((v) => [v.id, v]));
  for (const item of listSeedValueSetItems()) {
    if (!item.retired) continue;
    const set = sets.get(item.value_set_id);
    retired.push({
      kind: "value",
      object: set?.api_name ?? item.value_set_id,
      object_label: `${set?.label ?? item.value_set_id} (picklist)`,
      api_name: item.api_value,
      label: item.label,
      retired_in: item.retired.in,
      use: item.retired.use,
      read_by: item.retired.read_by ?? "",
      written_by: "",
      unused: !item.retired.read_by,
      holding: null,
    });
  }
  const byPlace = <T extends { object_label: string; label: string }>(rows: T[]) =>
    rows.sort((a, b) => a.object_label.localeCompare(b.object_label) || a.label.localeCompare(b.label));
  const removed: LifecycleReport["removed"] = [
    ...REMOVED_RECORD_TYPES.map((t) => ({ kind: "record_type" as const, object: t.api_name, object_label: t.label, api_name: t.api_name, label: t.label, removed_in: t.removed_in, note: t.note })),
    ...REMOVED_FIELDS.map((f) => ({ kind: "field" as const, object: f.object, object_label: objectLabel(f.object), api_name: f.api_name, label: f.label, removed_in: f.removed_in, note: f.note })),
    ...REMOVED_VALUE_SETS.map((v) => ({ kind: "value_set" as const, object: v.api_name, object_label: `${v.label} (picklist)`, api_name: v.api_name, label: v.label, removed_in: v.removed_in, note: v.note })),
    ...REMOVED_VALUES.map((v) => ({ kind: "value" as const, object: v.value_set, object_label: `${listAllValueSets().find((s) => s.api_name === v.value_set)?.label ?? v.value_set} (picklist)`, api_name: v.api_value, label: v.label, removed_in: v.removed_in, note: v.note })),
  ];
  const past = new Set(stepsPastTheFloor().map((s) => s.key));
  return {
    retired: byPlace(retired),
    internal: byPlace(internal),
    hidden_here: byPlace(hiddenHere),
    removed: byPlace(removed),
    steps: UPGRADE_STEPS.map((s) => ({ key: s.key, since: s.since, what: s.what, done: stepsDone.includes(s.key), past_the_floor: past.has(s.key) })),
    oldest_upgrade_from: OLDEST_UPGRADE_FROM,
  };
}

type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? (r as Row[]) : (((r as { rows?: Row[] })?.rows ?? []) as Row[]));

/** The report with, per retired field or value, how many records on this install hold a value. */
export async function lifecycleReportWithCounts(): Promise<LifecycleReport> {
  const settings = await import("@/lib/fixtures/site-settings");
  const report = lifecycleReport(settings.getSiteSettingsFixture().upgrade_steps_done ?? []);
  const { isPostgresDataSource } = await import("@/lib/db/data-source");
  if (!isPostgresDataSource()) return report;
  const { sql } = await import("drizzle-orm");
  const { getDb } = await import("@/lib/db/client");
  const db = getDb();
  const count = async (query: ReturnType<typeof sql>): Promise<number> => Number(rowsOf(await db.execute(query))[0]?.n ?? 0);
  for (const row of report.retired) {
    try {
      if (row.kind === "field" && USER_OBJECTS.has(row.object)) {
        // Users are their own table: a column, or a key of the user's data.
        row.holding =
          row.api_name === "department_id"
            ? await count(sql`SELECT count(*)::int AS n FROM users WHERE department_id IS NOT NULL`)
            : await count(sql`SELECT count(*)::int AS n FROM users WHERE coalesce(data->>${row.api_name}, '') <> ''`);
      } else if (row.kind === "field") {
        const onRecords = await count(sql`
          SELECT count(*)::int AS n FROM record r JOIN record_type t ON t.id = r.record_type_id
          WHERE t.api_name = ${row.object} AND coalesce(r.header->>${row.api_name}, '') <> ''`);
        const onLines = await count(sql`
          SELECT count(DISTINCT l.record_id)::int AS n FROM record_line l JOIN record r ON r.id = l.record_id JOIN record_type t ON t.id = r.record_type_id
          WHERE t.api_name = ${row.object} AND coalesce(l.data->>${row.api_name}, '') <> ''`);
        row.holding = onRecords + onLines;
      } else {
        let n = 0;
        for (const f of listAllFieldDefinitionsEverywhere().filter((x) => x.value_set_api_name === row.object)) {
          n += await count(sql`
            SELECT count(*)::int AS n FROM record r JOIN record_type t ON t.id = r.record_type_id
            WHERE t.api_name = ${f.object_api_name} AND r.header->>${f.api_name} = ${row.api_name}`);
        }
        row.holding = n;
      }
    } catch {
      row.holding = null;
    }
  }
  return report;
}

/** Hidden shipped definitions that say neither `retired` nor `internal`. Must be empty (lifecycle.test.ts). */
export function unmarkedHidden(): string[] {
  const fields = listSeedFieldDefinitions().filter((f) => f.active === false && !f.retired && !f.internal).map((f) => `${f.object_api_name}.${f.api_name}`);
  const sets = new Map(listAllValueSets().map((v) => [v.id, v.api_name]));
  const values = listSeedValueSetItems().filter((i) => i.active === false && !i.retired).map((i) => `${sets.get(i.value_set_id) ?? i.value_set_id}=${i.api_value}`);
  return [...fields, ...values];
}

