/**
 * The stock ledger (1.0.29, state_stock.md §4–§6). Postgres only: tables stock_movement,
 * stock_level and stock_cost (migration 0025).
 *
 * A record type with `stock_posting` moves stock when its status reaches a posting value. After
 * every save (pipeline afterRecordWrite) `syncStockPosting` brings the ledger in line with the
 * record, in one transaction:
 *   posted and no live movements   → write its movements
 *   not posted and live movements  → write their reversals
 *   otherwise                      → nothing (a posted record's lines are locked: posting.ts)
 * "Live" = a movement of the record not reversed yet. So a failed post is retried by the next save,
 * and a record is never posted twice. Every writer locks the products' stock_cost rows (in id
 * order) before touching stock_level, so counts read a level nobody else is changing.
 *
 * 1.0.30: `lenient` rules (Shipments) post only their lines with a stocked product and a quantity
 * above 0. A record listed in stock_posting_skip (migration 0026: shipments shipped before stock
 * was kept) never posts.
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { isPostgresDataSource } from "@/lib/db/data-source";
import { listFieldDefinitions } from "@/lib/fixtures/catalog";
import { getRecordType, type StockPosting } from "@/lib/fixtures/record-types";
import type { RecordInstance } from "@/lib/fixtures/record-instances";
import { foldRecordTypeApiName } from "@/lib/catalog/name-aliases";
import { lineGroupKey, mainGroupKey } from "@/lib/records/line-groups";
import { applyIn, applyOut, reverseIn, reverseOut, roundCost, roundQty, EMPTY_COST, type CostState } from "@/lib/stock/cost";

type Tx = { execute: (query: ReturnType<typeof sql>) => Promise<unknown> };
type Row = Record<string, unknown>;

const rowsOf = (result: unknown): Row[] =>
  Array.isArray(result) ? (result as Row[]) : ((result as { rows?: Row[] })?.rows ?? []);
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => {
  const n = Number(text(v).replace(/,/g, ""));
  return text(v) !== "" && Number.isFinite(n) ? n : 0;
};

export function stockPostingOf(typeApiName: string): StockPosting | undefined {
  return getRecordType(foldRecordTypeApiName(typeApiName))?.stock_posting;
}

/** The record's status as the posting rule reads it. */
export function postingStatus(cfg: StockPosting, record: { status?: string; data?: Record<string, unknown> | null }): string {
  const fromData = text(record.data?.[cfg.status_field]);
  return fromData || (cfg.status_field === "status" ? text(record.status) : "");
}

export function isPostedStatus(cfg: StockPosting, status: string): boolean {
  return cfg.post_values.includes(status);
}

/** A line's quantity in the stock unit; 1.0.32: the rule's fallback field when that is empty. */
export function lineQty(cfg: StockPosting, data: Record<string, unknown> | null | undefined): number {
  const own = text(data?.[cfg.qty_field]);
  if (own !== "" || !cfg.qty_fallback_field) return num(own);
  return num(data?.[cfg.qty_fallback_field]);
}

/** The record's stock lines (the posting rule's group). */
export function stockLines<L extends { line_group?: string | null; data?: Record<string, unknown> | null }>(
  typeApiName: string,
  cfg: StockPosting,
  lines: L[],
): L[] {
  const object = getRecordType(foldRecordTypeApiName(typeApiName))?.object_api_name || typeApiName;
  const main = mainGroupKey(listFieldDefinitions(object));
  const want = cfg.line_group || main;
  return lines.filter((l) => lineGroupKey({ line_group: l.line_group ?? undefined }, main) === want);
}

// ── Locked cost state ───────────────────────────────────────────────────────

async function lockCosts(tx: Tx, productIds: string[]): Promise<Map<string, CostState>> {
  const out = new Map<string, CostState>();
  for (const id of [...new Set(productIds)].sort()) {
    await tx.execute(sql`INSERT INTO stock_cost (product_id) VALUES (${id}) ON CONFLICT DO NOTHING`);
    const row = rowsOf(await tx.execute(sql`SELECT qty, avg_cost, has_cost, check_cost FROM stock_cost WHERE product_id = ${id} FOR UPDATE`))[0];
    out.set(id, row ? { qty: num(row.qty), avg: num(row.avg_cost), hasCost: row.has_cost === true, check: row.check_cost === true } : { ...EMPTY_COST });
  }
  return out;
}

