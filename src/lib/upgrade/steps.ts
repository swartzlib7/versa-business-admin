/**
 * Upgrade steps: work a release does once on an install (1.0.36, state_upgradability.md §11).
 *
 * A step repairs or moves what an older version stored. It runs on the first start of the release
 * that brings it and is then named in the site settings (`upgrade_steps_done`), so it never runs
 * again and a later start does not scan the records for nothing. A brand-new install runs every
 * step once too (each finds nothing to do) and records it.
 *
 * Rules:
 * - A step goes in this list, in the order it must run. Nothing else at start-up may repair old
 *   data: work that every start needs (shipped content kept current, set-up of a new install) is
 *   not a step and stays in catalog/install-durable.ts.
 * - `since` is the release that added the step. An install coming from an older release needs it.
 *   Once no install can be that old (OLDEST_UPGRADE_FROM, 1.0.17 since 1.0.37), the step and the
 *   code it calls are deleted. lifecycle.test.ts fails while a step older than that is still listed.
 * - A step that fails is logged, is not recorded, and stops the steps after it; the next start
 *   tries again.
 */
import { compareVersions } from "@/lib/upgrade/versions";
import floor from "@/lib/upgrade/floor.json";

export type UpgradeStep = {
  /** Stored in the site settings once done. Never renamed. */
  key: string;
  /** The release that added it. */
  since: string;
  /** What it does, for the list an admin reads. */
  what: string;
  /** Returns a line for the log when it changed something. */
  run: () => Promise<string | void>;
};

/**
 * The oldest release an install may upgrade from in one jump: 1.0.17 (Primary User, 2026-11-30).
 * An older install upgrades to it first. Steps with `since` at or below it are deleted, and so is
 * any other code that only repaired what a release before it stored.
 *
 * The number is in floor.json because `npm run db:migrate` (plain Node) reads it too: it refuses
 * an install older than this before anything is changed (scripts/db-migrate.mjs). `catalog_stamp`
 * is the catalog stamp that release writes; it is how an install's age is told.
 */
export const OLDEST_UPGRADE_FROM: string | null = floor.version;
/** The catalog stamp the oldest release writes. A stored stamp older than it is an older install. */
export const OLDEST_CATALOG_STAMP: string = floor.catalog_stamp;

/** True when a stored catalog stamp ("1.0.16-r1") is from a release older than the oldest allowed. */
export function olderThanTheFloor(storedStamp: string | null | undefined): boolean {
  const stamp = String(storedStamp ?? "").trim();
  if (!stamp) return false; // no catalog stored yet: a new install
  return compareVersions(stamp, OLDEST_CATALOG_STAMP) < 0;
}

