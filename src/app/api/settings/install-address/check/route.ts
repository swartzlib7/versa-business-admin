import { NextResponse } from "next/server";
import { getSessionFromRequest, isAdmin, isAuthenticated } from "@/lib/auth";
import { installAddress, readInstallAddress } from "@/lib/settings/install-address";
import { checkInstallAddress } from "@/lib/settings/install-address-check";

/**
 * POST /api/settings/install-address/check (admin, 1.0.49): VBA calls the address of this install
 * and says what answered. Body `{ "address": "https://…" }` tries an address before it is saved;
 * with no address the stored one is tried. Answers `{ address, result, detail }`, result
 * `this_install`, `other` or `no_answer`. Nothing is stored.
 */
export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Authentication required." } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Admin session required." } }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown> | null;
  let address = installAddress();
  if (body && body.address !== undefined) {
    const read = readInstallAddress(body.address);
    if ("problem" in read) return NextResponse.json({ error: { code: "INVALID_INSTALL_ADDRESS", message: read.problem } }, { status: 400 });
    address = read.value;
  }
  if (!address) {
    return NextResponse.json({ error: { code: "NO_INSTALL_ADDRESS", message: "No address is set. Type the address people open this install at (Settings → Modes), then check it." } }, { status: 400 });
  }
  return NextResponse.json({ data: { address, ...(await checkInstallAddress(address)) } });
}
