/**
 * Where the proxy leaves a note of each API call (1.0.40). The proxy (src/proxy.ts) sees every
 * request before its route runs; it must stay light, so it only adds a line here, in memory.
 * The server writes the lines to the request log every few seconds (request-log.ts).
 * No database, no disk: this file is loaded by the proxy.
 */

export type RequestNote = {
  at: number;
  method: string;
  path: string;
  /** user: a signed-in session. token: an access token was presented (its Credential's id). none: neither. */
  caller_kind: "user" | "token" | "none";
  caller_id: string;
  address: string;
};

const KEY = "__vbaRequestNotes__";
/** A server that cannot write (database away) drops the oldest notes rather than grow. */
const HOLD_AT_MOST = 5000;
const PATH_MAX = 300;

function notes(): RequestNote[] {
  const g = globalThis as Record<string, unknown>;
  return (g[KEY] ??= []) as RequestNote[];
}

/** Calls that are logged: every /api address except the health check (a monitor asks it all day). */
export function isLoggedPath(pathname: string): boolean {
  return (pathname === "/api" || pathname.startsWith("/api/")) && pathname !== "/api/health";
}

export function noteRequest(note: RequestNote): void {
  const held = notes();
  held.push({ ...note, path: note.path.slice(0, PATH_MAX) });
  if (held.length > HOLD_AT_MOST) held.splice(0, held.length - HOLD_AT_MOST);
}

/** Take what is waiting (the server's flush). */
export function takeRequestNotes(): RequestNote[] {
  const held = notes();
  return held.splice(0, held.length);
}
