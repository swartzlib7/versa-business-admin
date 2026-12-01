#!/usr/bin/env node
/**
 * Back up a Versa - Business Admin install (1.0.14).
 *
 *   npm run backup                      database + settings + uploads
 *   npm run backup -- --no-uploads      skip the uploads folder
 *   npm run backup -- --out /mnt/backup write somewhere else (default: VBA_BACKUPS_DIR, else ./backups)
 *   npm run backup -- --keep 3          keep the newest 3 this once (default: the Backups kept setting)
 *
 * 1.0.40: after a run that succeeded, older backups in the same folder are deleted, so the folder
 * holds "Backups kept" of them (Settings → Data retention; 1 on a new install: a run replaces the
 * last backup). Copy a backup somewhere else to keep it. A run that failed deletes no older backup.
 *
 * 1.0.41: VBA runs this command itself, at the times of the Schedule chosen in Settings → Data
 * retention and on "Back up now" (src/lib/retention/backup-run.ts). So that failed runs cannot
 * pile up, a run writes into vba-<date>-<time>.partial-<its process id> and the folder gets its
 * name only when everything succeeded; a run that failed removes what it wrote, and a folder left
 * by a run that was killed is removed by the next run.
 *
 * Writes one folder per run, e.g. backups/vba-2026-11-19-153000/:
 *   db.dump            pg_dump custom format (restore: pg_restore -d "$DATABASE_URL" --clean db.dump)
 *   env.local          a copy of .env.local without VBA_DATA_KEY (still holds secrets: keep the backup private)
 *   data/              .data/site-settings.json, catalog.json, sample-data.json when present
 *   uploads.tar.gz     record-images/ and record-files/ from the uploads folder
 *   manifest.json      what was included, sizes, version
 *
 * Uploads: the folder is VBA_UPLOADS_DIR (default .data). When it is a drive
 * that is already backed up (a synced Google Drive / OneDrive folder), skip it
 * with --no-uploads or set VBA_BACKUP_UPLOADS=false in .env.local.
 * Needs pg_dump on the PATH for the database part (DATA_SOURCE=postgres).
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log("Usage: npm run backup -- [--out DIR] [--keep N] [--no-uploads | --uploads]");
  process.exit(0);
}
const outIndex = args.indexOf("--out");
const outRoot = resolve(outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : process.env.VBA_BACKUPS_DIR?.trim() || "backups");
const keepIndex = args.indexOf("--keep");
const keepArg = keepIndex >= 0 ? Number(args[keepIndex + 1]) : null;
if (keepArg !== null && !(Number.isInteger(keepArg) && keepArg >= 1)) {
  console.error("--keep needs a whole number, 1 or more.");
  process.exit(1);
}
const envWantsUploads = (process.env.VBA_BACKUP_UPLOADS ?? "true").trim().toLowerCase() !== "false";
const includeUploads = args.includes("--uploads") ? true : args.includes("--no-uploads") ? false : envWantsUploads;

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const finalDir = join(outRoot, `vba-${stamp}`);
/** Written here; named `finalDir` only when the run succeeded. */
const dir = `${finalDir}.partial-${process.pid}`;

// 1.0.41: whatever stops the run (a folder that cannot be written, a full disk), it says why in
// one line, keeps nothing of its own and deletes no older backup.
process.on("uncaughtException", (err) => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Nothing more can be done about the folder here.
  }
  console.error(`Backup failed: ${err?.message ?? err}.`);
  console.error("Nothing from this run was kept, and no older backup was deleted.");
  process.exit(1);
});
if (existsSync(finalDir)) throw new Error(`a backup named ${finalDir} exists already (two runs in the same second); run it again`);
mkdirSync(outRoot, { recursive: true });

// What a run that was killed left behind (its process is gone). A run still under way is left alone.
for (const name of readdirSync(outRoot)) {
  const left = /^vba-\d{4}-\d{2}-\d{2}-\d{4,6}\.partial-(\d+)$/.exec(name);
  if (!left) continue;
  let alive = true;
  try {
    process.kill(Number(left[1]), 0);
  } catch (err) {
    alive = err?.code === "EPERM";
  }
  if (alive) continue;
  rmSync(join(outRoot, name), { recursive: true, force: true });
  console.log(`  – removed what a stopped run left: ${name}`);
}
mkdirSync(dir, { recursive: true });

const version = (() => {
  try {
    return JSON.parse(readFileSync("package.json", "utf8")).version;
  } catch {
    return "unknown";
  }
})();
const manifest = { product: "Versa - Business Admin", version, created_at: now.toISOString(), items: [], skipped: [] };
const size = (file) => (existsSync(file) ? statSync(file).size : 0);
/** Why the run failed, one line per part that did; empty when it succeeded. */
const failures = [];

