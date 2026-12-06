import { NextResponse } from "next/server";
import { getSessionFromRequest, isAuthenticated } from "@/lib/auth";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { getRecordType } from "@/lib/fixtures/record-types";

/**
 * GET /api/records/used-by?type=<record type> (1.0.49, OI-56): the "Used by" number of every
 * record of a type, for a column of its list: `{ data: { "<record id>": 2, … } }`. The number is
 * the one an open record shows in its Related box: the settings that name the record, the bridges
 * whose other end uses it, and the records that point at it through a lookup field.
 * `data: null` and `meta.counted: false` for a type nothing can use.
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  const type = (new URL(request.url).searchParams.get("type") ?? "").trim();
  if (!type) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "type is required: the record type whose records to count for." } }, { status: 400 });
  if (!getRecordType(type)) return NextResponse.json({ error: { code: "NOT_FOUND", message: `There is no record type "${type}".` } }, { status: 404 });
  if (!isPostgresDataSource()) return NextResponse.json({ data: null, meta: { counted: false } });
  // What can use a record says so when its module loads (as the Related box's route does).
  await import("@/lib/integrations/schedule-links");
  await import("@/lib/retention/backup-uses");
  const { usedByCounts } = await import("@/lib/relations/store");
  const counts = await usedByCounts(type);
  return NextResponse.json({ data: counts ? Object.fromEntries(counts) : null, meta: { counted: !!counts } });
}
