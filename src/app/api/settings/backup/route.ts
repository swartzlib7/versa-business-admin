import { NextResponse } from "next/server";
import { getSessionFromRequest, isAdmin, isAuthenticated } from "@/lib/auth";
import { isPostgresDataSource } from "@/lib/db/data-source";

/** Backups are an admin's: a run writes the whole database to a folder on the server. */
function refusal(request: Request): NextResponse | null {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Admin role required." } }, { status: 403 });
  }
  if (!isPostgresDataSource()) {
    return NextResponse.json({ error: { code: "NO_DATABASE", message: "Backups need the Postgres data source." } }, { status: 400 });
  }
  return null;
}

async function answer() {
  const { backupState } = await import("@/lib/retention/backup-run");
  const { listBackups } = await import("@/lib/retention/storage");
  return { ...(await backupState()), list: listBackups() };
}

/** When backups run, whether one is running now, how the last one VBA ran ended, and the backups there are. */
export async function GET(request: Request) {
  const no = refusal(request);
  if (no) return no;
  return NextResponse.json({ data: await answer() });
}

/**
 * Back up now. Answers 202 at once: the run goes on by itself, and GET says when it has ended
 * (`running` is null again and `last` is that run). 409 when a backup is already running.
 */
export async function POST(request: Request) {
  const no = refusal(request);
  if (no) return no;
  const { startBackup } = await import("@/lib/retention/backup-run");
  const { started, running } = startBackup("button");
  if (!started) {
    return NextResponse.json(
      { error: { code: "BACKUP_RUNNING", message: `A backup is already running (started ${running.started_at}). Wait for it to end.`, running } },
      { status: 409 },
    );
  }
  return NextResponse.json({ data: await answer() }, { status: 202 });
}
