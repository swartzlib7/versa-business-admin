/**
 * The server's text log as a file VBA owns (1.0.40, state_data_retention.md §3).
 *
 * Before 1.0.40 VBA only printed (start-up lines, upgrade steps, warnings), and where that went,
 * and whether it was ever trimmed, was whatever started the server. Now everything the process
 * prints is also written to `.data/logs/server.log`, each line with its time, and the file is
 * kept to the Server log limit (Settings → Data retention): when the current file reaches half
 * the limit it becomes `server.log.1` (replacing the one before) and a new file starts, so the
 * two together never pass the limit. What is printed still goes where it went before.
 */
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { serverLogDir } from "@/lib/retention/paths";

export const SERVER_LOG_FILE = "server.log";
export const SERVER_LOG_BEFORE = "server.log.1";

type State = { bytes: number; lineStart: boolean; limitMb: () => number };
const KEY = "__vbaServerLog__";

/** Each line gets the time it was printed. `lineStart`: whether the text begins a new line. */
export function stampLines(text: string, lineStart: boolean, now: Date): { text: string; lineStart: boolean } {
  const stamp = `${now.toISOString()} `;
  let out = "";
  let atStart = lineStart;
  for (const part of text.split(/(?<=\n)/)) {
    if (part === "") continue;
    out += atStart ? stamp + part : part;
    atStart = part.endsWith("\n");
  }
  return { text: out, lineStart: atStart };
}

/** The current file becomes the one before once it holds half the limit. */
export function mustRotate(currentBytes: number, incomingBytes: number, limitMb: number): boolean {
  return currentBytes > 0 && currentBytes + incomingBytes > (limitMb * 1024 * 1024) / 2;
}

function write(state: State, chunk: unknown): void {
  const raw = typeof chunk === "string" ? chunk : chunk instanceof Uint8Array ? Buffer.from(chunk).toString("utf8") : "";
  if (!raw) return;
  const stamped = stampLines(raw, state.lineStart, new Date());
  state.lineStart = stamped.lineStart;
  const dir = serverLogDir();
  const file = path.join(dir, SERVER_LOG_FILE);
  const size = Buffer.byteLength(stamped.text);
  if (mustRotate(state.bytes, size, state.limitMb())) {
    renameSync(file, path.join(dir, SERVER_LOG_BEFORE));
    state.bytes = 0;
  }
  appendFileSync(file, stamped.text);
  state.bytes += size;
}

/**
 * Start writing what the process prints to the log file. Once per process. `limitMb` is asked at
 * every write, so a changed setting counts from the next line.
 */
export function startServerLog(limitMb: () => number): void {
  const g = globalThis as Record<string, unknown>;
  if (g[KEY]) return;
  const dir = serverLogDir();
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, SERVER_LOG_FILE);
  const state: State = { bytes: existsSync(file) ? statSync(file).size : 0, lineStart: true, limitMb };
  g[KEY] = state;
  for (const stream of [process.stdout, process.stderr]) {
    const print = stream.write.bind(stream);
    stream.write = ((chunk: unknown, ...rest: unknown[]) => {
      try {
        write(state, chunk);
      } catch {
        // A log file that cannot be written (disk full, folder gone) never stops the server.
      }
      return (print as (...args: unknown[]) => boolean)(chunk, ...rest);
    }) as typeof stream.write;
  }
  // The first line of every start, so the log shows when the server came up and the file is there.
  console.log(`Server started. What it prints is kept in ${file}.`);
}
