/**
 * Record type properties a Custom Record type can set (1.0.30, state_stock.md §10): more tables of
 * lines (`line_groups`), moving stock (`stock_posting`) and a ready statistics feed
 * (`statistic_feed`). Built-in types take theirs from the release (a new catalog seed pack puts the
 * release's values back), so changing them here is refused: SYSTEM_TYPE_PROPERTY.
 *
 * Pure checks against the type's fields; `PATCH /api/catalog/record-types/<name>` calls them.
 */
import type { FieldDefinition } from "@/lib/fixtures/catalog";
import type { RecordTypeDefinition, StatisticFeed, StockPosting } from "@/lib/fixtures/record-types";
import { mainGroupKey } from "@/lib/records/line-groups";

export type TypeProperties = {
  line_groups?: Array<{ key: string; label: string }> | null;
  stock_posting?: StockPosting | null;
  statistic_feed?: StatisticFeed | null;
};

type Problem = { code: string; message: string };
type Cleaned = { ok: true; value: TypeProperties } | ({ ok: false } & Problem);

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
// `run` (production runs) comes with the release: its output fields are not set here.
const KINDS = ["receipt", "count", "out", "move"] as const;

export const TYPE_PROPERTY_KEYS = ["line_groups", "stock_posting", "statistic_feed"] as const;

