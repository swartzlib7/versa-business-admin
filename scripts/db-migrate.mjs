#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
if (!process.env.DATABASE_URL) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env.local or run: sudo bash scripts/provision-local-postgres.sh",
  );
  process.exit(1);
}

/** "1.0.16-r1" against "1.0.17": negative when a is older. Same rule as src/lib/upgrade/versions.ts. */
function compareVersions(a, b) {
  const parts = (v) => v.split(/[.\-]/).map((p) => Number.parseInt(p, 10) || 0);
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * 1.0.37: an install older than the oldest release this one upgrades from is refused here, before
 * any migration runs, so nothing is changed. The age is read from the stored catalog stamp
 * (src/lib/upgrade/floor.json says which stamp the oldest release writes). A database with no
 * catalog yet is a new install and passes.
 */
async function refuseAnInstallThatIsTooOld() {
  const here = dirname(fileURLToPath(import.meta.url));
  const floor = JSON.parse(readFileSync(resolve(here, "../src/lib/upgrade/floor.json"), "utf8"));
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const [{ present }] = await sql`SELECT to_regclass('public.catalog_overlay') IS NOT NULL AS present`;
    if (!present) return;
    // The install's own row carries its stamp. A row left from before 1.0.0 (id "site") may sit
    // beside it with an older one, so the newest stamp of any row is the install's.
    const rows = await sql`SELECT body->>'seed_pack' AS stamp FROM catalog_overlay`;
    const stamps = rows.map((row) => String(row.stamp ?? "").trim()).filter(Boolean);
    if (!stamps.length) return;
    const stamp = stamps.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
    if (compareVersions(stamp, floor.catalog_stamp) >= 0) return;
    console.error(
      `This install was last run on a release older than ${floor.version} (its catalog stamp is ${stamp}; ${floor.version} writes ${floor.catalog_stamp}). ` +
        `This release upgrades from ${floor.version} or newer. Upgrade to ${floor.version} first and start it once, then upgrade to this release. Nothing was changed.`,
    );
    process.exit(1);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * 1.0.39: migration 0030 drops the departments table and users.department_id. Only the install
 * seed before 0.7.136 wrote either, so an install first seeded before that may still hold rows.
 * What is there is written to .data/removed first, in the format of the clean-up step's file
 * (src/lib/upgrade/remove-retired.ts); if the file cannot be written nothing is migrated. Once
 * the table is gone this finds nothing. It goes when no install can be older than 1.0.39.
 */
async function saveDepartmentsBeforeTheyAreDropped() {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const [{ present }] = await sql`SELECT to_regclass('public.departments') IS NOT NULL AS present`;
    if (!present) return;
    const departments = await sql`SELECT * FROM departments`;
    const [{ has_column }] = await sql`
      SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'department_id') AS has_column`;
    const users = has_column ? await sql`SELECT id, name, department_id FROM users WHERE department_id IS NOT NULL` : [];
    if (!departments.length && !users.length) return;
    const entries = [
      ...departments.map((row) => ({ kind: "record", record_type: "department", record_id: row.id, record_name: row.name, header: row, lines: [] })),
      ...users.map((row) => ({ kind: "field", record_type: "user", field: "department_id", record_id: row.id, record_name: row.name, value: row.department_id })),
    ];
    const dir = resolve(process.cwd(), ".data", "removed");
    mkdirSync(dir, { recursive: true });
    const file = resolve(dir, `removed-1.0.39-departments-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    writeFileSync(file, JSON.stringify({ version: "1.0.39", removed_at: new Date().toISOString(), entries }, null, 2), { mode: 0o600 });
    console.log(`The departments table goes in this release: ${departments.length} department(s) and ${users.length} user(s) with a department were saved in ${file}.`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

await refuseAnInstallThatIsTooOld();
await saveDepartmentsBeforeTheyAreDropped();

const child = spawn("npx", ["drizzle-kit", "migrate"], {
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 1));