// 1. Database
const usesPostgres = (process.env.DATA_SOURCE ?? "postgres").trim() !== "fixture";
if (usesPostgres && process.env.DATABASE_URL) {
  const file = join(dir, "db.dump");
  const run = spawnSync("pg_dump", [process.env.DATABASE_URL, "-Fc", "-f", file], { stdio: ["ignore", "inherit", "inherit"] });
  if (run.status === 0) {
    manifest.items.push({ item: "database", file: "db.dump", bytes: size(file) });
  } else {
    failures.push(`database: ${run.error ? String(run.error.message) : `pg_dump exited ${run.status}`}`);
  }
} else {
  manifest.skipped.push({ item: "database", reason: usesPostgres ? "DATABASE_URL is not set" : "DATA_SOURCE=fixture (no database)" });
}

// 2. Settings files
if (existsSync(".env.local")) {
  // 1.0.19: the data key that encrypts stored credentials is left out, so a backup never
  // carries the key to its own secrets. Keep the key apart (Ops Manual §3.7, §5.2.15).
  const env = readFileSync(".env.local", "utf8").replace(
    /^(\s*(?:export\s+)?VBA_DATA_KEY\s*=).*$/gm,
    "# VBA_DATA_KEY= (left out of the backup: restore it from where you keep the key)",
  );
  writeFileSync(join(dir, "env.local"), env, { mode: 0o600 });
  manifest.items.push({ item: "env", file: "env.local", bytes: Buffer.byteLength(env), note: "VBA_DATA_KEY left out" });
}
mkdirSync(join(dir, "data"), { recursive: true });
for (const name of ["site-settings.json", "catalog.json", "sample-data.json"]) {
  const from = join(".data", name);
  if (!existsSync(from)) continue;
  copyFileSync(from, join(dir, "data", name));
  manifest.items.push({ item: "data", file: `data/${name}`, bytes: size(from) });
}

// 3. Uploads (optional)
const uploadsRoot = process.env.VBA_UPLOADS_DIR?.trim() ? resolve(process.env.VBA_UPLOADS_DIR.trim()) : resolve(".data");
const uploadDirs = ["record-images", "record-files"].filter((name) => existsSync(join(uploadsRoot, name)));
if (!includeUploads) {
  manifest.skipped.push({ item: "uploads", reason: "turned off (--no-uploads or VBA_BACKUP_UPLOADS=false)", folder: uploadsRoot });
} else if (!uploadDirs.length) {
  manifest.skipped.push({ item: "uploads", reason: "no uploads yet", folder: uploadsRoot });
} else {
  const file = join(dir, "uploads.tar.gz");
  const run = spawnSync("tar", ["-czf", file, "-C", uploadsRoot, ...uploadDirs], { stdio: ["ignore", "inherit", "inherit"] });
  if (run.status === 0) {
    manifest.items.push({ item: "uploads", file: "uploads.tar.gz", bytes: size(file), folder: uploadsRoot, includes: uploadDirs });
  } else {
    failures.push(`uploads: ${run.error ? String(run.error.message) : `tar exited ${run.status}`} (${uploadsRoot})`);
  }
}

writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

const mb = (n) => `${(n / (1024 * 1024)).toFixed(1)} MB`;
if (failures.length) {
  // 1.0.41: a failed run keeps nothing, so runs that fail night after night cannot fill the disk.
  rmSync(dir, { recursive: true, force: true });
  console.error(`Backup failed: ${failures.join("; ")}.`);
  console.error("Nothing from this run was kept, and no older backup was deleted.");
  process.exit(1);
}
renameSync(dir, finalDir);
console.log(`Backup written to ${finalDir}`);
for (const item of manifest.items) console.log(`  ✓ ${item.file} (${mb(item.bytes)})`);
for (const item of manifest.skipped) console.log(`  – ${item.item}: ${item.reason}`);

// 4. Older backups (1.0.40). Only folders this script named, in the folder just written to.
/** The Backups kept setting, or null when it cannot be read (then nothing is deleted). */
async function backupsKept() {
  if (keepArg !== null) return keepArg;
  if (!usesPostgres || !process.env.DATABASE_URL) return null;
  const { default: postgres } = await import("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    const rows = await sql`SELECT body->'data_retention'->>'backups_kept' AS kept FROM site_settings WHERE id = 'site'`;
    if (!rows.length) return null;
    const kept = Number(rows[0].kept ?? 1); // not set yet: a new install's 1
    return Number.isInteger(kept) && kept >= 1 ? kept : 1;
  } catch {
    return null;
  } finally {
    await sql.end({ timeout: 5 });
  }
}
const kept = await backupsKept();
if (kept === null) {
  console.log("  – older backups: kept (the Backups kept setting could not be read; use --keep N)");
} else {
  const older = readdirSync(outRoot)
    .filter((name) => /^vba-\d{4}-\d{2}-\d{2}-\d{4,6}$/.test(name) && statSync(join(outRoot, name)).isDirectory())
    .sort()
    .reverse()
    .slice(kept);
  for (const name of older) {
    rmSync(join(outRoot, name), { recursive: true, force: true });
    console.log(`  – deleted older backup ${name} (Backups kept: ${kept})`);
  }
}
