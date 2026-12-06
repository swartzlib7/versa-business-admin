import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { watchAnswers } from "@/lib/logs/answer-watch";
import { takeRequestNotes } from "@/lib/logs/request-buffer";

test("1.0.49: an API call is noted when its answer has gone, with the answer's status", async () => {
  watchAnswers();
  watchAnswers(); // once per process: a second call adds no second note
  const server = http.createServer((req, res) => {
    res.statusCode = req.url?.startsWith("/api/missing") ? 404 : req.method === "POST" ? 201 : 200;
    res.end("{}");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  const base = `http://127.0.0.1:${port}`;
  try {
    takeRequestNotes();
    await fetch(`${base}/api/records?type=task`, { headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" } });
    await fetch(`${base}/api/records`, { method: "POST", headers: { authorization: `Bearer vba_cred-1_${"a".repeat(43)}` } });
    await fetch(`${base}/api/missing`);
    await fetch(`${base}/api/health`);
    await fetch(`${base}/settings`);
    // A note is written when the connection's answer closes, a moment after fetch returns.
    await new Promise((done) => setTimeout(done, 50));
    const notes = takeRequestNotes();
    assert.deepEqual(
      notes.map((n) => [n.method, n.path, n.status, n.caller_kind, n.caller_id, n.address]),
      [
        ["GET", "/api/records", 200, "none", "", "203.0.113.9"],
        ["POST", "/api/records", 201, "token", "cred-1", "127.0.0.1"],
        ["GET", "/api/missing", 404, "none", "", "127.0.0.1"],
      ],
      "the query is left out; the health check and pages are not logged; with no reverse proxy in front the address is the caller itself",
    );
  } finally {
    server.close();
  }
});
