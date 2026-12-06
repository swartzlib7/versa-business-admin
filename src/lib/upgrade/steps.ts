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
 *   not a step and stays in catalog/install-durable.ts. A step is never what gives a new install
 *   something it needs: the step is deleted one day, and a new install must still get it.
 * - `since` is the release that added the step. An install coming from an older release needs it.
 *   Once no install can be that old (OLDEST_UPGRADE_FROM), the step and the code it calls are
 *   deleted. lifecycle.test.ts fails while a step that old is still listed.
 * - A step that fails is logged, is not recorded, and stops the steps after it; the next start
 *   tries again.
 *
 * 1.0.45: the oldest version is 1.0.43, and every step there was (fifteen, 1.0.21 to 1.0.41) is
 * deleted with its code. 1.0.46 has the first step since: `saved-layouts-1-0-46`; 1.0.47 has
 * `saved-layouts-1-0-47`; 1.0.49 has `line-groups-1-0-49`; 1.0.50 has `saved-layouts-1-0-50`; 1.0.51 has
 * `location-organizations-1-0-51`; 1.0.53 has `organization-lists-1-0-53`.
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
 * The oldest release an install may upgrade from in one jump: 1.0.43 (Primary User, 2026-12-04;
 * it was 1.0.17 from 1.0.37 to 1.0.44). An older install upgrades to it first and is started
 * once. Steps with `since` at or below it are deleted, and so is any other code that only
 * repaired what a release before it stored.
 *
 * The number is in floor.json because `npm run db:migrate` (plain Node) reads it too: it refuses
 * an install older than this before anything is changed (scripts/db-migrate.mjs). `catalog_stamp`
 * is the catalog stamp that release writes; it is how an install's age is told.
 */
export const OLDEST_UPGRADE_FROM: string = floor.version;
/** The catalog stamp the oldest release writes. A stored stamp older than it is an older install. */
const OLDEST_CATALOG_STAMP: string = floor.catalog_stamp;

/** True when a stored catalog stamp ("1.0.16-r1") is from a release older than the oldest allowed. */
export function olderThanTheFloor(storedStamp: string | null | undefined): boolean {
  const stamp = String(storedStamp ?? "").trim();
  if (!stamp) return false; // no catalog stored yet: a new install
  return compareVersions(stamp, OLDEST_CATALOG_STAMP) < 0;
}

/**
 * The deleted steps this install never finished (1.0.45). floor.json names the steps the oldest
 * release ran (`steps`) and the stamp of the release that deleted them (`steps_gone_in_stamp`).
 * An install whose stored stamp is older than that one last ran a release that still had them,
 * so each must be in its `upgrade_steps_done`; one that is not failed there and will never run
 * here. A new install, and one already on a release without them, has nothing to finish.
 * The same rule is in scripts/db-migrate.mjs, which refuses such an install before any migration.
 */
export function unfinishedFloorSteps(storedStamp: string | null | undefined, stepsDone: string[]): string[] {
  const stamp = String(storedStamp ?? "").trim();
  if (!stamp || compareVersions(stamp, floor.steps_gone_in_stamp) >= 0) return [];
  return floor.steps.filter((key) => !stepsDone.includes(key));
}

export const UPGRADE_STEPS: UpgradeStep[] = [
  {
    key: "saved-layouts-1-0-46",
    since: "1.0.46",
    what: "Layouts saved before 1.0.46 get the two fields it added: Project on Production Runs and Cost of shipment on Transactions, each after the field it belongs with. A field already placed is left where it is.",
    run: async () => (await import("@/lib/upgrade/saved-layouts")).addFieldsOf1046ToSavedLayouts(),
  },
  {
    key: "saved-layouts-1-0-47",
    since: "1.0.47",
    what: "Layouts saved for Transactions before 1.0.47 get the six fields it added: Payment reference, Period from and Period to after Paid date; Withhold %, Withheld and Paid out after Amount. A field already placed is left where it is.",
    run: async () => (await import("@/lib/upgrade/saved-layouts")).addFieldsOf1047ToSavedLayouts(),
  },
  {
    key: "line-groups-1-0-49",
    since: "1.0.49",
    what: "Lines stored with no group get the first lines group of their record type. Before 1.0.49 every record read did this; now a save stores the group, and this step sets it once on the lines already stored.",
    run: async () => {
      const changed = await (await import("@/lib/db/records-store")).stampDefaultLineGroups();
      if (changed) return `${changed} stored line(s) got the lines group of their record type.`;
    },
  },
  {
    key: "saved-layouts-1-0-50",
    since: "1.0.50",
    what: "Layouts saved for Statistics before 1.0.50 say \"also equals\" for the second filter's value. Statistics shipped two fields labelled \"equals\"; a label you typed yourself is left as it is.",
    run: async () => (await import("@/lib/upgrade/saved-layouts")).renameFieldsOf1050OnSavedLayouts(),
  },
  {
    key: "location-organizations-1-0-51",
    since: "1.0.51",
    what: "Each Location stored before 1.0.51 is joined to its organization: the one its Organization field named, or else the one its record belongs to, with Primary address where the Location had that tick. From 1.0.51 a Location is joined to every organization that uses it, in its Related box, and the two fields are retired.",
    run: async () => {
      const made = await (await import("@/lib/upgrade/location-organizations")).bridgeStoredLocations();
      if (made) return `${made} Location(s) joined to their organization.`;
    },
  },
  {
    key: "organization-lists-1-0-53",
    since: "1.0.53",
    what: "Each organization stored before 1.0.53 is ticked for the Collaboration list its Organization type named (Branch, Customer, Partner or Vendor). From 1.0.53 an organization is in any of the four lists by its ticks, and Organization type is retired.",
    run: async () => {
      const ticked = await (await import("@/lib/upgrade/organization-lists")).tickStoredOrganizations();
      if (ticked) return `${ticked} organization(s) ticked for their list.`;
    },
  },
];

