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
 * - 1.0.50 (OI-69): amounts in different currencies are not added together. A type names the field
 *   that holds its currency (`money.currency_field`; Transactions: Currency); the answer has one
 *   set of figures per currency (`by_currency`). Until 1.0.49 one In, Out and Net mixed them.
 * - 1.0.50 (OI-70): the answer lists the records each figure adds up (`records`).
 * - One cost is never counted twice: a record that a stock receipt names (a record of a type whose
 *   stock posting is `receipt`, by a header lookup) bought stock. Its cost reaches the figures
 *   through the run that uses the stock, so it is left out whole, and the answer says so.
 * - 1.0.50 (OI-71): only a receipt that has put the stock in (its status is one that posts:
 *   Received) leaves its record out. Until 1.0.49 a Draft receipt already did, so between Receive
 *   stock and Received the cost counted nowhere: not in Out, and not yet in stock for a run to use.
 */
import "@/lib/catalog/install-durable";
import { adapter } from "@/lib/data/adapter";
import { listAllFieldDefinitions } from "@/lib/fixtures/catalog";
import { getInstance, listInstances, type RecordInstance } from "@/lib/fixtures/record-instances";
import { getRecordType, listRecordTypes, MONEY_FIGURES, type MoneyFigure, type TypeMoney } from "@/lib/fixtures/record-types";
import { parseIdList } from "@/lib/records/list-values";

export type MoneyLeftOut = { id: string; name: string; type_label: string; amount: string; named_by: string };
/** One record a figure adds up (1.0.50, OI-70). `currency`: "" when its type names no currency field or the record has none. */
export type MoneyRecord = { id: string; name: string; type_label: string; amount: string; currency: string };
/** The four figures of one currency (1.0.50, OI-69). `currency`: "" for amounts with no named currency. */
export type MoneyOfCurrency = { currency: string; in: string; out: string; made: string; net: string; counted: Record<MoneyFigure, number> };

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
  /** 1.0.50 (OI-70): the records each figure adds up, largest amount first. */
  records: Record<MoneyFigure, MoneyRecord[]>;
  /**
   * 1.0.50 (OI-69): the currencies of the records counted, A to Z. An amount with no named
   * currency counts in the one named currency; with two or more named it is a set of its own
   * ("", last).
   * With more than one, `in`, `out`, `made` and `net` above add amounts of different currencies as
   * they stand and mean nothing: read `by_currency`, one set of figures per currency.
   */
  currencies: string[];
  by_currency: MoneyOfCurrency[];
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

export type MoneyRow = { id: string; name: string; type_label: string; figure: MoneyFigure; amount: number; named_by?: string; currency?: string };

/**
 * A record's currency by its type's rule: the text of the field it names, in capitals; "" when the
 * type names none. A record whose currency field is empty counts in `whenEmpty`, the field's
 * default (Transactions: USD): the form fills the default in, a script often leaves the field out,
 * and both mean the same currency.
 */
export function currencyOf(money: TypeMoney, data: Record<string, unknown> | undefined, whenEmpty = ""): string {
  if (!money.currency_field) return "";
  return (String(data?.[money.currency_field] ?? "").trim() || whenEmpty.trim()).toUpperCase();
}

/** The default of a type's currency field: the currency of a record that names none. */
export function defaultCurrencyOf(money: TypeMoney | undefined, fields: Array<{ api_name: string; default_value?: string | null }>): string {
  if (!money?.currency_field) return "";
  return String(fields.find((f) => f.api_name === money.currency_field)?.default_value ?? "").trim();
}

/** Add the rows up. A row with `named_by` (a stock receipt names it) is left out and listed. */
export function addUpMoney(rows: MoneyRow[], sources: Record<MoneyFigure, string[]> = { in: [], out: [], made: [] }): MoneyOnRecord {
  const sum: Record<MoneyFigure, number> = { in: 0, out: 0, made: 0 };
  const counted: Record<MoneyFigure, number> = { in: 0, out: 0, made: 0 };
  const left: MoneyLeftOut[] = [];
  let leftAmount = 0;
  const records: Record<MoneyFigure, MoneyRecord[]> = { in: [], out: [], made: [] };
  const perCurrency = new Map<string, { sum: Record<MoneyFigure, number>; counted: Record<MoneyFigure, number> }>();
  // An amount with no named currency (a Production Run's cost: its type names no currency field)
  // is in the one currency the other records name. Only with two or more named currencies is it
  // not known which, and it is kept as a set of its own.
  const named = new Set(rows.filter((r) => !r.named_by && r.currency).map((r) => r.currency as string));
  const theOne = named.size === 1 ? [...named][0] : "";
  for (const row of rows) {
    if (row.named_by) {
      left.push({ id: row.id, name: row.name, type_label: row.type_label, amount: String(cents(row.amount)), named_by: row.named_by });
      leftAmount += row.amount;
      continue;
    }
    sum[row.figure] += row.amount;
    counted[row.figure] += 1;
    const currency = row.currency || theOne;
    records[row.figure].push({ id: row.id, name: row.name, type_label: row.type_label, amount: String(cents(row.amount)), currency });
    const set = perCurrency.get(currency) ?? { sum: { in: 0, out: 0, made: 0 }, counted: { in: 0, out: 0, made: 0 } };
    set.sum[row.figure] += row.amount;
    set.counted[row.figure] += 1;
    perCurrency.set(currency, set);
  }
  for (const figure of MONEY_FIGURES) records[figure].sort((a, b) => Number(b.amount) - Number(a.amount) || a.name.localeCompare(b.name));
  // A to Z, amounts with no named currency last.
  const currencies = [...perCurrency.keys()].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  return {
    records,
    currencies,
    by_currency: currencies.map((currency) => {
      const set = perCurrency.get(currency)!;
      return {
        currency,
        in: String(cents(set.sum.in)),
        out: String(cents(set.sum.out)),
        made: String(cents(set.sum.made)),
        net: String(cents(set.sum.in - set.sum.out - set.sum.made)),
        counted: set.counted,
      };
    }),
    in: String(cents(sum.in)),
    out: String(cents(sum.out)),
    made: String(cents(sum.made)),
    net: String(cents(sum.in - sum.out - sum.made)),
    counted,
    sources,
    left_out: { count: left.length, amount: String(cents(leftAmount)), records: left },
  };
}

/** Has this receipt put its stock in? Its status is one of the values that post (Received). */
export function receiptHasPosted(posting: { status_field: string; post_values: string[] }, receipt: { status?: string; data?: Record<string, unknown> }): boolean {
  const status = String(receipt.data?.[posting.status_field] ?? receipt.status ?? "").trim().toLowerCase();
  return posting.post_values.some((value) => value.trim().toLowerCase() === status);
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
    const whenEmpty = defaultCurrencyOf(money, listAllFieldDefinitions(object));
    for (const r of await load(type.api_name)) {
      if (r.id === id) continue;
      const names = naming.some((f) =>
        f.data_type === "multi_lookup" ? parseIdList(String(r.data?.[f.api_name] ?? "")).includes(id) : String(r.data?.[f.api_name] ?? "").trim() === id,
      );
      if (!names) continue;
      const figure = figureOf(money, r.data);
      if (!figure) continue;
      rows.push({ id: r.id, name: nameOf(r), type_label: type.label, figure, amount: amountOf(money, r.data), currency: currencyOf(money, r.data, whenEmpty) });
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
      const posting = type.stock_posting;
      for (const r of await load(type.api_name)) {
        if (!receiptHasPosted(posting, r)) continue;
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
