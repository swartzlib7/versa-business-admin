import { NextResponse } from "next/server";
import { getSessionFromRequest, isAdmin, isAuthenticated } from "@/lib/auth";
import { flushSiteSettings, getSiteSettingsFixture, upsertSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { RETENTION_LIMITS, dataRetentionProblem, normalizeDataRetention } from "@/lib/settings/data-retention";

/** Data retention is an admin's: the answers name folders on the server. */
function refusal(request: Request): NextResponse | null {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Admin role required." } }, { status: 403 });
  }
  if (!isPostgresDataSource()) {
    return NextResponse.json({ error: { code: "NO_DATABASE", message: "Data retention needs the Postgres data source." } }, { status: 400 });
  }
  return null;
}

async function answer() {
  const { storageReport } = await import("@/lib/retention/storage");
  return {
    data_retention: normalizeDataRetention(getSiteSettingsFixture().data_retention),
    limits: RETENTION_LIMITS,
    storage: await storageReport(),
  };
}

/** The limits, what each may be set to, and what the install holds now (sizes and paths). */
export async function GET(request: Request) {
  const no = refusal(request);
  if (no) return no;
  return NextResponse.json({ data: await answer() });
}

/** Change limits: `{ "data_retention": { "mail_log_days": 30 } }`. Only the keys given change. */
export async function PUT(request: Request) {
  const no = refusal(request);
  if (no) return no;
  const body = (await request.json().catch(() => null)) as { data_retention?: unknown } | null;
  const problem = dataRetentionProblem(body?.data_retention);
  if (problem) return NextResponse.json({ error: { code: "INVALID_DATA_RETENTION", message: problem } }, { status: 400 });
  upsertSiteSettingsFixture({ data_retention: body!.data_retention as never });
  await flushSiteSettings();
  return NextResponse.json({ data: await answer() });
}

/** Clean up now: delete what has passed its limit, without waiting for the daily run. */
export async function POST(request: Request) {
  const no = refusal(request);
  if (no) return no;
  const { runRetentionSweep, sweepSummary } = await import("@/lib/retention/sweep");
  const result = await runRetentionSweep();
  const summary = sweepSummary(result);
  if (summary) console.log(`Data retention (Clean up now): deleted ${summary}.`);
  return NextResponse.json({ data: { deleted: result, summary: summary ? `Deleted ${summary}.` : "Nothing had passed its limit.", ...(await answer()) } });
}
