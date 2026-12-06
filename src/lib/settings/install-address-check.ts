/**
 * Trying the address of this install (1.0.49, OI-58). The address is typed (Settings → Modes), and
 * a wrong one gave mail links that opened nothing, with nothing to say so. VBA now calls the
 * address and says what answered:
 *
 * - `this_install`: this server answered. The call carries a code made for it, and only this
 *   running server knows the code.
 * - `other`: something answered, but not this server: another install, another site, a sign-in
 *   page of a proxy.
 * - `no_answer`: nothing answered the server. That is not always a fault: many servers cannot
 *   reach their own public address from inside their network. The address may still be right for
 *   people outside, so it is never refused.
 *
 * The code lives in memory for one minute and is used once. /api/health answers `probe: "ok"`
 * only for a code that is waiting.
 */
import { randomBytes } from "node:crypto";

export type AddressCheck = { result: "this_install" | "other" | "no_answer"; detail: string };

const KEPT_MS = 60_000;
const WAIT_MS = 6_000;
// On globalThis: the route that asks and the health route may load in different bundles.
const waiting = ((globalThis as Record<string, unknown>).__vbaAddressProbes__ ??= new Map<string, number>()) as Map<string, number>;

function newProbe(now = Date.now()): string {
  for (const [code, until] of waiting) if (until < now) waiting.delete(code);
  const code = randomBytes(18).toString("hex");
  waiting.set(code, now + KEPT_MS);
  return code;
}

/** Is this a code this server made and still waits for? Used once. */
export function takeProbe(code: string | null, now = Date.now()): boolean {
  if (!code) return false;
  const until = waiting.get(code);
  if (until === undefined) return false;
  waiting.delete(code);
  return until >= now;
}

/** What an answer means. `body`: the answer read as JSON, or null. */
export function readProbeAnswer(status: number, body: unknown): AddressCheck {
  const json = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (json?.probe === "ok") return { result: "this_install", detail: "This install answered at that address." };
  if (json && typeof json.version === "string" && typeof json.status === "string") {
    return { result: "other", detail: `A Versa - Business Admin install answered at that address (version ${json.version}), but it is not this one.` };
  }
  return { result: "other", detail: `Something answered at that address, but not this install (the answer was HTTP ${status}).` };
}

/** Call the address and say what answered. `fetcher` is given by the unit test. */
export async function checkInstallAddress(address: string, fetcher: typeof fetch = fetch): Promise<AddressCheck> {
  const code = newProbe();
  try {
    const res = await fetcher(`${address}/api/health?probe=${code}`, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(WAIT_MS) });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // Not JSON: not this install.
    }
    return readProbeAnswer(res.status, body);
  } catch (err) {
    const cause = (err as { cause?: { code?: string; message?: string } })?.cause;
    const why = (err as Error)?.name === "TimeoutError" ? "no answer within 6 seconds" : cause?.code || cause?.message || (err as Error)?.message || "no answer";
    return {
      result: "no_answer",
      detail: `The server got no answer from that address (${why}). Many servers cannot reach their own public address from inside their network, so the address may still be right: open it in a browser to be sure.`,
    };
  } finally {
    waiting.delete(code);
  }
}