export const UPGRADE_STEPS: UpgradeStep[] = [
  {
    key: "statistic-time-zones",
    since: "1.0.21",
    what: "Statistics stored without a time zone take the install's.",
    run: async () => {
      const n = await (await import("@/lib/statistics/fill-time-zones")).fillStatisticTimeZones();
      return n ? `${n} statistic(s) without a time zone now use the install zone.` : undefined;
    },
  },
  {
    key: "shipments-before-stock",
    since: "1.0.30",
    what: "Shipments shipped before stock was kept are listed so they take nothing out of stock.",
    run: async () => {
      const n = await (await import("@/lib/stock/setup")).ensureShipmentsStamped();
      return n ? `${n} shipment(s) shipped before 1.0.30 will take nothing out of stock.` : undefined;
    },
  },
  {
    key: "units-shipped-stock-unit",
    since: "1.0.33",
    what: "Statistics that total a shipment line's Shipped move to Shipped (stock unit).",
    run: async () => {
      const n = await (await import("@/lib/statistics/feed-upgrade")).moveUnitsShippedToStockUnit();
      return n ? `${n} statistic(s) fed from shipment lines now total Shipped (stock unit).` : undefined;
    },
  },
  {
    key: "schedule-fields-to-bridges",
    since: "1.0.35",
    what: "A Schedule's Integration and Location values are carried over to bridges.",
    run: async () => {
      const n = await (await import("@/lib/relations/upgrade")).carryScheduleFieldsToBridges();
      return n ? `${n} Schedule Integration and Location value(s) carried over to bridges.` : undefined;
    },
  },
  {
    key: "remove-retired-1.0.36",
    since: "1.0.36",
    what: "What 1.0.36 removed is taken out of the records: the stored values are saved to a file first.",
    run: async () => (await import("@/lib/upgrade/remove-retired")).removeRetired("1.0.36"),
  },
  {
    key: "old-names",
    since: "1.0.37",
    what: "Record type, home page row and driver names from before 1.0.3 are rewritten where they are stored.",
    run: async () => (await import("@/lib/upgrade/old-names")).carryOldNames(),
  },
  {
    key: "saved-layout-additions",
    since: "1.0.37",
    what: "Layouts saved before releases 1.0.12 to 1.0.23 get the fields those releases added.",
    run: async () => (await import("@/lib/upgrade/saved-layouts")).addToSavedLayouts(),
  },
  {
    key: "old-catalog-row",
    since: "1.0.37",
    what: "The stored catalog row from before 1.0.0 is deleted (the Primary Org has its own).",
    run: async () => (await import("@/lib/catalog/overlay-scope")).deleteOldCatalogRow(),
  },
  {
    key: "remove-retired-1.0.38",
    since: "1.0.38",
    what: "What 1.0.38 removed is taken out of the records (five Element fields nothing read): the stored values are saved to a file first.",
    run: async () => (await import("@/lib/upgrade/remove-retired")).removeRetired("1.0.38"),
  },
  {
    key: "cell-shape",
    since: "1.0.38",
    what: "Canvas Rows and Cells stop storing a copy of their Element (record type, record, driver).",
    run: async () => (await import("@/lib/upgrade/page-builder-layers")).dropCopiedKeys(),
  },
  {
    key: "element-record-types",
    since: "1.0.38",
    what: "Elements stored without a record type get their driver's.",
    run: async () => (await import("@/lib/upgrade/page-builder-layers")).stampElementTypes(),
  },
  {
    key: "remove-retired-1.0.39",
    since: "1.0.39",
    what: "What 1.0.39 removed is taken out of the records and users (fifteen fields nothing reads any more): the stored values are saved to a file first.",
    run: async () => (await import("@/lib/upgrade/remove-retired")).removeRetired("1.0.39"),
  },
  {
    key: "exchange-one-row-per-operation",
    since: "1.0.40",
    what: "Exchange keeps one row per item and operation: an item's first row becomes its Create, its newest its Update, and the rows between are deleted for good.",
    run: async () => (await import("@/lib/integrations/exchange-upgrade")).oneRowPerOperation(),
  },
  {
    key: "remove-retired-1.0.40",
    since: "1.0.40",
    what: "What 1.0.40 removed is taken out of the records (the Exchange action \"Create or update\"): the stored values are saved to a file first.",
    run: async () => (await import("@/lib/upgrade/remove-retired")).removeRetired("1.0.40"),
  },
  {
    key: "backup-schedule",
    since: "1.0.41",
    what: "Backups run by themselves: the schedule \"Daily backup\" (every day at 02:00) is made and chosen in Settings → Data retention. Changed or set to none there, it is never set again.",
    run: async () => (await import("@/lib/retention/backup-setup")).chooseShippedBackupSchedule(),
  },
];

/** Steps that could be deleted now that no install is older than OLDEST_UPGRADE_FROM. */
export function stepsPastTheFloor(floor: string | null = OLDEST_UPGRADE_FROM): UpgradeStep[] {
  if (!floor) return [];
  return UPGRADE_STEPS.filter((step) => compareVersions(step.since, floor) <= 0);
}

const RUN_KEY = "__vbaUpgradeStepsRun__";

/** Run every step this install has not done yet, in order. Once per process; Postgres installs only. */
export async function runUpgradeSteps(): Promise<void> {
  const g = globalThis as Record<string, unknown>;
  if (g[RUN_KEY]) return;
  g[RUN_KEY] = true;
  const { isPostgresDataSource } = await import("@/lib/db/data-source");
  if (!isPostgresDataSource()) return;
  const settings = await import("@/lib/fixtures/site-settings");
  // The server loads the settings before anything else; a script that has not is not the place.
  if (!settings.siteSettingsHydrated()) return;
  for (const step of UPGRADE_STEPS) {
    const done = settings.getSiteSettingsFixture().upgrade_steps_done ?? [];
    if (done.includes(step.key)) continue;
    try {
      const line = await step.run();
      settings.upsertSiteSettingsFixture({ upgrade_steps_done: [...done, step.key] });
      await settings.flushSiteSettings();
      if (line) console.log(`Upgrade step ${step.key}: ${line}`);
    } catch (err) {
      console.error(
        `Upgrade step ${step.key} failed and will be tried again at the next start (after an upgrade: npm run db:migrate). The steps after it wait for it:`,
        (err as Error)?.message ?? err,
      );
      return;
    }
  }
}
