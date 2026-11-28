/**
 * Average cost (1.0.29, state_stock.md §5). Pure: the ledger (ledger.ts) reads a product's state
 * under its lock, applies a movement here, and writes the result back.
 *
 * Per product over all Locations; quantities in the product's stock unit.
 * - In with a cost: new average = (qty × average + in qty × in cost) ÷ (qty + in qty). When the qty
 *   on hand is zero or below, the average becomes the in cost.
 * - Out: at the average at that moment; the average does not change.
 * - Reversing an in: its value comes back out; if that would leave a negative average with stock
 *   still on hand, the average is 0 and "Check cost" is set.
 * - Reversing an out: back in at the cost it went out at.
 */
export type CostState = { qty: number; avg: number; hasCost: boolean; check: boolean };

export const EMPTY_COST: CostState = { qty: 0, avg: 0, hasCost: false, check: false };

/** Quantities to 6 places, costs to 8: what the ledger columns hold. */
export const roundQty = (n: number) => Math.round(n * 1e6) / 1e6;
export const roundCost = (n: number) => Math.round(n * 1e8) / 1e8;

export function applyIn(s: CostState, qty: number, cost: number, costKnown: boolean): CostState {
  const avg = s.qty <= 0 ? cost : (s.qty * s.avg + qty * cost) / (s.qty + qty);
  return { qty: roundQty(s.qty + qty), avg: roundCost(avg), hasCost: s.hasCost || costKnown, check: s.check };
}

export function applyOut(s: CostState, qty: number): { state: CostState; unitCost: number } {
  return { state: { ...s, qty: roundQty(s.qty - qty) }, unitCost: s.avg };
}

export function reverseIn(s: CostState, qty: number, cost: number): CostState {
  const left = s.qty - qty;
  if (left <= 0) return { ...s, qty: roundQty(left) };
  const avg = (s.qty * s.avg - qty * cost) / left;
  if (avg < 0) return { ...s, qty: roundQty(left), avg: 0, check: true };
  return { ...s, qty: roundQty(left), avg: roundCost(avg) };
}

export function reverseOut(s: CostState, qty: number, cost: number): CostState {
  return applyIn(s, qty, cost, s.hasCost);
}
