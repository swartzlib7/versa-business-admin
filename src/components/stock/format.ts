/** Stock figures on screen (1.0.29): quantities with separators, money in dollars (unit costs under $1 to 3 places). */
export function fmtQty(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 3 });
}

export function fmtMoney(n: number): string {
  const sign = n < 0 ? "−" : "";
  return sign + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtUnitCost(n: number): string {
  if (Math.abs(n) > 0 && Math.abs(n) < 1) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 4 });
  return fmtMoney(n);
}

export const FLAG_LABEL: Record<string, string> = {
  below_zero: "Below zero",
  low: "Low",
  no_cost: "No cost yet",
  check_cost: "Check cost",
};

export const FLAG_CLASS: Record<string, string> = {
  below_zero: "bg-red-500/15 text-red-700 dark:text-red-300",
  low: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  no_cost: "bg-muted text-muted-foreground",
  check_cost: "bg-muted text-muted-foreground",
};
