import test from "node:test";
import assert from "node:assert/strict";
import { checkInstallAddress, readProbeAnswer, takeProbe } from "@/lib/settings/install-address-check";

const answer = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

test("1.0.49: the address is called with a code only this server knows, and the code works once", async () => {
  let asked = "";
  const self = (async (url: RequestInfo | URL) => {
    asked = String(url);
    const code = new URL(asked).searchParams.get("probe");
    // What /api/health does: `probe: "ok"` for a code that is waiting.
    return answer(200, { status: "ok", version: "1.0.49", ...(takeProbe(code) ? { probe: "ok" } : {}) });
  }) as typeof fetch;
  const check = await checkInstallAddress("https://admin.example.com", self);
  assert.equal(check.result, "this_install");
  assert.match(asked, /^https:\/\/admin\.example\.com\/api\/health\?probe=[0-9a-f]{36}$/);
  assert.equal(takeProbe(new URL(asked).searchParams.get("probe")), false, "used once");
  assert.equal(takeProbe("made-up"), false);
  assert.equal(takeProbe(null), false);
});

test("1.0.49: another install, another site, and no answer are told apart", async () => {
  const other = (async () => answer(200, { status: "ok", version: "1.0.43" })) as unknown as typeof fetch;
  const a = await checkInstallAddress("https://other.example.com", other);
  assert.equal(a.result, "other");
  assert.match(a.detail, /install answered at that address \(version 1\.0\.43\), but it is not this one/);
  const page = (async () => answer(302, "<html>sign in</html>")) as unknown as typeof fetch;
  const b = await checkInstallAddress("https://proxy.example.com", page);
  assert.equal(b.result, "other");
  assert.match(b.detail, /not this install \(the answer was HTTP 302\)/);
  const dead = (async () => {
    throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
  }) as unknown as typeof fetch;
  const c = await checkInstallAddress("https://nowhere.example.com", dead);
  assert.equal(c.result, "no_answer");
  assert.match(c.detail, /got no answer from that address \(ECONNREFUSED\)\. Many servers cannot reach their own public address/);
  assert.equal(readProbeAnswer(200, { probe: "ok" }).result, "this_install");
});
