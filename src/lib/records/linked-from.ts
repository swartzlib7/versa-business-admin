/**
 * "Linked from" (1.0.15, state_records_pipeline.md): every record whose lookup
 * field points at a given record, grouped by record type and field. Reads
 * through the records adapter (no new index yet; a SQL query with a GIN index
 * can replace the scan when lists grow).
 */
import "@/lib/catalog/install-durable";
import { adapter } from "@/lib/data/adapter";
import { listAllFieldDefinitions } from "@/lib/fixtures/catalog";
import { getInstance, listInstances, type RecordInstance } from "@/lib/fixtures/record-instances";
import { listRecordTypes } from "@/lib/fixtures/record-types";
import { currencyOf, defaultCurrencyOf } from "@/lib/records/money";
import { parseIdList } from "@/lib/records/list-values";
import { objectFor } from "@/lib/records/pipeline";

export type LinkedRecord = {
  id: string;
  name: string;
  status: string;
  /** The record's amount: the header field its type names as its amount (1.0.46, `money.amount_field`). "" when the type names none. */
  amount: string;
  /** For a lines field: how many lines point here. */
  lines: number;
  /** The record's kind when its type names a kind field (Transactions: estimate, invoice, bill…); totals are per kind. */
  kind: string;
  /** 1.0.50 (OI-69): the record's currency when its type names a currency field; "" when none. */
  currency: string;
};

export type LinkedGroup = {
  type_api_name: string;
  type_label: string;
  field_api_name: string;
  field_label: string;
  placement: "header" | "lines";
  records: LinkedRecord[];
  /**
   * Total of the amounts, one entry per kind ("" when the type has no kinds). Empty when the type names no amount field.
   * 1.0.50 (OI-69): and per currency, when the group's records are in more than one: amounts in
   * different currencies are not added together. `currency` is "" while there is one or none.
   */
  totals: Array<{ kind: string; amount: string; currency: string }>;
};

const points = (raw: unknown, id: string, multi: boolean) =>
  multi ? parseIdList(String(raw ?? "")).includes(id) : String(raw ?? "").trim() === id;

export async function linkedFrom(id: string): Promise<{ record: RecordInstance; groups: LinkedGroup[] } | null> {
  const record = adapter.getRecord ? await adapter.getRecord(id) : (getInstance(id) ?? null);
  if (!record) return null;
  const target = objectFor(record.type_api_name);
  const fields = listAllFieldDefinitions().filter(
    (f) => (f.data_type === "lookup" || f.data_type === "multi_lookup") && f.lookup_object_api_name === target,
  );
  const types = listRecordTypes();
  const groups: LinkedGroup[] = [];
  const cache = new Map<string, RecordInstance[]>();
  for (const f of fields) {
    const type = types.find((t) => t.object_api_name === f.object_api_name || t.api_name === f.object_api_name);
    const typeApi = type?.api_name ?? f.object_api_name;
    if (!cache.has(typeApi)) {
      cache.set(
        typeApi,
        adapter.listRecords ? await adapter.listRecords({ type_api_name: typeApi }) : listInstances({ type_api_name: typeApi }),
      );
    }
    // 1.0.46: the type says which header field is its amount and which tells its kinds apart.
    const money = type?.money;
    const multi = f.data_type === "multi_lookup";
    const onLines = f.zone_role === "list";
    const whenEmpty = defaultCurrencyOf(money, listAllFieldDefinitions(f.object_api_name));
    const records: LinkedRecord[] = [];
    for (const r of cache.get(typeApi) ?? []) {
      if (r.id === id && !onLines) continue;
      const lines = onLines ? (r.lines ?? []).filter((line) => points(line.data?.[f.api_name], id, multi)).length : 0;
      if (onLines ? lines === 0 : !points(r.data?.[f.api_name], id, multi)) continue;
      records.push({
        id: r.id,
        name: r.name || String(r.data?.name ?? r.id),
        status: String(r.data?.status ?? r.status ?? ""),
        amount: money ? String(r.data?.[money.amount_field] ?? "") : "",
        lines,
        kind: money?.kind_field ? String(r.data?.[money.kind_field] ?? "") : "",
        currency: money ? currencyOf(money, r.data, whenEmpty) : "",
      });
    }
    if (!records.length) continue;
    // Adding an estimate to an invoice means nothing: total each kind on its own.
    const withAmount = records.filter((r) => r.amount !== "");
    const several = new Set(withAmount.map((r) => r.currency)).size > 1;
    const byKind = new Map<string, { kind: string; currency: string; amount: number }>();
    for (const r of withAmount) {
      const currency = several ? r.currency : "";
      const key = `${r.kind}\u0000${currency}`;
      const total = byKind.get(key) ?? { kind: r.kind, currency, amount: 0 };
      total.amount += Number(r.amount) || 0;
      byKind.set(key, total);
    }
    groups.push({
      type_api_name: typeApi,
      type_label: type?.label ?? typeApi,
      field_api_name: f.api_name,
      field_label: f.label,
      placement: onLines ? "lines" : "header",
      records,
      totals: [...byKind.values()].map((t) => ({ kind: t.kind, amount: String(Math.round(t.amount * 100) / 100), currency: t.currency })),
    });
  }
  return { record, groups };
}

export type PointingPart = { type: string; label: string; count: number };

/**
 * 1.0.49 (OI-56): for every record of a type that another record points at through a lookup
 * field, who points at it: one part per pointing type and field ("Events (by Schedule)"), with the
 * number of records. The pointing records are read once per type. A record pointing at itself is
 * not counted.
 */
export async function pointedAt(typeApiName: string): Promise<Map<string, PointingPart[]>> {
  const target = objectFor(typeApiName);
  const fields = listAllFieldDefinitions().filter(
    (f) => (f.data_type === "lookup" || f.data_type === "multi_lookup") && f.lookup_object_api_name === target,
  );
  const types = listRecordTypes();
  const cache = new Map<string, RecordInstance[]>();
  const out = new Map<string, Map<string, PointingPart>>();
  for (const f of fields) {
    const type = types.find((t) => t.object_api_name === f.object_api_name || t.api_name === f.object_api_name);
    const typeApi = type?.api_name ?? f.object_api_name;
    if (!cache.has(typeApi)) {
      cache.set(typeApi, adapter.listRecords ? await adapter.listRecords({ type_api_name: typeApi }) : listInstances({ type_api_name: typeApi }));
    }
    const multi = f.data_type === "multi_lookup";
    const key = `${typeApi}\n${f.api_name}`;
    const label = `${type?.label ?? typeApi} (by ${f.label})`;
    for (const r of cache.get(typeApi) ?? []) {
      const rows = f.zone_role === "list" ? (r.lines ?? []).map((line) => line.data?.[f.api_name]) : [r.data?.[f.api_name]];
      const ids = new Set(rows.flatMap((raw) => (multi ? parseIdList(String(raw ?? "")) : [String(raw ?? "").trim()])).filter(Boolean));
      for (const id of ids) {
        if (id === r.id) continue;
        const parts = out.get(id) ?? new Map<string, PointingPart>();
        const part = parts.get(key) ?? { type: typeApi, label, count: 0 };
        part.count += 1;
        parts.set(key, part);
        out.set(id, parts);
      }
    }
  }
  return new Map([...out].map(([id, parts]) => [id, [...parts.values()]]));
}
