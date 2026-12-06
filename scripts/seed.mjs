#!/usr/bin/env node
/**
 * Install-only bootstrap seed — Primary Org + first admin.
 * (1.0.36: it no longer fills the value_set tables; nothing read them, and migration 0028 drops them.
 * Picklists come with the release, in src/lib/fixtures/catalog.ts.)
 *
 * Demo workspace content (demo orgs, departments, extra users, projects, tasks,
 * products, integrations) is NOT seeded. Insert it at runtime via
 * Settings → Modes → Insert Sample Data: live rows tagged external_id
 * `ba_sample:…` from src/lib/sample-data/pack.ts (Delete removes only those).
 *
 * Idempotent and install-only:
 *  - Primary Org + install admins: INSERT ... ON CONFLICT DO NOTHING — re-runs
 *    never modify an existing tenant's org or accounts.
 *  (1.0.37: it no longer deletes the five accounts that releases before 0.7.145 seeded; it did
 *  so by email address on every run. An install that old upgrades to 1.0.17 first.)
 *
 * Usage: node scripts/seed.mjs   (reads DATABASE_URL from .env.local)
 */
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    "DATABASE_URL is not set. Copy .env.example to .env.local or run: sudo bash scripts/provision-local-postgres.sh",
  );
  process.exit(1);
}
const sql = postgres(url, { max: 1 });

// --- Primary Org (install bootstrap; rename in Settings after first login) ---
// 1.0.53: the flag is what says which organization is the Primary Org (until 1.0.52 an install
// without it took its first organization of type "internal").
const ORG = { id: "org-1", name: "Primary Org", data: { is_primary: true } };

// --- Install admins (fixture password; see docs/ops/BUSINESS_ADMIN_OPS_MANUAL.md) ---
const ADMIN = {
  id: "user-1",
  email: "admin@example.com",
  name: "Administrator",
  role: "admin",
  type: "human",
  status: "active",
  password: "mission2026",
  data: { job_title: "Workspace administrator" },
};

const COA = {
  id: "user-coa",
  email: "coa@example.com",
  name: "COA",
  role: "admin",
  type: "agent",
  status: "active",
  password: "mission2026",
  data: { job_title: "Administrator agent (coa)" },
};

async function main() {
  console.log("Seeding business_admin (install-only) at", url.replace(/:[^:@/]+@/, ":***@"));

  // Primary Org — insert only; never modify an existing org on re-run.
  await sql`
    INSERT INTO organizations (id, name, data)
    VALUES (${ORG.id}, ${ORG.name}, ${sql.json(ORG.data)})
    ON CONFLICT (id) DO NOTHING
  `;
  console.log("primary org ok (insert-if-missing)");

  // First admin — insert only; never reset an existing account on re-run.
  const hash = bcrypt.hashSync(ADMIN.password, 10);
  await sql`
    INSERT INTO users (id, email, name, role, type, status, password_hash, data)
    VALUES (${ADMIN.id}, ${ADMIN.email}, ${ADMIN.name}, ${ADMIN.role}, ${ADMIN.type}, ${ADMIN.status}, ${hash}, ${sql.json(ADMIN.data)})
    ON CONFLICT (id) DO NOTHING
  `;
  console.log("first admin ok (insert-if-missing)");

  const coaHash = bcrypt.hashSync(COA.password, 10);
  await sql`
    INSERT INTO users (id, email, name, role, type, status, password_hash, data)
    VALUES (${COA.id}, ${COA.email}, ${COA.name}, ${COA.role}, ${COA.type}, ${COA.status}, ${coaHash}, ${sql.json(COA.data)})
    ON CONFLICT (id) DO NOTHING
  `;
  console.log("coa admin agent ok (insert-if-missing)");

  // Summary — live business tables stay empty on a fresh install by design.
  const counts = await sql`
    SELECT
      (SELECT count(*) FROM organizations) as orgs,
      (SELECT count(*) FROM users) as users,
      -- Projects and products are records (the old tables went in 1.0.37, migration 0029).
      (SELECT count(*) FROM record r JOIN record_type t ON t.id = r.record_type_id WHERE t.api_name = 'executive_project') as projects,
      -- Tasks are Project task lines since 1.0.9 (migration 0020 dropped the tasks table).
      (SELECT count(*) FROM record_line WHERE line_group = 'tasks') as tasks,
      (SELECT count(*) FROM record r JOIN record_type t ON t.id = r.record_type_id WHERE t.api_name = 'production_product') as products,
      -- 1.0.20: integrations are vendor_integration records (migration 0023 dropped the old table).
      (SELECT count(*) FROM record r JOIN record_type t ON t.id = r.record_type_id WHERE t.api_name = 'vendor_integration') as integrations
  `;
  console.table(counts);
  console.log("DONE (install-only: projects/tasks/products/integrations intentionally empty; demo content = Settings → Modes → Insert Sample Data)");
  await sql.end();
}

main().catch(async (err) => { console.error(err); try { await sql.end(); } catch {} process.exit(1); });
