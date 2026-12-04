import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TELL_ADDRESSES_MAX, backupDue, failureReason, nextBackup, normalizeBackupSettings, pastTimeLimit, readBackupTell, tellRecipients, type BackupSchedule } from "./backup-schedule";

const ZONE = "America/New_York";
/** Every day at 02:00 New York, from 1 Dec 2026 (07:00 UTC in winter). */
const daily: BackupSchedule = {
  id: "s1",
  name: "Daily backup",
  status: "active",
  data: { kind: "recurring", interval_count: "1", interval_unit: "day", starts_at: "2026-12-01T02:00" },
  created_at: "2026-11-30T12:00:00.000Z",
};
const at = (iso: string) => new Date(iso);

describe("backup schedule", () => {
  it("is due when a time has come since the schedule was chosen", () => {
    const settings = normalizeBackupSettings({ schedule_id: "s1", schedule_since: "2026-11-30T12:00:00.000Z" });
    assert.equal(backupDue(daily, settings, at("2026-12-01T06:59:00Z"), ZONE).due, false);
    const due = backupDue(daily, settings, at("2026-12-01T07:00:30Z"), ZONE);
    assert.equal(due.due, true);
    assert.equal(due.at?.toISOString(), "2026-12-01T07:00:00.000Z");
  });

  it("does not run a time from before the schedule was chosen", () => {
    const settings = normalizeBackupSettings({ schedule_id: "s1", schedule_since: "2026-12-03T12:00:00.000Z" });
    assert.equal(backupDue(daily, settings, at("2026-12-03T12:05:00Z"), ZONE).due, false);
    assert.equal(backupDue(daily, settings, at("2026-12-04T07:00:00Z"), ZONE).due, true);
  });

  it("runs a time once: not again after a run started, failed or not", () => {
    for (const ok of [true, false]) {
      const settings = normalizeBackupSettings({
        schedule_id: "s1",
        schedule_since: "2026-11-30T12:00:00.000Z",
        last: { started_at: "2026-12-01T07:00:20.000Z", finished_at: "2026-12-01T07:00:40.000Z", ok, trigger: "schedule" },
      });
      assert.equal(backupDue(daily, settings, at("2026-12-01T07:02:00Z"), ZONE).due, false);
      assert.equal(backupDue(daily, settings, at("2026-12-02T07:00:00Z"), ZONE).due, true);
    }
  });

  it("runs the latest missed time once after a stop", () => {
    const settings = normalizeBackupSettings({
      schedule_id: "s1",
      schedule_since: "2026-11-30T12:00:00.000Z",
      last: { started_at: "2026-12-01T07:00:20.000Z", finished_at: "2026-12-01T07:00:40.000Z", ok: true, trigger: "schedule" },
    });
    const due = backupDue(daily, settings, at("2026-12-05T15:00:00Z"), ZONE);
    assert.equal(due.at?.toISOString(), "2026-12-05T07:00:00.000Z");
  });

  it("a backup by the button before a time does not stand in for it", () => {
    const settings = normalizeBackupSettings({
      schedule_id: "s1",
      schedule_since: "2026-11-30T12:00:00.000Z",
      last: { started_at: "2026-12-01T06:00:00.000Z", finished_at: "2026-12-01T06:00:10.000Z", ok: true, trigger: "button" },
    });
    assert.equal(backupDue(daily, settings, at("2026-12-01T07:00:00Z"), ZONE).due, true);
  });

  it("runs nothing with no schedule, or one that is not Active", () => {
    const settings = normalizeBackupSettings({ schedule_id: "s1", schedule_since: "2026-11-30T12:00:00.000Z" });
    assert.equal(backupDue(null, settings, at("2026-12-02T07:00:00Z"), ZONE).due, false);
    assert.equal(backupDue({ ...daily, status: "inactive" }, settings, at("2026-12-02T07:00:00Z"), ZONE).due, false);
    assert.equal(nextBackup({ ...daily, status: "inactive" }, at("2026-12-02T07:00:00Z"), ZONE), null);
    assert.equal(nextBackup(null, at("2026-12-02T07:00:00Z"), ZONE), null);
  });

  it("names the next time", () => {
    assert.equal(nextBackup(daily, at("2026-12-01T07:00:00Z"), ZONE)?.toISOString(), "2026-12-02T07:00:00.000Z");
    assert.equal(nextBackup(daily, at("2026-11-30T20:00:00Z"), ZONE)?.toISOString(), "2026-12-01T07:00:00.000Z");
  });

  it("a choice with no moment stored runs nothing from the past", () => {
    const settings = normalizeBackupSettings({ schedule_id: "s1" });
    assert.equal(backupDue(daily, settings, at("2026-12-05T15:00:00Z"), ZONE).due, false);
  });
});

