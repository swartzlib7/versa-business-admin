/**
 * Server-only boot. Next.js awaits this once before serving requests, so site settings
 * are in memory (from Postgres) before any page or route reads them.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // 1.0.40: what the server prints is also kept in .data/logs/server.log, to the Server log
    // limit (Settings → Data retention). Started first, so the start-up lines are in it.
    if (process.env.NEXT_PHASE !== "phase-production-build") {
      const { startServerLog } = await import("./lib/retention/server-log");
      const { getSiteSettingsFixture, siteSettingsHydrated } = await import("./lib/fixtures/site-settings");
      const { INITIAL_DATA_RETENTION, normalizeDataRetention } = await import("./lib/settings/data-retention");
      startServerLog(() =>
        siteSettingsHydrated() ? normalizeDataRetention(getSiteSettingsFixture().data_retention).server_log_mb : INITIAL_DATA_RETENTION.server_log_mb,
      );
    }
    // 1.0.49: every API call is noted with how it was answered (the request log).
    if (process.env.NEXT_PHASE !== "phase-production-build") {
      (await import("./lib/logs/answer-watch")).watchAnswers();
    }
    const { hydrateSiteSettings } = await import("./lib/fixtures/site-settings");
    const { fresh } = await hydrateSiteSettings();
    if (fresh) {
      const { markSitePackPending } = await import("./lib/site-pack");
      markSitePackPending();
    }
    // 1.0.21: the install time zone is written once, from the host, then never floats.
    const { ensureInstallTimeZone } = await import("./lib/settings/install-time-zone");
    const written = ensureInstallTimeZone();
    if (written) {
      const { flushSiteSettings } = await import("./lib/fixtures/site-settings");
      await flushSiteSettings();
      console.log(`Install time zone set to ${written} (the host's zone). Settings → Modes changes it.`);
    }
    await import("./lib/catalog/install-durable");
  }
}