/**
 * What stays in `upgrade_steps_done` (1.0.45): the list holds the steps this release has, so the
 * key of a deleted step goes. The keys floor.json names stay until the install's stored stamp
 * shows it has been started on a release without those steps: until then `npm run db:migrate`
 * still reads them (a first start that could not store its stamp must not look unfinished).
 */
export function stepsDoneToKeep(storedStamp: string | null | undefined, stepsDone: string[], steps: UpgradeStep[] = UPGRADE_STEPS): string[] {
  const stamp = String(storedStamp ?? "").trim();
  const stillRead = !!stamp && compareVersions(stamp, floor.steps_gone_in_stamp) < 0;
  return stepsDone.filter((key) => steps.some((step) => step.key === key) || (stillRead && floor.steps.includes(key)));
}

/** Steps that must be deleted now that no install is older than OLDEST_UPGRADE_FROM. */
export function stepsPastTheFloor(oldest: string = OLDEST_UPGRADE_FROM, steps: UpgradeStep[] = UPGRADE_STEPS): UpgradeStep[] {
  return steps.filter((step) => compareVersions(step.since, oldest) <= 0);
}

const RUN_KEY = "__vbaUpgradeStepsRun__";

/**
 * Run every step this install has not done yet, in order. Once per process; Postgres installs only.
 * `storedStamp` is the catalog stamp the install had when this start read it (null: a new install).
 *
 * Answers whether every step is done (1.0.51). Set-up of a new install that would make what a
 * step is about to move waits for this and does not run while a step is still to do: the footer
 * Location is not made for a Primary Org whose Locations have not been joined to it yet.
 */
export function runUpgradeSteps(storedStamp: string | null = null): Promise<boolean> {
  const g = globalThis as Record<string, unknown>;
  if (!g[RUN_KEY]) g[RUN_KEY] = runSteps(storedStamp);
  return g[RUN_KEY] as Promise<boolean>;
}

/**
 * 1.0.45: `npm run db:migrate` refuses an install that never finished a step this release no
 * longer has; one started without it is told here. `storedStamp`: the catalog stamp the install
 * had before this start.
 */
export async function tellUnfinishedFloorSteps(storedStamp: string | null): Promise<void> {
  const settings = await import("@/lib/fixtures/site-settings");
  if (!settings.siteSettingsHydrated()) return;
  const unfinished = unfinishedFloorSteps(storedStamp, settings.getSiteSettingsFixture().upgrade_steps_done ?? []);
  if (!unfinished.length) return;
  console.error(
    `This install did not finish ${unfinished.length} upgrade step(s) of ${OLDEST_UPGRADE_FROM} (${unfinished.join(", ")}), and this release no longer has them: what they repair stays as it was stored. ` +
      `Restore the backup, start ${OLDEST_UPGRADE_FROM} and look in its .data/logs/server.log for "Upgrade step", then upgrade to this release.`,
  );
}

async function runSteps(storedStamp: string | null): Promise<boolean> {
  const { isPostgresDataSource } = await import("@/lib/db/data-source");
  if (!isPostgresDataSource()) return true; // nothing is stored that a step could move
  const settings = await import("@/lib/fixtures/site-settings");
  // The server loads the settings before anything else; a script that has not is not the place.
  if (!settings.siteSettingsHydrated()) return false;
  const stored = settings.getSiteSettingsFixture().upgrade_steps_done ?? [];
  await tellUnfinishedFloorSteps(storedStamp);
  const kept = stepsDoneToKeep(storedStamp, stored);
  if (kept.length !== stored.length) {
    settings.upsertSiteSettingsFixture({ upgrade_steps_done: kept });
    await settings.flushSiteSettings();
  }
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
      return false;
    }
  }
  return true;
}
