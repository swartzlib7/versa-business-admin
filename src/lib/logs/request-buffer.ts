/**
 * Where a note of each API call waits (1.0.40). The watch on the server's answers
 * (answer-watch.ts; until 1.0.49 the proxy) adds a line here when a call has been answered; it
 * must stay light, so the line is kept in memory. The server writes the lines to the request log
 * every few seconds (request-log.ts). No database, no disk.
 */

export type RequestNote = {
  at: number;
  method: string;
  path: string;
  /** user: a signed-in session. token: an access token was presented (its Credential's id). none: neither. */
  caller_kind: "user" | "token" | "none";
  caller_id: string;
  address: string;
  /** The HTTP status of the answer (1.0.49). 0: the caller went away before an answer was sent. */
  status: number;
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
