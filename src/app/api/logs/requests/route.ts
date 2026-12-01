import { NextResponse } from "next/server";
import { getSessionFromRequest, isAdmin, isAuthenticated } from "@/lib/auth";
import { isPostgresDataSource } from "@/lib/db/data-source";

const PAGE = 100;

/**
 * The request log, newest first, 100 a page. `before`: the `id` of the last row already shown.
 * Each row names who called: a signed-in user, or the Credential whose access token was presented.
 */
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
  const before = raw ? Number(raw) : undefined;
  if (before !== undefined && !(Number.isInteger(before) && before > 0)) {
    return NextResponse.json({ error: { code: "INVALID_BEFORE", message: "before must be a row id." } }, { status: 400 });
  }
  const { flushRequestLog, listRequestLog } = await import("@/lib/logs/request-log");
  // What was noted in the last seconds is written first, so the list is current.
  await flushRequestLog();
  const rows = await listRequestLog(PAGE, before);
  const { adapter } = await import("@/lib/data/adapter");
  const users = new Map((await adapter.listUsers()).map((u) => [u.id, u.name || u.email]));
  const credentialIds = [...new Set(rows.filter((r) => r.caller_kind === "token").map((r) => r.caller_id))];
  const credentials = new Map<string, string>();
  for (const id of credentialIds) {
    const record = adapter.getRecord ? await adapter.getRecord(id).catch(() => null) : null;
    if (record) credentials.set(id, record.name);
  }
  return NextResponse.json({
    data: rows.map((r) => ({
      ...r,
      caller_name: r.caller_kind === "user" ? users.get(r.caller_id) ?? "" : r.caller_kind === "token" ? credentials.get(r.caller_id) ?? "" : "",
    })),
    next_before: rows.length === PAGE ? rows[rows.length - 1].id : null,
  });
}
