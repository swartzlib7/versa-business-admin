/** Compare two release numbers ("1.0.36", "0.7"): negative when a is older, 0 when equal. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.split(/[.\-]/).map((p) => Number.parseInt(p, 10) || 0);
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