async function saveCosts(tx: Tx, costs: Map<string, CostState>): Promise<void> {
  for (const [id, s] of costs) {
    await tx.execute(sql`
      UPDATE stock_cost SET qty = ${roundQty(s.qty)}, avg_cost = ${roundCost(s.avg)}, has_cost = ${s.hasCost},
        check_cost = ${s.check}, updated_at = now()
      WHERE product_id = ${id}`);
  }
}

async function levelOf(tx: Tx, productId: string, locationId: string): Promise<number> {
  const row = rowsOf(await tx.execute(sql`SELECT qty FROM stock_level WHERE product_id = ${productId} AND location_id = ${locationId}`))[0];
  return row ? num(row.qty) : 0;
}

type Movement = {
  product: string;
  location: string;
  qty: number;
  unitCost: number;
  costUnknown: boolean;
  kind: string;
  lineId?: string;
  reverses?: string;
};

async function writeMovement(tx: Tx, m: Movement, source: { id: string; type: string }, by: string | null): Promise<void> {
  const qty = roundQty(m.qty);
  const unitCost = roundCost(m.unitCost);
  await tx.execute(sql`
    INSERT INTO stock_movement (product_id, location_id, qty, unit_cost, value, cost_unknown, kind,
      source_record_id, source_type, source_line_id, reverses_id, posted_by)
    VALUES (${m.product}, ${m.location}, ${qty}, ${unitCost}, ${roundQty(qty * unitCost)}, ${m.costUnknown}, ${m.kind},
      ${source.id}, ${source.type}, ${m.lineId ?? null}, ${m.reverses ?? null}, ${by})`);
  if (qty !== 0) {
    await tx.execute(sql`
      INSERT INTO stock_level (product_id, location_id, qty) VALUES (${m.product}, ${m.location}, ${qty})
      ON CONFLICT (product_id, location_id) DO UPDATE SET qty = stock_level.qty + EXCLUDED.qty, updated_at = now()`);
  }
}

// ── Posting ─────────────────────────────────────────────────────────────────

async function liveMovements(tx: Tx, sourceId: string): Promise<Row[]> {
  return rowsOf(
    await tx.execute(sql`
      SELECT m.id, m.product_id, m.location_id, m.qty, m.unit_cost FROM stock_movement m
      WHERE m.source_record_id = ${sourceId} AND m.kind <> 'reversal'
        AND NOT EXISTS (SELECT 1 FROM stock_movement r WHERE r.reverses_id = m.id)
      ORDER BY m.posted_at DESC, m.id DESC`),
  );
}

/** Movements of a record still in stock (not reversed). Used to refuse deleting a posted record. */
export async function liveMovementCount(sourceId: string): Promise<number> {
  if (!isPostgresDataSource()) return 0;
  return (await liveMovements(getDb() as unknown as Tx, sourceId)).length;
}

const KIND_OF: Record<StockPosting["kind"], string> = { receipt: "receipt", count: "count", out: "out", move: "move", run: "run" };

/** 1.0.30: is this record on the never-post list (stock_posting_skip)? */
export async function isPostingSkipped(recordId: string): Promise<boolean> {
  if (!isPostgresDataSource() || !recordId) return false;
  const db = getDb() as unknown as Tx;
  try {
    return rowsOf(await db.execute(sql`SELECT 1 FROM stock_posting_skip WHERE record_id = ${recordId} LIMIT 1`)).length > 0;
  } catch {
    // The table comes with migration 0026; until it has run nothing posts for these records anyway.
    return false;
  }
}

/** Stock is kept for Kind = Product (or no Kind), not for services, subscriptions or expenses. */
export function isStockedKind(kind: unknown): boolean {
  const k = text(kind);
  return k === "" || k === "product";
}

