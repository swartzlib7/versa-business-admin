"use client";

/**
 * A Unit field tied to a product (1.0.31, state_stock.md §7; open item OI-5): it offers only that
 * product's units — its stock unit and its Units lines — and changes when the product changes.
 * Empty means the stock unit. With no product chosen it offers every unit, as a plain picklist.
 */
import { useEffect, useState } from "react";

type Units = { stock: string; units: string[] };
const cache = new Map<string, Promise<Units | null>>();

function loadUnits(productId: string): Promise<Units | null> {
  if (!cache.has(productId)) {
    cache.set(
      productId,
      fetch(`/api/stock/products/${productId}?part=units`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          const p = json?.data?.product;
          return p ? { stock: String(p.stock_unit ?? ""), units: (p.units ?? []).map((u: { unit: string }) => u.unit) } : null;
        })
        .catch(() => null),
    );
    // A product's units can change: ask again after a while.
    setTimeout(() => cache.delete(productId), 15000);
  }
  return cache.get(productId)!;
}

export function ProductUnitSelect({
  className,
  value,
  onChange,
  productId,
  options,
  optionLabels,
}: {
  className?: string;
  value: string;
  onChange: (value: string) => void;
  productId: string;
  options: string[];
  optionLabels?: string[];
}) {
  const [units, setUnits] = useState<Units | null>(null);
  useEffect(() => {
    let live = true;
    if (!productId) return;
    void loadUnits(productId).then((u) => {
      if (live) setUnits(u);
    });
    return () => {
      live = false;
    };
  }, [productId]);
  const own = productId ? units : null;
  const label = (unit: string) => optionLabels?.[options.indexOf(unit)] ?? unit;
  // Another product was chosen and it doesn't come in this unit: back to its stock unit.
  useEffect(() => {
    if (own && value && value !== own.stock && !own.units.includes(value)) onChange("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, value]);
  if (!own) {
    return (
      <select className={className} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {label(o)}
          </option>
        ))}
      </select>
    );
  }
  const others = own.units.filter((u) => u !== own.stock).sort((a, b) => label(a).localeCompare(label(b)));
  return (
    <select className={className} value={value === own.stock ? "" : value} onChange={(e) => onChange(e.target.value)} data-product-units>
      <option value="">{label(own.stock)} (stock unit)</option>
      {others.map((u) => (
        <option key={u} value={u}>
          {label(u)}
        </option>
      ))}
    </select>
  );
}