describe("backup settings", () => {
  it("start empty: by hand only", () => {
    assert.deepEqual(normalizeBackupSettings(undefined), { schedule_id: "", schedule_since: "", tell_admins: true, tell_addresses: [] });
    assert.deepEqual(normalizeBackupSettings({ schedule_id: 7, schedule_since: "soon" }), { schedule_id: "", schedule_since: "", tell_admins: true, tell_addresses: [] });
  });

  it("keep the last run, and drop one with no start", () => {
    const kept = normalizeBackupSettings({ last: { started_at: "2026-12-01T07:00:20.000Z", ok: true, trigger: "button", name: "vba-2026-12-01-020020", bytes: 12 } });
    assert.deepEqual(kept.last, { started_at: "2026-12-01T07:00:20.000Z", finished_at: "2026-12-01T07:00:20.000Z", ok: true, trigger: "button", name: "vba-2026-12-01-020020", bytes: 12 });
    assert.equal(normalizeBackupSettings({ last: { ok: true } }).last, undefined);
  });
});

describe("who was told of a failed run", () => {
  const failed = { started_at: "2026-12-01T07:00:20.000Z", finished_at: "2026-12-01T07:00:40.000Z", ok: false, trigger: "schedule", message: "pg_dump exited 1" };

  it("keeps how many addresses were mailed, none included", () => {
    assert.equal(normalizeBackupSettings({ last: { ...failed, mailed: 2 } }).last?.mailed, 2);
    assert.equal(normalizeBackupSettings({ last: { ...failed, mailed: 0 } }).last?.mailed, 0);
    assert.equal(normalizeBackupSettings({ last: { ...failed, mailed: "2" } }).last?.mailed, undefined);
    assert.equal(normalizeBackupSettings({ last: failed }).last?.mailed, undefined);
  });

  it("keeps that no mailbox was set", () => {
    assert.equal(normalizeBackupSettings({ last: { ...failed, mail_off: true } }).last?.mail_off, true);
    assert.equal(normalizeBackupSettings({ last: failed }).last?.mail_off, undefined);
  });
});

