#!/usr/bin/env node
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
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

await refuseAnInstallThatIsTooOld();

const child = spawn("npx", ["drizzle-kit", "migrate"], {
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 1));
