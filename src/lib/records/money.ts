/**
 * Money on a record (1.0.46, state_payee_payments_project_costs.md §4.1): what came In, what went
 * Out, what it cost to make (Made) and what is left (Net), read from the records that name it.
 * Worked out when asked; nothing is stored.
 *
 * - A record type says what its records are worth and what they count as (`money`, TypeMoney):
 *   Transactions count Amount, an invoice as In and a bill as Out; Production Runs count Total cost
 *   as Made. A Custom Record type sets its own in the Records Editor.
 * - A record type says its open records show the block (`shows_money`): Projects.
 * - A record counts once, whichever of its header lookups names the record shown.
 * - One cost is never counted twice: a record that a stock receipt names (a record of a type whose
 *   stock posting is `receipt`, by a header lookup) bought stock. Its cost reaches the figures
 *   through the run that uses the stock, so it is left out whole, and the answer says so.
 */
import "@/lib/catalog/install-durable";
import { adapter } from "@/lib/data/adapter";
import { listAllFieldDefinitions } from "@/lib/fixtures/catalog";
import { getInstance, listInstances, type RecordInstance } from "@/lib/fixtures/record-instances";
import { getRecordType, listRecordTypes, MONEY_FIGURES, type MoneyFigure, type TypeMoney } from "@/lib/fixtures/record-types";
import { parseIdList } from "@/lib/records/list-values";

export type MoneyLeftOut = { id: string; name: string; type_label: string; amount: string; named_by: string };

export type MoneyOnRecord = {
  in: string;
  out: string;
  made: string;
  /** In less Out less Made. */
  net: string;
  /** How many records each figure adds up. */
  counted: Record<MoneyFigure, number>;
  /** What each figure reads here, by the types' rules: "Transactions: invoice", "Production Runs". */
  sources: Record<MoneyFigure, string[]>;
  /** Records that would count but are left out: a stock receipt names them, so their cost is in stock. */
  left_out: { count: number; amount: string; records: MoneyLeftOut[] };
};

const cents = (n: number) => Math.round(n * 100) / 100;
const listed = (raw: string | undefined) => (raw ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);

/** The figure a record counts in, by its type's rule: "*" = every record, else by its kind. */
export function figureOf(money: TypeMoney | undefined, data: Record<string, unknown> | undefined): MoneyFigure | null {
  if (!money) return null;
  const kind = money.kind_field ? String(data?.[money.kind_field] ?? "").trim().toLowerCase() : "";
  for (const figure of MONEY_FIGURES) {
    const kinds = listed(money[figure]);
    if (kinds.includes("*") || (kind && kinds.includes(kind))) return figure;
  }
  return null;
}

/** A record's amount by its type's rule; an empty or unreadable amount is 0. */
export function amountOf(money: TypeMoney, data: Record<string, unknown> | undefined): number {
  const n = Number(String(data?.[money.amount_field] ?? "").trim());
  return Number.isFinite(n) ? n : 0;
}

export type MoneyRow = { id: string; name: string; type_label: string; figure: MoneyFigure; amount: number; named_by?: string };

/** Add the rows up. A row with `named_by` (a stock receipt names it) is left out and listed. */
export function addUpMoney(rows: MoneyRow[], sources: Record<MoneyFigure, string[]> = { in: [], out: [], made: [] }): MoneyOnRecord {
  const sum: Record<MoneyFigure, number> = { in: 0, out: 0, made: 0 };
  const counted: Record<MoneyFigure, number> = { in: 0, out: 0, made: 0 };
  const left: MoneyLeftOut[] = [];
  let leftAmount = 0;
  for (const row of rows) {
    if (row.named_by) {
      left.push({ id: row.id, name: row.name, type_label: row.type_label, amount: String(cents(row.amount)), named_by: row.named_by });
      leftAmount += row.amount;
      continue;
    }
    sum[row.figure] += row.amount;
    counted[row.figure] += 1;
  }
  return {
    in: String(cents(sum.in)),
    out: String(cents(sum.out)),
    made: String(cents(sum.made)),
    net: String(cents(sum.in - sum.out - sum.made)),
    counted,
    sources,
    left_out: { count: left.length, amount: String(cents(leftAmount)), records: left },
  };
}

const load = (typeApi: string): Promise<RecordInstance[]> =>
  adapter.listRecords ? adapter.listRecords({ type_api_name: typeApi }) : Promise.resolve(listInstances({ type_api_name: typeApi }));
const nameOf = (r: RecordInstance) => r.name || String(r.data?.name ?? r.id);

/**
 * The Money of one record. `null`: no such record. `money: null`: its type does not show Money.
 */
export async function moneyOn(id: string): Promise<{ record: RecordInstance; money: MoneyOnRecord | null } | null> {
  const record = adapter.getRecord ? await adapter.getRecord(id) : (getInstance(id) ?? null);
  if (!record) return null;
  const shown = getRecordType(record.type_api_name);
  if (!shown?.shows_money) return { record, money: null };
  const target = shown.object_api_name || shown.api_name;
  const types = listRecordTypes({ active_only: false });
  const fields = listAllFieldDefinitions().filter((f) => f.active !== false && f.zone_role !== "list" && (f.data_type === "lookup" || f.data_type === "multi_lookup"));

  const rows: MoneyRow[] = [];
  const sources: Record<MoneyFigure, string[]> = { in: [], out: [], made: [] };
  const objectOfRow = new Map<string, string>();
  for (const type of types) {
    const money = type.money;
    if (!money || !MONEY_FIGURES.some((figure) => listed(money[figure]).length)) continue;
    const object = type.object_api_name || type.api_name;
    const naming = fields.filter((f) => f.object_api_name === object && f.lookup_object_api_name === target);
    if (!naming.length) continue;
    for (const figure of MONEY_FIGURES) {
      const kinds = listed(money[figure]);
      if (kinds.length) sources[figure].push(kinds.includes("*") ? type.label : `${type.label}: ${kinds.join(", ")}`);
    }
    for (const r of await load(type.api_name)) {
      if (r.id === id) continue;
      const names = naming.some((f) =>
        f.data_type === "multi_lookup" ? parseIdList(String(r.data?.[f.api_name] ?? "")).includes(id) : String(r.data?.[f.api_name] ?? "").trim() === id,
      );
      if (!names) continue;
      const figure = figureOf(money, r.data);
      if (!figure) continue;
      rows.push({ id: r.id, name: nameOf(r), type_label: type.label, figure, amount: amountOf(money, r.data) });
      objectOfRow.set(r.id, object);
    }
  }

  // Which of them a stock receipt names. Read only when there is something to leave out.
  if (rows.length) {
    const objects = new Set(objectOfRow.values());
    const namedBy = new Map<string, string>();
    for (const type of types) {
      if (type.stock_posting?.kind !== "receipt") continue;
      const object = type.object_api_name || type.api_name;
      const naming = fields.filter((f) => f.object_api_name === object && f.data_type === "lookup" && objects.has(String(f.lookup_object_api_name ?? "")));
      if (!naming.length) continue;
      for (const r of await load(type.api_name)) {
        for (const f of naming) {
          const named = String(r.data?.[f.api_name] ?? "").trim();
          if (named && objectOfRow.get(named) === f.lookup_object_api_name && !namedBy.has(named)) namedBy.set(named, `${type.label}: ${nameOf(r)}`);
        }
      }
    }
    for (const row of rows) {
      const by = namedBy.get(row.id);
      if (by) row.named_by = by;
    }
  }
  return { record, money: addUpMoney(rows, sources) };
}