describe("who is told of a failed run (1.0.43)", () => {
  it("tells the administrators until that is turned off, and nobody else until an address is set", () => {
    const fresh = normalizeBackupSettings({});
    assert.equal(fresh.tell_admins, true);
    assert.deepEqual(fresh.tell_addresses, []);
    const set = normalizeBackupSettings({ tell_admins: false, tell_addresses: ["ops@example.com", 7, "not an address"] });
    assert.equal(set.tell_admins, false);
    assert.deepEqual(set.tell_addresses, ["ops@example.com"]);
  });

  it("reads a change from a list or from text, lower case and without repeats", () => {
    assert.deepEqual(readBackupTell({ admins: false, addresses: " Ops@Example.com, second@example.com;ops@example.com\n" }), {
      value: { tell_admins: false, tell_addresses: ["ops@example.com", "second@example.com"] },
    });
    assert.deepEqual(readBackupTell({ addresses: ["a@example.com"] }), { value: { tell_addresses: ["a@example.com"] } });
    assert.deepEqual(readBackupTell({ admins: true }), { value: { tell_admins: true } });
    assert.deepEqual(readBackupTell({ addresses: "" }), { value: { tell_addresses: [] } });
  });

  it("refuses what it cannot store, and says why", () => {
    const problem = (raw: unknown) => {
      const read = readBackupTell(raw);
      return "problem" in read ? read.problem : "";
    };
    assert.match(problem({}), /admins .* addresses/);
    assert.match(problem(null), /admins .* addresses/);
    assert.match(problem({ admins: "yes" }), /true or false/);
    assert.equal(problem({ addresses: "ops@example.com, nobody" }), '"nobody" is not an e-mail address.');
    assert.equal(problem({ addresses: ["a b@example.com"] }), '"a b@example.com" is not an e-mail address.');
    assert.match(problem({ addresses: 7 }), /list of e-mail addresses/);
    const many = Array.from({ length: TELL_ADDRESSES_MAX + 1 }, (_, i) => `p${i}@example.com`);
    assert.match(problem({ addresses: many }), /At most 20 addresses can be told; 21 were given/);
    assert.equal("value" in readBackupTell({ addresses: many.slice(1) }), true);
  });

  it("mails the administrators and the list once each, or only the list, or nobody", () => {
    const admins = ["boss@example.com", "Ops@example.com"];
    assert.deepEqual(tellRecipients({ tell_admins: true, tell_addresses: ["ops@example.com", "zed@example.com"] }, admins), ["boss@example.com", "ops@example.com", "zed@example.com"]);
    assert.deepEqual(tellRecipients({ tell_admins: false, tell_addresses: ["zed@example.com"] }, admins), ["zed@example.com"]);
    assert.deepEqual(tellRecipients({ tell_admins: false, tell_addresses: [] }, admins), []);
    assert.deepEqual(tellRecipients({ tell_admins: true, tell_addresses: [] }, []), []);
  });

  it("keeps how many addresses were to be told", () => {
    const failed = { started_at: "2026-12-01T07:00:20.000Z", finished_at: "2026-12-01T07:00:40.000Z", ok: false, trigger: "schedule", message: "pg_dump exited 1" };
    assert.equal(normalizeBackupSettings({ last: { ...failed, mailed: 0, mail_to: 0 } }).last?.mail_to, 0);
    assert.equal(normalizeBackupSettings({ last: { ...failed, mailed: 2, mail_to: 3 } }).last?.mail_to, 3);
    assert.equal(normalizeBackupSettings({ last: { ...failed, mailed: 2 } }).last?.mail_to, undefined);
  });
});

describe("the backup time limit", () => {
  it("is passed when the minutes are up, not before", () => {
    const started = "2026-12-01T07:00:00.000Z";
    assert.equal(pastTimeLimit(started, 120, at("2026-12-01T08:59:59Z")), false);
    assert.equal(pastTimeLimit(started, 120, at("2026-12-01T09:00:00Z")), true);
    assert.equal(pastTimeLimit(started, 1, at("2026-12-01T07:00:59Z")), false);
    assert.equal(pastTimeLimit(started, 1, at("2026-12-01T07:01:00Z")), true);
  });
});

describe("why a backup failed", () => {
  it("gives the command's last lines", () => {
    const out = "pg_dump: error: connection to server at \"localhost\" failed\nBackup failed: database: pg_dump exited 1.\nNothing from this run was kept, and no older backup was deleted.\n";
    assert.equal(failureReason(out), 'pg_dump: error: connection to server at "localhost" failed Backup failed: database: pg_dump exited 1.');
  });

  it("takes a password out of a database address", () => {
    assert.equal(failureReason("could not reach postgres://vba:s3cret@db.example:5432/vba"), "could not reach postgres://vba:…@db.example:5432/vba");
  });

  it("says so when nothing was printed, and stays short", () => {
    assert.equal(failureReason("\n\n"), "The backup command stopped without saying why.");
    assert.equal(failureReason("x".repeat(2000)).length, 600);
  });
});
