#!/usr/bin/env node
/**
 * Source files nothing uses (1.0.36, state_upgradability.md §11).
 *
 *   node scripts/unused-files.mjs          list them; exit 1 when there are any
 *
 * Starts from what Next.js and the tests load by name (everything under src/app, src/proxy.ts,
 * src/instrumentation.ts, every *.test.ts) and follows every import. A file under src/ that is
 * never reached is listed: delete it, or import it. Run before a release; a routine that has been
 * replaced is deleted in the same release, not left beside its replacement.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const src = join(root, "src");
const EXT = [".ts", ".tsx", ".mjs", ".js", ".json", ".css"];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function resolveImport(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = join(src, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  const tries = [base, ...EXT.map((e) => base + e), ...EXT.map((e) => join(base, "index" + e))];
  for (const t of tries) if (existsSync(t) && statSync(t).isFile()) return t;
  return null;
}

const all = walk(src).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts"));
const isEntry = (f) => {
  const rel = relative(src, f);
  return rel.startsWith("app/") || rel === "proxy.ts" || rel === "instrumentation.ts" || /\.test\.tsx?$/.test(rel);
};
const IMPORT = /(?:from\s+|import\s*\(\s*|import\s+|require\(\s*)(["'`])([^"'`]+)\1/g;
const seen = new Set();
const queue = all.filter(isEntry);
// scripts/ load source files too: what they import is in use.
for (const script of walk(join(root, "scripts")).filter((f) => /\.(ts|mjs|js)$/.test(f))) {
  for (const m of readFileSync(script, "utf8").matchAll(IMPORT)) {
    const target = resolveImport(script, m[2]);
    if (target && target.startsWith(src)) queue.push(target);
  }
}
while (queue.length) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  if (!/\.(ts|tsx|mjs|js)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(IMPORT)) {
    const target = resolveImport(file, m[2]);
    if (target && !seen.has(target)) queue.push(target);
  }
}
const unused = all.filter((f) => !seen.has(f)).map((f) => relative(root, f)).sort();
if (!unused.length) {
  console.log("No unused source files.");
  process.exit(0);
}
console.log(`${unused.length} source file(s) nothing uses:`);
for (const f of unused) console.log("  " + f);
process.exit(1);
