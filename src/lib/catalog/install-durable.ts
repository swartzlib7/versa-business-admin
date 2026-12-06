/**
 * Server-only: wire catalog memory to the durable overlay store.
 * Import from Node route handlers / root layout — never from client components.
 */
import {
  applyCatalogOverlay,
  exportCatalogLive,
  installCatalogDurableHooks,
  resetCatalog,
} from "@/lib/fixtures/catalog";
import {
  applyLayoutOverlay,
  exportLayoutConfigs,
  installLayoutDurableHooks,
} from "@/lib/catalog/layout-storage";
import {
  applyRecordTypeOverlay,
  exportRecordTypesLive,
  installRecordTypeDurableHooks,
  resetRecordTypes,
} from "@/lib/fixtures/record-types";
import {
  emptyOverlay,
  readOverlayFile,
  readOverlayPostgres,
  catalogWithNoOwner,
  writeOverlayFile,
  writeOverlayPostgres,
  CATALOG_SEED_PACK,
  type CatalogOverlay,
} from "@/lib/catalog/durable";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { OLDEST_UPGRADE_FROM, olderThanTheFloor } from "@/lib/upgrade/steps";

const FLAG = "__versaCatalogDurableInstalled__";

let hydrating = false;
// 1.0.32: once per process, not once per bundle. This module loads in several bundles (each page
// and route group has its own copy), while the catalog it fills lives on globalThis. A copy loading
// later (the first visit to a page after a start) used to read the database again and lay that
// over memory, so a catalog change saved a moment earlier could be lost.
const HYDRATED_KEY = "__vbaCatalogHydrated__";
const CHANGED_KEY = "__vbaCatalogChangedSinceStart__";
const flags = globalThis as Record<string, unknown>;

function liveOverlay(): CatalogOverlay {
  return {
    ...emptyOverlay(),
    ...exportCatalogLive(),
    ...exportRecordTypesLive(),
    seed_pack: CATALOG_SEED_PACK,
    layoutConfigs: exportLayoutConfigs(),
  };
}

async function stampOverlay(overlay: CatalogOverlay): Promise<CatalogOverlay> {
  const { resolveCatalogOverlayId } = await import("@/lib/catalog/overlay-scope");
  const organization_id = await resolveCatalogOverlayId();
  return { ...overlay, organization_id };
}

function applyAll(overlay: CatalogOverlay, opts?: { systemSeedWins?: boolean }): void {
  hydrating = true;
  try {
    resetCatalog();
    resetRecordTypes();
    applyCatalogOverlay({ ...overlay, systemSeedWins: opts?.systemSeedWins });
    applyRecordTypeOverlay({ ...overlay, systemSeedWins: opts?.systemSeedWins });
    applyLayoutOverlay(overlay);
  } finally {
    hydrating = false;
  }
}

const WRITE_QUEUE_KEY = "__vbaCatalogWriteQueue__";

function persistNow(): void {
  if (hydrating) return;
  // A change made before the database copy has been read at start: memory is newer than that copy.
  flags[CHANGED_KEY] = true;
  writeOverlayFile(liveOverlay());
  // 1.0.37: one write at a time, each taking the catalog as it is when its turn comes. Before,
  // every change started its own write, and two changes saved in quick succession (a step that
  // saves several layouts) could reach the database in the wrong order, the older one last.
  const queue = (flags[WRITE_QUEUE_KEY] as Promise<void> | undefined) ?? Promise.resolve();
  flags[WRITE_QUEUE_KEY] = queue
    .then(async () => {
      const stamped = await stampOverlay(liveOverlay());
      writeOverlayFile(stamped);
      if (isPostgresDataSource()) await writeOverlayPostgres(stamped);
    })
    .catch((err) => console.error("Catalog write failed:", err));
}

/** Resolves once every catalog change made so far is stored (an upgrade step waits for it before it is recorded as done). */
export async function flushDurableCatalog(): Promise<void> {
  await (flags[WRITE_QUEUE_KEY] as Promise<void> | undefined);
}