/**
 * 1.0.30: the lines of a `lenient` rule that move stock: a stocked product and a quantity above 0.
 * Other rules: every line with a product (the save already checked them).
 */
export async function postingLines<L extends { id?: string; line_group?: string | null; data?: Record<string, unknown> | null }>(
  typeApiName: string,
  cfg: StockPosting,
  all: L[],
): Promise<L[]> {
  const lines = stockLines(typeApiName, cfg, all).filter((l) => text(l.data?.[cfg.product_field]));
  if (!cfg.lenient) return lines;
  const { adapter } = await import("@/lib/data/adapter");
  const stocked = new Map<string, boolean>();
  const out: L[] = [];
  for (const l of lines) {
    if (!(lineQty(cfg, l.data) > 0)) continue;
    const id = text(l.data?.[cfg.product_field]);
    if (!stocked.has(id)) {
      const product = adapter.getRecord ? await adapter.getRecord(id) : null;
      stocked.set(id, !!product && isStockedKind(product.data?.product_kind));
    }
    if (stocked.get(id)) out.push(l);
  }
  return out;
}

/** Bring the ledger in line with a saved record (module comment). Throws on a database error. */
export async function syncStockPosting(record: RecordInstance, by: string | null = null): Promise<{ posted: number; reversed: number }> {
  const cfg = stockPostingOf(record.type_api_name);
  if (!cfg || !isPostgresDataSource()) return { posted: 0, reversed: 0 };
  const posted = isPostedStatus(cfg, postingStatus(cfg, record));
  const source = { id: record.id, type: foldRecordTypeApiName(record.type_api_name) };
  const candidates = posted ? await postingLines(record.type_api_name, cfg, record.lines ?? []) : [];
  return getDb().transaction(async (raw) => {
    const tx = raw as unknown as Tx;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"stock:" + record.id}))`);
    if (rowsOf(await tx.execute(sql`SELECT 1 FROM stock_posting_skip WHERE record_id = ${record.id} LIMIT 1`)).length) {
      return { posted: 0, reversed: 0 };
    }
    const live = await liveMovements(tx, record.id);
    if (!posted && live.length) {
      const costs = await lockCosts(tx, live.map((m) => text(m.product_id)));
      for (const m of live) {
        const product = text(m.product_id);
        const qty = num(m.qty);
        const cost = num(m.unit_cost);
        const s = costs.get(product)!;
        costs.set(product, qty > 0 ? reverseIn(s, qty, cost) : qty < 0 ? reverseOut(s, -qty, cost) : s);
        await writeMovement(tx, { product, location: text(m.location_id), qty: -qty, unitCost: cost, costUnknown: false, kind: "reversal", reverses: text(m.id) }, source, by);
      }
      await saveCosts(tx, costs);
      return { posted: 0, reversed: live.length };
    }
    if (!posted || live.length) return { posted: 0, reversed: 0 };

    const location = text(record.data?.[cfg.location_field]);
    const toLocation = cfg.to_location_field ? text(record.data?.[cfg.to_location_field]) : "";
    const lines = candidates;
    // 1.0.31: a production run puts its product in; it may have no materials at all.
    const runProduct = cfg.kind === "run" && cfg.output ? text(record.data?.[cfg.output.product_field]) : "";
    const runMade = cfg.kind === "run" && cfg.output ? num(record.data?.[cfg.output.qty_field]) : 0;
    if (!location || (cfg.kind === "run" ? !runProduct || !(runMade > 0) : !lines.length)) return { posted: 0, reversed: 0 };
    const costs = await lockCosts(tx, [...lines.map((l) => text(l.data[cfg.product_field])), ...(runProduct ? [runProduct] : [])]);
    const kind = KIND_OF[cfg.kind];
    let count = 0;

    if (cfg.kind === "count") {
      // One movement per product: what was counted (all its lines) less what VBA has on hand.
      const counted = new Map<string, { qty: number; cost: number; lineId: string }>();
      for (const l of lines) {
        const p = text(l.data[cfg.product_field]);
        const prev = counted.get(p);
        const cost = cfg.unit_cost_field ? num(l.data[cfg.unit_cost_field]) : 0;
        counted.set(p, { qty: (prev?.qty ?? 0) + num(l.data[cfg.qty_field]), cost: prev?.cost || cost, lineId: prev?.lineId ?? l.id });
      }
      for (const [product, c] of counted) {
        const diff = roundQty(c.qty - (await levelOf(tx, product, location)));
        const s = costs.get(product)!;
        let unitCost = s.avg;
        let unknown = !s.hasCost;
        if (diff > 0) {
          if (!s.hasCost && c.cost > 0) {
            unitCost = c.cost;
            unknown = false;
          }
          costs.set(product, applyIn(s, diff, unitCost, !unknown));
        } else if (diff < 0) costs.set(product, applyOut(s, -diff).state);
        await writeMovement(tx, { product, location, qty: diff, unitCost, costUnknown: unknown, kind, lineId: c.lineId }, source, by);
        count++;
      }
    } else if (cfg.kind === "run") {
      // Materials out at average; what was made comes in at (materials + extra costs) ÷ quantity.
      let materials = 0;
      let anyCost = false;
      for (const l of lines) {
        const product = text(l.data[cfg.product_field]);
        const qty = num(l.data[cfg.qty_field]);
        if (!(qty > 0)) continue;
        const s = costs.get(product)!;
        const out = applyOut(s, qty);
        costs.set(product, out.state);
        materials += qty * out.unitCost;
        if (s.hasCost) anyCost = true;
        await writeMovement(tx, { product, location, qty: -qty, unitCost: out.unitCost, costUnknown: !s.hasCost, kind: "run_out", lineId: l.id }, source, by);
        count++;
      }
      const extra = cfg.output?.extra_costs_field ? num(record.data?.[cfg.output.extra_costs_field]) : 0;
      const s = costs.get(runProduct)!;
      const known = anyCost || extra > 0;
      // No cost at all (no materials with a cost, no extra costs): it comes in at its own average.
      const unitCost = known ? (materials + extra) / runMade : s.avg;
      costs.set(runProduct, applyIn(s, runMade, unitCost, known || s.hasCost));
      await writeMovement(tx, { product: runProduct, location, qty: runMade, unitCost, costUnknown: !(known || s.hasCost), kind: "run_in" }, source, by);
      count++;
    } else {
      for (const l of lines) {
        const product = text(l.data[cfg.product_field]);
        const qty = lineQty(cfg, l.data);
        if (qty === 0) continue;
        const s = costs.get(product)!;
        if (cfg.kind === "receipt") {
          const value = cfg.value_field ? text(l.data[cfg.value_field]) : "";
          const known = value !== "";
          const unitCost = known ? num(value) / qty : s.avg;
          costs.set(product, applyIn(s, qty, unitCost, known || s.hasCost));
          await writeMovement(tx, { product, location, qty, unitCost, costUnknown: !(known || s.hasCost), kind, lineId: l.id }, source, by);
        } else {
          const out = applyOut(s, qty);
          let next = out.state;
          await writeMovement(tx, { product, location, qty: -qty, unitCost: out.unitCost, costUnknown: !s.hasCost, kind: cfg.kind === "move" ? "move_out" : kind, lineId: l.id }, source, by);
          if (cfg.kind === "move" && toLocation) {
            next = applyIn(next, qty, out.unitCost, s.hasCost);
            await writeMovement(tx, { product, location: toLocation, qty, unitCost: out.unitCost, costUnknown: !s.hasCost, kind: "move_in", lineId: l.id }, source, by);
          }
          costs.set(product, next);
        }
        count++;
      }
    }
    await saveCosts(tx, costs);
    return { posted: count, reversed: 0 };
  });
}

// ── Reading ─────────────────────────────────────────────────────────────────

export type LevelRow = { product_id: string; location_id: string; qty: number };
export type CostRow = { product_id: string; qty: number; avg_cost: number; has_cost: boolean; check_cost: boolean };

/** On hand per product per Location (optionally one product or one Location). */
export async function readLevels(filter: { product?: string; location?: string } = {}): Promise<LevelRow[]> {
  if (!isPostgresDataSource()) return [];
  const db = getDb() as unknown as Tx;
  const rows = rowsOf(
    await db.execute(sql`
      SELECT product_id, location_id, qty FROM stock_level
      WHERE (${filter.product ?? ""} = '' OR product_id = ${filter.product ?? ""})
        AND (${filter.location ?? ""} = '' OR location_id = ${filter.location ?? ""})`),
  );
  return rows.map((r) => ({ product_id: text(r.product_id), location_id: text(r.location_id), qty: num(r.qty) }));
}

export async function readCosts(product?: string): Promise<Map<string, CostRow>> {
  const out = new Map<string, CostRow>();
  if (!isPostgresDataSource()) return out;
  const db = getDb() as unknown as Tx;
  const rows = rowsOf(
    await db.execute(sql`SELECT product_id, qty, avg_cost, has_cost, check_cost FROM stock_cost WHERE (${product ?? ""} = '' OR product_id = ${product ?? ""})`),
  );
  for (const r of rows) {
    out.set(text(r.product_id), { product_id: text(r.product_id), qty: num(r.qty), avg_cost: num(r.avg_cost), has_cost: r.has_cost === true, check_cost: r.check_cost === true });
  }
  return out;
}

export type MovementRow = {
  id: string;
  product_id: string;
  location_id: string;
  qty: number;
  unit_cost: number;
  value: number;
  cost_unknown: boolean;
  kind: string;
  source_record_id: string;
  source_type: string;
  source_line_id: string;
  reverses_id: string;
  posted_at: string;
  posted_by: string;
};

export async function readMovements(filter: {
  product?: string;
  location?: string;
  source?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}): Promise<MovementRow[]> {
  if (!isPostgresDataSource()) return [];
  const db = getDb() as unknown as Tx;
  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 1000);
  const offset = Math.max(filter.offset ?? 0, 0);
  const rows = rowsOf(
    await db.execute(sql`
      SELECT * FROM stock_movement
      WHERE (${filter.product ?? ""} = '' OR product_id = ${filter.product ?? ""})
        AND (${filter.location ?? ""} = '' OR location_id = ${filter.location ?? ""})
        AND (${filter.source ?? ""} = '' OR source_record_id = ${filter.source ?? ""})
        AND (${filter.from ?? ""} = '' OR posted_at >= NULLIF(${filter.from ?? ""}, '')::date)
        AND (${filter.to ?? ""} = '' OR posted_at < NULLIF(${filter.to ?? ""}, '')::date + 1)
      ORDER BY posted_at DESC, id DESC
      LIMIT ${limit} OFFSET ${offset}`),
  );
  return rows.map((r) => ({
    id: text(r.id),
    product_id: text(r.product_id),
    location_id: text(r.location_id),
    qty: num(r.qty),
    unit_cost: num(r.unit_cost),
    value: num(r.value),
    cost_unknown: r.cost_unknown === true,
    kind: text(r.kind),
    source_record_id: text(r.source_record_id),
    source_type: text(r.source_type),
    source_line_id: text(r.source_line_id),
    reverses_id: text(r.reverses_id),
    posted_at: r.posted_at instanceof Date ? r.posted_at.toISOString() : text(r.posted_at),
    posted_by: text(r.posted_by),
  }));
}

/** Has this product ever moved? (Its stock unit can't change once it has.) */
export async function productHasMovements(productId: string): Promise<boolean> {
  if (!isPostgresDataSource()) return false;
  const db = getDb() as unknown as Tx;
  return rowsOf(await db.execute(sql`SELECT 1 FROM stock_movement WHERE product_id = ${productId} LIMIT 1`)).length > 0;
}

/** Stock on hand (not zero) at a Location. */
export async function locationHasStock(locationId: string): Promise<boolean> {
  if (!isPostgresDataSource()) return false;
  const db = getDb() as unknown as Tx;
  return rowsOf(await db.execute(sql`SELECT 1 FROM stock_level WHERE location_id = ${locationId} AND qty <> 0 LIMIT 1`)).length > 0;
}
