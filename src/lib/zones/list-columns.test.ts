import test from "node:test";
import assert from "node:assert/strict";
import { defaultListColumns } from "@/lib/zones/list-columns";

const f = (api_name: string, show_in_column?: boolean, active?: boolean) => ({ api_name, show_in_column, active });

test("1.0.50: a list type opens with the fields that have Show as column on, Name first", () => {
  const fields = [f("name"), f("status"), f("external_id"), f("c_colour", true), f("c_size"), f("c_weight", true)];
  assert.deepEqual(defaultListColumns(fields), ["name", "c_colour", "c_weight"]);
  assert.deepEqual(defaultListColumns([f("c_colour", true), f("name", true)]), ["name", "c_colour"], "Name is first also when it is ticked later");
  assert.deepEqual(defaultListColumns([f("c_a", true), f("c_b")]), ["c_a"], "a type with no Name shows what is ticked");
  assert.deepEqual(defaultListColumns([f("name"), f("c_hidden", true, false), f("c_shown", true)]), ["name", "c_shown"], "a hidden field is no column");
});

test("1.0.50: with nothing ticked a list opens with its first four fields, as before", () => {
  const fields = [f("name"), f("status"), f("external_id"), f("c_colour"), f("c_size")];
  assert.deepEqual(defaultListColumns(fields), ["name", "status", "external_id", "c_colour"]);
  assert.deepEqual(defaultListColumns([f("name"), f("c_off", false)]), ["name", "c_off"]);
});