export function ensureDurableCatalog(): void {
  if (flags[HYDRATED_KEY]) return;
  flags[HYDRATED_KEY] = true;
  const fromFile = readOverlayFile();
  const rebaseFile = !!fromFile && (fromFile.seed_pack ?? "") !== CATALOG_SEED_PACK;
  if (fromFile) applyAll(fromFile, { systemSeedWins: rebaseFile });
  // 1.0.16: `next build` loads this module in several workers at once. Writes
  // here (catalog stamp, sample pack, driver records, site pack) wait for the
  // first real start, or parallel workers duplicate records (e.g. a new sample
  // organization created once per worker).
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const stampIfNeeded = (overlay: CatalogOverlay | null) => {
    if (building) return;
    if ((overlay?.seed_pack ?? "") !== CATALOG_SEED_PACK) persistNow();
  };
  // 1.0.37: kept, so the upgrade steps wait for the stored catalog (a step that works on the saved
  // layouts must see them; on an install with no catalog file they come from the database only).
  // 1.0.45: it gives the stamp the install had before this start (null: no catalog stored yet).
  let catalogRead: Promise<string | null> = Promise.resolve(null);
  // 1.0.53: set when the stored catalog cannot be found (no organization carries the Primary Org
  // flag). The steps do not run then: one that works on the saved layouts would find none, and be
  // recorded as done.
  let catalogNotFound = false;
  if (isPostgresDataSource()) {
    flags[CHANGED_KEY] = false;
    catalogRead = catalogWithNoOwner().then(async (noOwner) => {
      if (noOwner) {
        catalogNotFound = true;
        if (!building) {
          console.error(
            "This install has a stored catalog and no organization that carries the Primary Org flag, so the catalog cannot be read: " +
              "its own record types, fields and saved layouts are not used, and no upgrade step runs. " +
              "It was upgraded without npm run db:migrate (from 1.0.53 that sets the flag on the organization that was the Primary Org). Stop it, run npm run db:migrate, then start it again.",
          );
          // 1.0.45: an install that never finished a step this release no longer has is told at its start too.
          await (await import("@/lib/upgrade/steps")).tellUnfinishedFloorSteps(noOwner.stamp);
        }
        return null;
      }
      const fromDb = await readOverlayPostgres();
      const rebaseDb = !!fromDb && (fromDb.seed_pack ?? "") !== CATALOG_SEED_PACK;
      // 1.0.37: `npm run db:migrate` refuses an install this old; one started without it is told.
      if (olderThanTheFloor(fromDb?.seed_pack)) {
        console.error(
          `This install was last run on a release older than ${OLDEST_UPGRADE_FROM} (catalog stamp ${fromDb?.seed_pack}). ` +
            `This release upgrades from ${OLDEST_UPGRADE_FROM} or newer: what an older release stored may not be carried over. Restore the backup, upgrade to ${OLDEST_UPGRADE_FROM} first, then to this release.`,
        );
      }
      // 1.0.32: not when the catalog was changed while this read was under way (memory is newer;
      // that change has been written to the file and is on its way to the database).
      if (fromDb && !flags[CHANGED_KEY]) applyAll(fromDb, { systemSeedWins: rebaseDb });
      stampIfNeeded(fromDb ?? fromFile);
      return fromDb?.seed_pack ?? null;
    });
  } else {
    stampIfNeeded(fromFile);
  }
  if (building) return;
  const g = globalThis as Record<string, unknown>;
  if (isPostgresDataSource() && !g.__vbaSecretsSealed__) {
    // 1.0.18: secret fields stored in plain text before 1.0.18 are encrypted, once per process
    // (this module can load in more than one bundle).
    g.__vbaSecretsSealed__ = true;
    void Promise.all([import("@/lib/db/records-store"), import("@/lib/secrets/secret-fields")])
      .then(([store, secrets]) => store.encryptPlainSecretsDb(secrets.secretTypes()))
      .then((count) => {
        if (count) console.log(`Encrypted the secret fields of ${count} record(s) stored before 1.0.18.`);
      })
      .catch((err) => console.error("Encrypting stored secrets failed:", err));
  }
  // 1.0.36: the upgrade steps this install has not done yet, in order (upgrade/steps.ts). They
  // finish before anything is sent: statistics have their zone, and a Schedule's integrations
  // are bridges, before the integration engine (1.0.20) starts.
  // 1.0.51: kept, with whether every step is done, so the set-up below that works on what a step
  // moves (the Primary Org's Locations) waits for it.
  const stepsDone: Promise<boolean> = isPostgresDataSource()
    ? catalogRead
        .then(async (storedStamp) => (catalogNotFound ? false : (await import("@/lib/upgrade/steps")).runUpgradeSteps(storedStamp)))
        .catch((err) => {
          console.error("Upgrade steps failed:", err?.message ?? err);
          return false;
        })
    : Promise.resolve(true);
  if (isPostgresDataSource()) {
    void stepsDone
      .then(() => import("@/lib/integrations/engine"))
      .then((mod) => mod.startIntegrationEngine())
      .catch((err) => console.error("Integration engine did not start:", err))
      // 1.0.41: backups run at the times of the Schedule chosen in Settings → Data retention.
      // 1.0.45: an install that has never had a backup schedule chosen gets the shipped one
      // first (set-up of a new install; it was an upgrade step until 1.0.44).
      .then(() => import("@/lib/retention/backup-setup"))
      .then((mod) => mod.ensureShippedBackupSchedule())
      .catch((err) => console.error("The shipped backup schedule was not made; the next start tries again:", err?.message ?? err))
      .then(() => import("@/lib/retention/backup-run"))
      .then((mod) => mod.startBackupSchedule())
      .catch((err) => console.error("The backup schedule did not start:", err));
    // 1.0.40: the request log is written every few seconds, and what has passed its limit is
    // deleted a little after the start and once a day (Settings → Data retention).
    void Promise.all([import("@/lib/logs/request-log"), import("@/lib/retention/sweep")])
      .then(([log, sweep]) => {
        log.startRequestLog();
        sweep.startRetentionSweep();
      })
      .catch((err) => console.error("Data retention did not start:", err));
  }
  void import("@/lib/sample-data/apply").then((mod) => {
    void mod.hydrateSampleData();
  });
  // 1.0.33: kept, so the stock set-up below waits for it. On a brand-new install this makes the
  // Primary Org's first Location, the one the stock set-up ticks Holds stock on.
  // 1.0.51: after the upgrade steps, and not while one is still to do. The Primary Org's
  // Locations are the ones bridged to it, and the step location-organizations-1-0-51 makes those
  // bridges on an install that had Locations before; run ahead of it, this would find none and
  // make a second Location.
  const footerLocation = stepsDone
    .then(async (done) => {
      if (!done) return;
      await (await import("@/lib/public/footer-location")).ensureFooterLocation();
    })
    .catch((err) => console.error("Footer Location set-up failed:", err));
  void import("@/lib/public/ensure-render-drivers").then((mod) => {
    void mod
      .ensureRenderDriverRecords()
      .then(() => import("@/lib/site-pack").then(async (site) => {
        await site.installSitePackIfPending();
        await site.refreshSitePackPages();
        await site.applySitePackAdditions();
      }))
      .catch((err) => console.error("Site pack refresh failed:", err));
  });
  // 1.0.27: shipped print templates are added, and updated while unedited (print/pack.ts).
  void import("@/lib/print/pack")
    .then((mod) => mod.ensurePrintTemplates())
    .catch((err) => console.error("Print templates failed:", err));
  // 1.0.29: the Primary Org's main Location holds stock until Locations say otherwise (stock/setup.ts).
  if (isPostgresDataSource()) {
    // 1.0.33: after the footer Location step. Run side by side, a brand-new install found no
    // Location yet, so its main Location held no stock until the second start.
    void footerLocation
      .then(() => import("@/lib/stock/setup"))
      .then(async (mod) => {
        await mod.ensureStockLocation();
      })
      .catch((err) => console.error("Stock Location set-up failed:", err));
  }
}

function persistHook(): void {
  if (!flags[HYDRATED_KEY]) ensureDurableCatalog();
  persistNow();
}

function hydrateHook(): void {
  ensureDurableCatalog();
}

export function installDurableCatalog(): void {
  const g = globalThis as Record<string, unknown>;
  if (g[FLAG]) {
    ensureDurableCatalog();
    return;
  }
  g[FLAG] = true;
  installCatalogDurableHooks({ hydrate: hydrateHook, persist: persistHook });
  installRecordTypeDurableHooks({ hydrate: hydrateHook, persist: persistHook });
  installLayoutDurableHooks({ hydrate: hydrateHook, persist: persistHook });
  ensureDurableCatalog();
}

installDurableCatalog();
