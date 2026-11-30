#!/usr/bin/env node
/**
 * Exported names nothing uses (1.0.39, state_upgradability.md §11).
 *
 *   node scripts/unused-exports.mjs          list them; exit 1 when there are any
 *
 * `unused-files.mjs` finds a file nothing imports. This finds what is left inside a file that is
 * still imported: a function, constant, type or class that is exported and named nowhere else,
 * not even in its own file. Delete it, with whatever only it used.
 *
 * It is a word search, not a compiler: a name counts as used when the word appears anywhere else
 * in src/ or scripts/ (a comment that mentions it counts too, so it errs towards "used"). A line
 * that only passes a name on (`export { a } from "./a"`) is not a use; when it passes it on under
 * another name (`a as b`), a use of `b` is a use of `a`.
 *
 * Not looked at, because something outside src/ reads them by name:
 * - files Next.js loads (src/app/**, src/proxy.ts, src/instrumentation.ts): GET, POST, metadata ...
 * - src/lib/db/schema.ts: drizzle-kit reads every exported table when a migration is generated.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const src = join(root, "src");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const sources = walk(src).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts"));
const scripts = walk(join(root, "scripts")).filter((f) => /\.(ts|mjs|js)$/.test(f));
const WORD = /[A-Za-z_$][\w$]*/g;
// A statement that only passes names on to another file's importers.
const PASS_ON = /export\s+(?:type\s+)?\{[^}]*\}\s*from\s*["'][^"']+["'];?|export\s+\*\s+from\s*["'][^"']+["'];?/g;

/** word → how many times each file names it (pass-on statements left out). */
const counts = new Map();
const text = new Map();
/** Names passed on under another name: [name, the name it is passed on as, the file that does it]. */
const renamed = [];
for (const file of [...sources, ...scripts]) {
  const body = readFileSync(file, "utf8");
  text.set(file, body);
  for (const statement of body.match(PASS_ON) ?? []) {
    for (const pair of statement.matchAll(/([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)/g)) renamed.push([pair[1], pair[2], file]);
  }
  for (const word of body.replace(PASS_ON, "").match(WORD) ?? []) {
    let perFile = counts.get(word);
    if (!perFile) counts.set(word, (perFile = new Map()));
    perFile.set(file, (perFile.get(file) ?? 0) + 1);
  }
}

for (const [name, passedOnAs, file] of renamed) {
  if (!counts.has(passedOnAs)) continue;
  let perFile = counts.get(name);
  if (!perFile) counts.set(name, (perFile = new Map()));
  perFile.set(file, (perFile.get(file) ?? 0) + 1);
}

const skipped = (file) => {
  const rel = relative(src, file);
  return rel.startsWith("app/") || rel === "proxy.ts" || rel === "instrumentation.ts" || rel === "lib/db/schema.ts";
};
const DECLARED = /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm;

const unused = [];
for (const file of sources) {
  if (skipped(file)) continue;
  for (const match of text.get(file).matchAll(DECLARED)) {
    const name = match[1];
    const perFile = counts.get(name) ?? new Map();
    const elsewhere = [...perFile.keys()].some((other) => other !== file);
    if (!elsewhere && (perFile.get(file) ?? 0) <= 1) unused.push(`${relative(root, file)}: ${name}`);
  }
}
unused.sort();
if (!unused.length) {
  console.log("No unused exported names.");
  process.exit(0);
}
console.log(`${unused.length} exported name(s) nothing uses:`);
for (const line of unused) console.log("  " + line);
process.exit(1);
