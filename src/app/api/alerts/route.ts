import { NextResponse } from "next/server";
import { getSessionFromRequest, isAdmin, isAuthenticated } from "@/lib/auth";
import { adminAlerts } from "@/lib/alerts/admin-alerts";

/**
 * What is wrong now that an administrator should know (1.0.42): `key`, `text`, and the screen
 * where it is put right (`href`, `link`). The app shows these lines at the top of every page. An
 * empty list when all is well, and for a signed-in user who is not an administrator.
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  return NextResponse.json({ data: isAdmin(session) ? await adminAlerts() : [] });
}
