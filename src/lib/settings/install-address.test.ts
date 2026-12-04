import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readInstallAddress } from "./install-address";

const problem = (raw: unknown) => {
  const read = readInstallAddress(raw);
  return "problem" in read ? read.problem : "";
};

describe("the address of this install", () => {
  it("is stored as scheme and host, with the port when there is one", () => {
    assert.deepEqual(readInstallAddress("https://admin.example.com"), { value: "https://admin.example.com" });
    assert.deepEqual(readInstallAddress("  https://Admin.Example.com/  "), { value: "https://admin.example.com" });
    assert.deepEqual(readInstallAddress("http://192.168.1.20:3200"), { value: "http://192.168.1.20:3200" });
    assert.deepEqual(readInstallAddress("http://localhost:3200/"), { value: "http://localhost:3200" });
  });

  it("is cleared by empty text", () => {
    assert.deepEqual(readInstallAddress(""), { value: "" });
    assert.deepEqual(readInstallAddress("   "), { value: "" });
  });

  it("refuses what is not an address people open, and says why", () => {
    assert.match(problem("admin.example.com"), /is not an address/);
    assert.match(problem("ftp://admin.example.com"), /starts with https:\/\/ or http:\/\//);
    assert.match(problem("https://user:secret@admin.example.com"), /user name or a password/);
    assert.match(problem("https://admin.example.com/settings?tab=retention"), /up to the host \(and port\) only, for example https:\/\/admin\.example\.com/);
    assert.match(problem("https://admin.example.com/#x"), /up to the host/);
    assert.match(problem(7), /install_address is text/);
  });
});
