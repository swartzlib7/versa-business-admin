/**
 * The retention sweep (1.0.40, state_data_retention.md §6): the one place that deletes what has
 * passed its limit. It runs a little after the server starts and once a day after that, and when
 * an admin presses "Clean up now" (Settings → Data retention). Each limit is read from the
 * settings at the moment of the run.
 *
 * Not here, because they are trimmed where they are written: the server log (server-log.ts,
 * at every write) and backups (scripts/backup.mjs, after a run that succeeded).
 */
import { flushSiteSettings, getSiteSettingsFixture, siteSettingsHydrated, upsertSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { normalizeDataRetention } from "@/lib/settings/data-retention";

export type SweepResult = { unused_files: number; unused_bytes: number; signin_links: number; mail_log: number; request_log: number; problems: string[] };

const KEY = "__vbaRetentionSweep__";
const FIRST_AFTER_MS = 2 * 60 * 1000;
const EVERY_MS = 24 * 60 * 60 * 1000;

/**
 * When this install began to check which uploaded files no record uses: written once, the first
 * time it is asked (the first start of 1.0.40 or later), then never moved.
 */
export async function retentionSince(): Promise<number> {
  const stored = Date.parse(getSiteSettingsFixture().retention_since ?? "");
  if (!Number.isNaN(stored)) return stored;
  const now = new Date();
  // A script that has not loaded the settings must not write a moment over the stored one.
  if (siteSettingsHydrated()) {
    upsertSiteSettingsFixture({ retention_since: now.toISOString() });
    await flushSiteSettings();
  }
  return now.getTime();
}

export async function runRetentionSweep(): Promise<SweepResult> {
  const limits = normalizeDataRetention(getSiteSettingsFixture().data_retention);
  const out: SweepResult = { unused_files: 0, unused_bytes: 0, signin_links: 0, mail_log: 0, request_log: 0, problems: [] };
  // One part failing does not stop the others.
  const part = async (name: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (err) {
      out.problems.push(`${name}: ${(err as Error)?.message ?? err}`);
    }
  };
  await part("Files no record uses", async () => {
    const gone = await (await import("@/lib/retention/unused-files")).removeUnusedUploads(limits.unused_files_days, await retentionSince());
    out.unused_files = gone.files;
    out.unused_bytes = gone.bytes;
  });
  await part("Used sign-in links", async () => {
    out.signin_links = await (await import("@/lib/auth/account-tokens")).trimAccountTokens(limits.signin_links_days);
  });
  await part("Mail log", async () => {
    out.mail_log = await (await import("@/lib/logs/mail-log")).trimMailLog(limits.mail_log_days);
  });
  await part("Request log", async () => {
    const log = await import("@/lib/logs/request-log");
    await log.flushRequestLog();
    out.request_log = await log.trimRequestLog(limits.request_log_days);
  });
  return out;
}

/** "3 files no record uses (1.2 MB), 12 request log rows", or "" when nothing went. */
export function sweepSummary(result: SweepResult): string {
  const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");
  return [
    result.unused_files ? `${count(result.unused_files, "file no record uses", "files no record uses")} (${(result.unused_bytes / (1024 * 1024)).toFixed(1)} MB)` : "",
    count(result.signin_links, "used sign-in link", "used sign-in links"),
    count(result.mail_log, "mail log row", "mail log rows"),
    count(result.request_log, "request log row", "request log rows"),
  ].filter(Boolean).join(", ");
}

async function sweepAndSay(): Promise<void> {
  const result = await runRetentionSweep();
  const summary = sweepSummary(result);
  if (summary) console.log(`Data retention: deleted ${summary}.`);
  for (const problem of result.problems) console.warn(`Data retention: ${problem} (after an upgrade: npm run db:migrate)`);
}

export function startRetentionSweep(): void {
  const g = globalThis as Record<string, unknown>;
  if (g[KEY]) return;
  g[KEY] = true;
  void retentionSince().catch((err) => console.warn("Data retention: the moment checking began could not be stored:", (err as Error)?.message ?? err));
  const first = setTimeout(() => void sweepAndSay(), FIRST_AFTER_MS);
  first.unref?.();
  const daily = setInterval(() => void sweepAndSay(), EVERY_MS);
  daily.unref?.();
}