/** Check and tidy the properties sent. `undefined` = not sent; `null` (or an empty list) = clear. */
export function cleanTypeProperties(type: RecordTypeDefinition, fields: FieldDefinition[], body: Record<string, unknown>): Cleaned {
  const sent = TYPE_PROPERTY_KEYS.filter((k) => body[k] !== undefined);
  const out: TypeProperties = {};
  if (!sent.length) return { ok: true, value: out };
  if (type.is_system) {
    return {
      ok: false,
      code: "SYSTEM_TYPE_PROPERTY",
      message: `${type.label} is a built-in type: its ${sent.join(", ")} come with the release and can't be changed. Make a Custom Record type to set your own.`,
    };
  }
  if (type.structure !== "header_lines" && (body.line_groups || body.stock_posting)) {
    return { ok: false, code: "INVALID_TYPE_PROPERTY", message: "Lines tables and stock posting need a Header and lines type." };
  }
  const live = fields.filter((f) => f.active !== false);
  const header = new Map(live.filter((f) => f.zone_role !== "list").map((f) => [f.api_name, f]));
  const lines = new Map(live.filter((f) => f.zone_role === "list").map((f) => [f.api_name, f]));

  if (body.line_groups !== undefined) {
    const raw = Array.isArray(body.line_groups) ? body.line_groups : [];
    const main = mainGroupKey(live);
    const seen = new Set<string>();
    const groups: Array<{ key: string; label: string }> = [];
    for (const g of raw as Array<Record<string, unknown>>) {
      const key = text(g?.key);
      const label = text(g?.label);
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(key)) return bad("INVALID_LINE_GROUPS", `A lines table key must be lower-case letters, digits and _ (e.g. "payments"): "${key}".`);
      if (!label) return bad("INVALID_LINE_GROUPS", `Lines table "${key}" needs a label.`);
      if (key === main || key === "default") return bad("INVALID_LINE_GROUPS", `"${key}" is the main lines table already.`);
      if (seen.has(key)) return bad("INVALID_LINE_GROUPS", `Lines table "${key}" is listed twice.`);
      seen.add(key);
      groups.push({ key, label });
    }
    const used = live.filter((f) => text(f.line_group) && !seen.has(text(f.line_group)));
    if (used.length) {
      return bad("LINE_GROUP_IN_USE", `Lines table "${text(used[0].line_group)}" still has fields (${used.map((f) => f.label).slice(0, 4).join(", ")}). Move them to another table or retire them first.`);
    }
    out.line_groups = groups.length ? groups : null;
  }

  if (body.stock_posting !== undefined) {
    const r = body.stock_posting as Record<string, unknown> | null;
    if (!r || !text(r.kind)) out.stock_posting = null;
    else {
      const kind = text(r.kind) as (typeof KINDS)[number];
      if (!KINDS.includes(kind)) return bad("INVALID_STOCK_POSTING", `Stock posting kind must be one of: ${KINDS.join(", ")}.`);
      const values = (Array.isArray(r.post_values) ? r.post_values : text(r.post_values).split(",")).map(text).filter(Boolean);
      const cfg: StockPosting = {
        kind,
        status_field: text(r.status_field) || "status",
        post_values: values,
        location_field: text(r.location_field),
        product_field: text(r.product_field),
        qty_field: text(r.qty_field),
      };
      for (const [k, v] of Object.entries({
        to_location_field: text(r.to_location_field),
        value_field: text(r.value_field),
        unit_cost_field: text(r.unit_cost_field),
        on_hand_field: text(r.on_hand_field),
        line_group: text(r.line_group),
      })) if (v) (cfg as unknown as Record<string, string>)[k] = v;
      if (r.lenient === true || text(r.lenient) === "true") cfg.lenient = true;
      const need = (name: string, map: Map<string, FieldDefinition>, what: string, types?: string[]): Problem | null => {
        const f = map.get(name);
        if (!name) return { code: "INVALID_STOCK_POSTING", message: `Stock posting needs ${what}.` };
        if (!f) return { code: "INVALID_STOCK_POSTING", message: `Stock posting: no ${map === header ? "header" : "lines"} field "${name}" (${what}).` };
        if (types && !types.includes(f.data_type)) return { code: "INVALID_STOCK_POSTING", message: `Stock posting: "${name}" (${what}) must be ${types.join(" or ")}.` };
        return null;
      };
      const numeric = ["number", "currency", "formula", "summary"];
      const checks: Array<Problem | null> = [
        need(cfg.status_field, header, "the Status field", ["picklist", "text"]),
        values.length ? null : { code: "INVALID_STOCK_POSTING", message: "Stock posting needs the Status value (or values) that post." },
        need(cfg.location_field, header, kind === "move" ? "the From Location" : "the Location", ["lookup"]),
        kind === "move" ? need(text(cfg.to_location_field), header, "the To Location", ["lookup"]) : null,
        need(cfg.product_field, lines, "the Product on a line", ["lookup"]),
        need(cfg.qty_field, lines, "the Quantity on a line", numeric),
        cfg.value_field ? need(cfg.value_field, lines, "the line's cost", numeric) : null,
        cfg.unit_cost_field ? need(cfg.unit_cost_field, lines, "the cost per stock unit", numeric) : null,
        cfg.on_hand_field ? need(cfg.on_hand_field, lines, "On hand", ["number"]) : null,
      ];
      const problem = checks.find(Boolean);
      if (problem) return { ok: false, ...problem };
      for (const f of [cfg.location_field, cfg.to_location_field].filter(Boolean) as string[]) {
        if (header.get(f)?.lookup_object_api_name !== "location") return bad("INVALID_STOCK_POSTING", `Stock posting: "${f}" must be a lookup to Locations.`);
      }
      if (lines.get(cfg.product_field)?.lookup_object_api_name !== "production_product") return bad("INVALID_STOCK_POSTING", `Stock posting: "${cfg.product_field}" must be a lookup to Products.`);
      out.stock_posting = cfg;
    }
  }

  if (body.statistic_feed !== undefined) {
    const r = body.statistic_feed as Record<string, unknown> | null;
    if (!r || !text(r.date_field)) out.statistic_feed = null;
    else {
      const readFrom = text(r.read_from) === "records" ? "records" : "lines";
      const feed: StatisticFeed = { read_from: readFrom, date_field: text(r.date_field), value_field: text(r.value_field) };
      // Date and filter may be the record's own fields when reading lines (1.0.25).
      const any = new Map([...header, ...lines]);
      const dateField = (readFrom === "records" ? header : any).get(feed.date_field);
      if (!dateField || !["date", "datetime"].includes(dateField.data_type)) return bad("INVALID_STATISTIC_FEED", `Statistics feed: "${feed.date_field}" must be a Date field of this type.`);
      const valueFields = readFrom === "records" ? header : lines;
      if (feed.value_field && !valueFields.has(feed.value_field)) return bad("INVALID_STATISTIC_FEED", `Statistics feed: no ${readFrom === "records" ? "header" : "lines"} field "${feed.value_field}" to add up. Leave it empty to count.`);
      const filterField = text(r.filter_field);
      if (filterField) {
        if (!any.has(filterField)) return bad("INVALID_STATISTIC_FEED", `Statistics feed: no field "${filterField}" to filter on.`);
        feed.filter_field = filterField;
        feed.filter_value = text(r.filter_value);
      }
      out.statistic_feed = feed;
    }
  }
  return { ok: true, value: out };
}

function bad(code: string, message: string): { ok: false } & Problem {
  return { ok: false, code, message };
}
