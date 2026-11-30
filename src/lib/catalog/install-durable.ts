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
  writeOverlayFile,
  writeOverlayPostgres,
  CATALOG_SEED_PACK,
  type CatalogOverlay,
} from "@/lib/catalog/durable";
import { isPostgresDataSource } from "@/lib/db/data-source";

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

function persistNow(): void {
  if (hydrating) return;
  // A change made before the database copy has been read at start: memory is newer than that copy.
  flags[CHANGED_KEY] = true;
  const overlay = liveOverlay();
  writeOverlayFile(overlay);
  if (isPostgresDataSource()) {
    void stampOverlay(overlay).then((stamped) => {
      writeOverlayFile(stamped);
      void writeOverlayPostgres(stamped);
    });
  } else {
    void stampOverlay(overlay).then((stamped) => writeOverlayFile(stamped));
  }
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
  if (isPostgresDataSource()) {
    flags[CHANGED_KEY] = false;
    void readOverlayPostgres().then((fromDb) => {
      const rebaseDb = !!fromDb && (fromDb.seed_pack ?? "") !== CATALOG_SEED_PACK;
      // 1.0.32: not when the catalog was changed while this read was under way (memory is newer;
      // that change has been written to the file and is on its way to the database).
      if (fromDb && !flags[CHANGED_KEY]) applyAll(fromDb, { systemSeedWins: rebaseDb });
      stampIfNeeded(fromDb ?? fromFile);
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
  if (isPostgresDataSource()) {
    // 1.0.21: statistics stored before 1.0.21 take the install zone, before anything is sent.
    // 1.0.20: then the integration engine (push sends, pulls), once per process.
    void import("@/lib/statistics/fill-time-zones")
      .then((mod) => mod.fillStatisticTimeZones())
      .catch((err) => console.error("Filling statistic time zones failed:", err))
      // 1.0.33: statistics that total a shipment line's Shipped move to Shipped (stock unit), once.
      .then(() => import("@/lib/statistics/feed-upgrade"))
      .then((mod) => mod.moveUnitsShippedToStockUnit())
      .catch((err) => console.error("Moving Units Shipped to the stock unit failed:", err))
      // 1.0.35: a Schedule's Integration and Location fields become bridges, once, before the
      // engine starts (an integration on a Schedule runs at the Schedule's times).
      .then(() => import("@/lib/relations/upgrade"))
      .then((mod) => mod.carryScheduleFieldsToBridges())
      .catch((err) => console.error("Carrying Schedule fields over to bridges failed (after an upgrade: npm run db:migrate):", err?.message ?? err))
      .then(() => import("@/lib/integrations/engine"))
      .then((mod) => mod.startIntegrationEngine())
      .catch((err) => console.error("Integration engine did not start:", err));
  }
  void import("@/lib/sample-data/apply").then((mod) => {
    void mod.hydrateSampleData();
  });
  // 1.0.33: kept, so the stock set-up below waits for it. On a brand-new install this makes the
  // Primary Org's first Location, the one the stock set-up ticks Holds stock on.
  const footerLocation = import("@/lib/public/footer-location")
    .then((mod) => mod.ensureFooterLocation())
    .catch((err) => console.error("Footer Location set-up failed:", err));
  void import("@/lib/public/ensure-cycle-strip").then((mod) => {
    void mod.ensureCycleStripRecords();
  });
  void import("@/lib/public/ensure-render-drivers").then((mod) => {
    void mod
      .ensureRenderDriverRecords()
      .then(() => import("@/lib/public/ensure-pairings").then((pair) => pair.ensureUniquePairings()))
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
        // 1.0.30: shipments shipped before this version never take stock out.
        await mod.ensureShipmentsStamped().catch((err) => console.error("Stock: listing shipments shipped before 1.0.30 failed (run npm run db:migrate):", err?.message ?? err));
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
