import assert from "node:assert/strict";
import { test } from "node:test";
import { sweepSummary } from "./sweep";
import { oldEnough } from "./unused-files";
import { BACKUP_NAME } from "./storage";

test("1.0.40: the sweep says what it deleted, and nothing when nothing went", () => {
  const none = { unused_files: 0, unused_bytes: 0, signin_links: 0, mail_log: 0, request_log: 0, problems: [] };
  assert.equal(sweepSummary(none), "");
  assert.equal(
    sweepSummary({ ...none, unused_files: 3, unused_bytes: 1.25 * 1024 * 1024, signin_links: 1, request_log: 12 }),
    "3 files no record uses (1.3 MB), 1 used sign-in link, 12 request log rows",
  );
});

test("1.0.40: an unused file goes only once it is as old as the limit", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.parse("2026-11-30T12:00:00Z");
  const longAgo = now - 400 * day;
  assert.equal(oldEnough({ newest: now - 29 * day }, 30, now, longAgo), false);
  assert.equal(oldEnough({ newest: now - 30 * day }, 30, now, longAgo), true);
  assert.equal(oldEnough({ newest: now - 2 * day }, 1, now, longAgo), true);
  assert.equal(oldEnough({ newest: now }, 1, now, longAgo), false);
});

test("1.0.40: a file from before the install began to check is counted from that moment", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.parse("2026-11-30T12:00:00Z");
  // Three years old, but checking began two minutes ago (an upgrade): it has the whole limit left.
  assert.equal(oldEnough({ newest: now - 1000 * day }, 30, now, now - 120_000), false);
  assert.equal(oldEnough({ newest: now - 1000 * day }, 30, now, now - 29 * day), false);
  assert.equal(oldEnough({ newest: now - 1000 * day }, 30, now, now - 30 * day), true);
  // A file uploaded after checking began is counted from its own date.
  assert.equal(oldEnough({ newest: now - 31 * day }, 30, now, now - 60 * day), true);
});

test("1.0.40: only a folder the backup script named counts as a backup", () => {
  assert.equal(BACKUP_NAME.test("vba-2026-11-30-153000"), true);
  assert.equal(BACKUP_NAME.test("vba-2026-11-19-1530"), true);
  assert.equal(BACKUP_NAME.test("vba-notes"), false);
  assert.equal(BACKUP_NAME.test("my-files"), false);
  assert.equal(BACKUP_NAME.test("vba-2026-11-30-153000.old"), false);
});
