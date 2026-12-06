import test from "node:test";
import assert from "node:assert/strict";
import { integrationAlert, mailAlert, type MailRow } from "@/lib/alerts/other-alerts";

test("1.0.49: no stopped integration, no line; one is named with its error; several are counted and named", () => {
  assert.deepEqual(integrationAlert([]), []);
  const [one] = integrationAlert([{ name: "Public site", last_error: "Partner refused the token (401): Unknown token" }]);
  assert.equal(one.key, "integration-stopped");
  assert.equal(one.text, 'The integration "Public site" has stopped (Status Error): Partner refused the token (401): Unknown token. It does not run again until its Status is set back to Active.');
  assert.equal(one.href, "/collaboration");
  assert.match(integrationAlert([{ name: "Quiet", last_error: "" }])[0].text, /^The integration "Quiet" has stopped \(Status Error\)\. It does not run again/);
  const many = integrationAlert(["Zeta", "Alpha", "C", "D", "E", "F", "G"].map((name) => ({ name, last_error: "x" })));
  assert.equal(many.length, 1, "one line, however many");
  assert.match(many[0].text, /^7 integrations have stopped \(Status Error\): "Alpha", "C", "D", "E", "F" and 2 more\. /);
});

const row = (status: "sent" | "failed", minute: number, error = ""): MailRow => ({ created_at: `2026-12-05T10:${String(minute).padStart(2, "0")}:00.000Z`, recipient: `p${minute}@example.com`, status, error });
const when = (iso: string) => `at ${iso.slice(11, 16)}`;

test("1.0.49: the mail line shows only while the last message did not go, and counts back to the last that went", () => {
  assert.deepEqual(mailAlert([], when, 200), []);
  assert.deepEqual(mailAlert([row("sent", 30), row("failed", 20, "x")], when, 200), [], "a message went since: the line is gone");
  const [one] = mailAlert([row("failed", 30, "No system mailbox is set (Settings, E-Mail Delivery).")], when, 200);
  assert.equal(one.key, "mail-not-sent");
  assert.equal(one.text, "The last message VBA tried to send did not go (the latest at 10:30, to p30@example.com): No system mailbox is set (Settings, E-Mail Delivery). People who asked for a sign-in link or were to be told of something did not get it.");
  assert.equal(one.href, "/settings?tab=retention");
  const [three] = mailAlert([row("failed", 33, "Connection refused"), row("failed", 32, "x"), row("failed", 31, "x"), row("sent", 30), row("failed", 10, "old")], when, 200);
  assert.match(three.text, /^The last 3 messages VBA tried to send did not go \(the latest at 10:33, to p33@example\.com\): Connection refused\. People/);
  const [all] = mailAlert([row("failed", 2, "x"), row("failed", 1, "x")], when, 2);
  assert.match(all.text, /^The last 2 or more messages/, "every row read failed: there may be more");
  assert.match(mailAlert([row("failed", 2, "x"), row("failed", 1, "x")], when, 200)[0].text, /^The last 2 messages/);
});
