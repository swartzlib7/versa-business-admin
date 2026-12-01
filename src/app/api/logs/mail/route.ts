import { NextResponse } from "next/server";
import { getSessionFromRequest, isAdmin, isAuthenticated } from "@/lib/auth";
import { isPostgresDataSource } from "@/lib/db/data-source";

const PAGE = 100;

/** The mail log, newest first, 100 a page. `before`: the `created_at` of the last row already shown. */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Admin role required." } }, { status: 403 });
  }
  if (!isPostgresDataSource()) return NextResponse.json({ data: [], next_before: null });
  const raw = new URL(request.url).searchParams.get("before");
  const before = raw ? new Date(raw) : undefined;
  if (before && Number.isNaN(before.getTime())) {
    return NextResponse.json({ error: { code: "INVALID_BEFORE", message: "before must be a time, as a row's created_at." } }, { status: 400 });
  }
  const { listMailLog } = await import("@/lib/logs/mail-log");
  const rows = await listMailLog(PAGE, before);
  return NextResponse.json({ data: rows, next_before: rows.length === PAGE ? rows[rows.length - 1].created_at : null });
}
