/**
 * Where each API call is noted, with how it was answered (1.0.49, OI-50).
 *
 * From 1.0.40 the proxy noted a call as it arrived, before its route ran, so the request log could
 * not say how the call was answered. The answer's status is known in one place only: Node's HTTP
 * server, which every request and its answer pass. `watchAnswers` (called once at start, from
 * src/instrumentation.ts) listens there: when the answer to an /api call has gone, it notes the
 * call with the status. A call that is refused before its route (no session, a route that does
 * not exist) is noted the same way.
 *
 * A call whose caller went away before any answer was sent is noted with status 0.
 *
 * This file loads no database and no disk: it only adds a line in memory (request-buffer.ts).
 */
import http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { AUTH_CONFIG } from "@/lib/auth";
import { verifySessionToken } from "@/lib/session-token";
import { bearerToken, tokenCredentialId } from "@/lib/integrations/token-format";
import { isLoggedPath, noteRequest, type RequestNote } from "@/lib/logs/request-buffer";

const KEY = "__vbaAnswerWatch__";

type Headers = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] ?? "" : value ?? "");

/** Who called: a signed-in session, else the Credential an access token claims, else nobody. */
export function callerOf(headers: Headers, peer = ""): Pick<RequestNote, "caller_kind" | "caller_id" | "address"> {
  const cookie = one(headers.cookie)
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(AUTH_CONFIG.cookieName + "="));
  // Only a signed, unexpired session counts, as in the proxy.
  const session = cookie ? verifySessionToken<{ userId?: string }>(cookie.split("=")[1]) : null;
  const credentialId = session ? null : tokenCredentialId(bearerToken(one(headers.authorization)));
  return {
    caller_kind: session ? "user" : credentialId ? "token" : "none",
    caller_id: session ? String(session.userId ?? "") : credentialId ?? "",
    // What a reverse proxy in front says the caller is; with none in front, the caller itself.
    address: one(headers["x-forwarded-for"]).split(",")[0].trim() || one(headers["x-real-ip"]).trim() || peer,
  };
}

/** Note this call when its answer has gone. `at` is when the call arrived. */
export function watchAnswer(req: Pick<IncomingMessage, "url" | "method" | "headers"> & { socket?: { remoteAddress?: string } }, res: Pick<ServerResponse, "once" | "headersSent" | "statusCode">, at = Date.now()): void {
  let path: string;
  try {
    path = new URL(req.url ?? "", "http://install").pathname;
  } catch {
    return;
  }
  if (!isLoggedPath(path)) return;
  const method = req.method ?? "";
  const caller = callerOf(req.headers, req.socket?.remoteAddress ?? "");
  res.once("close", () => noteRequest({ at, method, path, ...caller, status: res.headersSent ? res.statusCode : 0 }));
}

/** Start noting API calls. Once per process. */
export function watchAnswers(): void {
  const g = globalThis as Record<string, unknown>;
  if (g[KEY]) return;
  g[KEY] = true;
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (this: http.Server, event: string | symbol, ...args: unknown[]): boolean {
    if (event === "request") {
      try {
        watchAnswer(args[0] as IncomingMessage, args[1] as ServerResponse);
      } catch {
        // A call that cannot be noted is still answered.
      }
    }
    return Reflect.apply(emit, this, [event, ...args]) as boolean;
  } as typeof emit;
}
