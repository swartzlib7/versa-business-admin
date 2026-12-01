import assert from "node:assert/strict";
import { test } from "node:test";
import { INITIAL_DATA_RETENTION, RETENTION_KEYS, RETENTION_LIMITS, dataRetentionProblem, normalizeDataRetention } from "./data-retention";

test("1.0.40: a new install starts with a limit on everything that accumulates", () => {
  assert.deepEqual(normalizeDataRetention(undefined), INITIAL_DATA_RETENTION);
  assert.deepEqual(INITIAL_DATA_RETENTION, { backup_minutes: 120, backups_kept: 1, mail_log_days: 90, request_log_days: 30, server_log_mb: 10, signin_links_days: 30, unused_files_days: 30 });
  for (const key of RETENTION_KEYS) assert.ok(RETENTION_LIMITS[key].min >= 1, `${key} has no "never"`);
});

test("1.0.40: a stored limit is kept; a value that is not a whole number in range falls back to the start", () => {
  assert.equal(normalizeDataRetention({ backups_kept: 3 }).backups_kept, 3);
  assert.equal(normalizeDataRetention({ backups_kept: "4" }).backups_kept, 4);
  for (const bad of [0, -1, 1.5, "many", null, 101]) assert.equal(normalizeDataRetention({ backups_kept: bad }).backups_kept, 1, String(bad));
});

test("1.0.40: a save names what is wrong", () => {
  assert.equal(dataRetentionProblem({ mail_log_days: 30 }), null);
  assert.match(dataRetentionProblem({ mail_log_days: 0 }) ?? "", /Mail log: give a whole number of days from 1 to 3650/);
  assert.match(dataRetentionProblem({ exchange_days: 30 }) ?? "", /no setting "exchange_days"/);
  assert.match(dataRetentionProblem([]) ?? "", /must be an object/);
});
