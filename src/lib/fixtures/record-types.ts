/**
 * I5.6.32c — Record types for Records Editor (Stephen-approved naming).
 * Types drive named tabs under parent elements; baked-ins stay first-class.
 * Fixture-local types are overlaid by the durable catalog store.
 */

import { cascadeDeleteObjectForRecordType } from '@/lib/fixtures/catalog';
import { deleteInstance, listInstances } from '@/lib/fixtures/record-instances';
import { deleteLayoutConfig } from '@/lib/catalog/layout-storage';
import { validateTenantApiName } from '@/lib/catalog/custom-namespace';
import { isRemovedRecordType } from '@/lib/catalog/removed';
import { namesValue, renameInSlot, swapNamedValue } from '@/lib/catalog/value-rules';

export type RecordStructure = 'list' | 'header' | 'header_lines';
export type ParentKind = 'faculty' | 'collaboration' | 'environment' | 'baked_in';

export interface RecordTypeDefinition {
  id: string;
  api_name: string;
  label: string;
  description: string;
  parent_kind: ParentKind;
  parent_api_name: string;
  structure: RecordStructure;
  show_as_tab: boolean;
  sort_order: number;
  active: boolean;
  is_system: boolean;
  object_api_name: string;
  /**
   * 1.0.55 (OI-30): on a type that ships with VBA, the attributes this install changed away from
   * the release's (`KEPT_TYPE_ATTRIBUTES`). A new release puts the type back to its own, except
   * these: a tab turned off stays off, a new label stays. Everything else follows the release.
   */
  edited?: string[];
  /**
   * 1.0.26: what a statistic fed from this type reads when its Date and Value fields are left
   * empty (Shipments: units shipped by Ship date, Shipped or Delivered only).
   */
  statistic_feed?: StatisticFeed;
  /**
   * 1.0.29: more tables of lines on one record besides the main lines (line-groups.ts), e.g. a
   * Product's Units and Reorder Levels. Their fields carry `line_group: key`.
   */
  line_groups?: Array<{ key: string; label: string }>;
  /** 1.0.29: records of this type move stock when their status reaches a posting value (state_stock.md §6). */
  stock_posting?: StockPosting;
  /**
   * 1.0.30 (state_stock.md §10.4): buttons on an open record of this type. Each calls
   * `POST /api/records/<id>/<key>`.
   */
  actions?: RecordAction[];
  /** 1.0.46: the money a record of this type stands for (TypeMoney). */
  money?: TypeMoney;
  /**
   * 1.0.46: an open record of this type shows Money: In, Out, Made and Net of the records that
   * name it (records/money.ts). Projects ship with it.
   */
  shows_money?: boolean;
}

/**
 * 1.0.46 (state_payee_payments_project_costs.md §4.1): which header field is a record's amount, and
 * what the record counts as on a record that shows Money. Linked from totals `amount_field`, one
 * total per value of `kind_field`. `in`, `out`, `made`: the kind values that count in that figure
 * (commas), or "*" for every record of the type. A type that names none shows its totals in Linked
 * from and counts in no figure.
 */
export type TypeMoney = {
  amount_field: string;
  kind_field?: string;
  /**
   * 1.0.50 (OI-69): the header field that says which currency the amount is in. Amounts in
   * different currencies are never added together: Money and Linked from keep one set of
   * figures per currency. A type that names none has amounts in no named currency.
   */
  currency_field?: string;
  in?: string;
  out?: string;
  made?: string;
};
export const MONEY_FIGURES = ['in', 'out', 'made'] as const;
export type MoneyFigure = (typeof MONEY_FIGURES)[number];

/** 1.0.30: one condition on a header field. `value`: any of these (commas); empty = the field is empty. */
export type ActionCondition = { field: string; value: string; not?: boolean };

export type RecordAction = {
  /** The route segment: `POST /api/records/<id>/<key>`. For a `set` action, its own name. */
  key: string;
  label: string;
  /**
   * 1.0.32: a button that sets one header field (Mark received: Status = received), saved like any
   * edit. The only kind a Custom Record type can declare; it calls `POST /api/records/<id>/action`.
   */
  set?: { field: string; value: string };
  /** 1.0.32: shown but greyed out while any of these holds, with `disabled_hint` as the reason. */
  disabled_when?: ActionCondition[];
  disabled_hint?: string;
  busy_label?: string;
  hint?: string;
  /** Shown only while every condition holds. */
  when?: ActionCondition[];
  /**
   * After it worked: `open` the record it made on its own tab, `open_here` the record it made in
   * this list (a copy), or `reload` this record.
   */
  then: 'open' | 'open_here' | 'reload';
  /** Asked before it runs. */
  confirm?: string;
  /** Said after it worked. `{number}`: the made record's number; `{added}`: `meta.added`. */
  message?: string;
  /** Said when `meta.added` is 0. */
  message_none?: string;
};

/**
 * 1.0.29 (state_stock.md §6, §10.3). `receipt`: lines come in at their cost. `count`: lines set what
 * is on hand (the difference moves). `out`: lines go out at average cost. `move`: out of one
 * Location into another.
 */
export type StockPosting = {
  kind: 'receipt' | 'count' | 'out' | 'move' | 'run';
  /** Header field holding the status; posting values (any of them) post the record. */
  status_field: string;
  post_values: string[];
  /** Header lookup to a Location that holds stock (the From for a move). */
  location_field: string;
  /** Moves: the To Location. */
  to_location_field?: string;
  /** Lines: the product and the quantity in the product's stock unit. */
  product_field: string;
  qty_field: string;
  /** Receipts: the line's total cost (cost per stock unit = value ÷ quantity). Counts: cost per stock unit for stock added with no average yet. */
  value_field?: string;
  unit_cost_field?: string;
  /** Counts: a read-only line field the pipeline fills with what VBA has on hand while counting. */
  on_hand_field?: string;
  /** Lines group the stock lines are in (empty = the main lines). */
  line_group?: string;
  /**
   * 1.0.30: only lines with a stocked product and a quantity above 0 post; other lines (freight,
   * labour, a text-only line) are left alone, and a record with none of them posts nothing and
   * needs no stock Location (Shipments).
   */
  lenient?: boolean;
  /** 1.0.32: read when `qty_field` is empty on a line (lines saved before the type had units). */
  qty_fallback_field?: string;
  /**
   * 1.0.30 (decision 12): when a line goes out, the cost it went out at is written to the line it
   * came from, if that line has no cost yet (a shipment line → its invoice line's Unit cost).
   */
  cost_back?: { record_field: string; line_field: string; unit_cost_field: string };
  /**
   * 1.0.31, kind `run` (state_stock.md §6.2): the lines are materials that go out at average cost;
   * the header names what comes in. Its cost per stock unit is (materials + extra costs) ÷ quantity.
   * The cost fields are written by VBA: an estimate at today's averages while the run is open, the
   * posted figures once it is done.
   */
  output?: {
    product_field: string;
    /** Quantity made in the product's stock unit. */
    qty_field: string;
    extra_costs_field?: string;
    materials_cost_field?: string;
    total_cost_field?: string;
    unit_cost_field?: string;
    /** Lines: the material's cost. */
    line_cost_field?: string;
    /** Lines: the bill of materials' figure, and what staff type (in the line's unit). */
    line_planned_field?: string;
    line_used_field?: string;
    line_unit_field?: string;
  };
};

export type StatisticFeed = {
  read_from: 'lines' | 'records';
  date_field: string;
  value_field: string;
  filter_field?: string;
  filter_value?: string;
};

export const recordTypes: RecordTypeDefinition[] = [
  // I5.6.32 Slice 2.1 (#220): unspec faculty seed types removed.
  // Types are created via Records Editor; parents remain in listEditorParents.
  //
  // #218 Zone Pages Live Dynamic Records (COA-locked slice, 2026-08-30):
  // 6 system record types backing the baked-in zone listing tabs. is_system
  // rows are delete-protected in the Records Editor. show_as_tab now also
  // gates the baked zone tab (Gate 3). Seed true so core tabs stay visible.
  // Fields for these objects are seeded in catalog.ts facultyRecordFieldSeed.
  //
  // #185 Slice A (rev E §7.2, 2026-08-31): executive_project, executive_task,
  // production_product, production_service move list -> header_lines (each
  // instance = header + lines; rev A §4.2 line groups). executive_policy was
  // already header_lines. Vendor Integrations is a record type (with
  // Credentials and Exchange) — not org-attached record_line rows.
  {
    id: 'rt-executive_policy',
    api_name: 'executive_policy',
    label: 'Policies',
    description: 'Governing policies and executive directives for the organization.',
    parent_kind: 'faculty',
    parent_api_name: 'executive',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'executive_policy',
  },
  {
    id: 'rt-executive_project',
    api_name: 'executive_project',
    label: 'Projects',
    description: 'Strategic and delivery projects owned by Executive.',
    parent_kind: 'faculty',
    parent_api_name: 'executive',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'executive_project',
    // 1.0.46: a project shows what came in, what it cost and what is left.
    shows_money: true,
  },
  {
    id: 'rt-executive_hat',
    api_name: 'executive_hat',
    label: 'Hats',
    description: 'Write-ups of the purposes, know-how, and duties of each post, trained in on the people who hold it.',
    parent_kind: 'faculty',
    parent_api_name: 'executive',
    structure: 'list',
    show_as_tab: true,
    sort_order: 25,
    active: true,
    is_system: true,
    object_api_name: 'executive_hat',
  },
  {
    id: 'rt-production_product',
    api_name: 'production_product',
    label: 'Products',
    description: 'Goods the organization makes or sells.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 40,
    active: true,
    is_system: true,
    object_api_name: 'production_product',
    // 1.0.29 (state_stock.md §2): beside its variants, a product keeps its Units and Reorder Levels.
    line_groups: [
      { key: 'units', label: 'Units' },
      // 1.0.31: what one of this product is made of (state_stock.md §2).
      { key: 'materials', label: 'Bill of Materials' },
      { key: 'reorder', label: 'Reorder Levels' },
    ],
  },
  {
    id: 'rt-production_service',
    api_name: 'production_service',
    label: 'Services',
    description: 'Work the organization performs for others.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 50,
    active: true,
    is_system: true,
    object_api_name: 'production_service',
  },
  {
    // 1.0.27: print templates (state_printing.md). One per way a record type prints; the Print
    // menu offers them, the one whose Use when matches first. The maker screen is 1.0.28.
    // 1.0.34: no tab in Custom Records (it listed the same templates as raw fields, the layout as
    // JSON). Records Editor → Print Templates is the one place; Show as tab brings the tab back.
    id: 'rt-print_template',
    api_name: 'print_template',
    label: 'Print Templates',
    description: 'How records print: which record type, when a template is the one to use (Use when), paper, and the layout of header and footer bands and body blocks. Made and changed in Records Editor → Print Templates. Invoice, Estimate, Packing Slip, Production Run and Stock Receipt ship ready; archive one to stop offering it.',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'list',
    show_as_tab: false,
    sort_order: 50,
    active: true,
    is_system: true,
    object_api_name: 'print_template',
  },
  {
    // 1.0.26: what leaves in boxes, with the invoice it fills (state_shipments.md).
    id: 'rt-production_shipment',
    api_name: 'production_shipment',
    label: 'Shipments',
    description: 'What was packed and sent to a customer: one shipment per delivery, its lines the products in the boxes. Create one from an invoice; an invoice can ship in several parts.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 60,
    active: true,
    is_system: true,
    object_api_name: 'production_shipment',
    // 1.0.33: Units Shipped counts the product's stock unit ("1 box" of 10 counts 10); a line with no
    // stock-unit quantity (older lines, lines with no product) counts its typed Shipped.
    statistic_feed: { read_from: 'lines', date_field: 'ship_date', value_field: 'line_stock_qty', filter_field: 'status', filter_value: 'shipped, delivered' },
    // 1.0.30 (state_stock.md §6.5): Shipped or Delivered takes the stocked products out of Ship from.
    stock_posting: {
      kind: 'out', status_field: 'status', post_values: ['shipped', 'delivered'], location_field: 'ship_from_location_id',
      // 1.0.32: the quantity in the product's stock unit (the line's Unit × Shipped); older lines
      // have none, so the typed Shipped is used for them.
      product_field: 'line_product_id', qty_field: 'line_stock_qty', qty_fallback_field: 'line_qty_shipped', lenient: true,
      cost_back: { record_field: 'source_invoice_id', line_field: 'line_source_line_id', unit_cost_field: 'line_unit_cost' },
    },
    actions: [
      {
        key: 'lines-from-invoice', label: 'Take the lines from the invoice again', busy_label: 'Taking…', then: 'reload',
        hint: "Replace this shipment's lines with what its invoice still owes (after the invoice was corrected)",
        when: [{ field: 'status', value: 'draft, packed' }, { field: 'source_invoice_id', value: '', not: true }],
        confirm: "Replace this shipment's lines with what the invoice still owes? Quantities and boxes typed on the lines are lost.",
        message: 'Lines taken from the invoice: check Shipped and the boxes.',
      },
    ],
  },
  {
    // 1.0.29: stock coming in (state_stock.md §6.1).
    id: 'rt-production_stock_receipt',
    api_name: 'production_stock_receipt',
    label: 'Stock Receipts',
    description: 'Stock coming in: from a vendor bill (Receive stock) or on its own. Status Received puts the lines into stock at the Location, at their cost.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 70,
    active: true,
    is_system: true,
    object_api_name: 'production_stock_receipt',
    stock_posting: { kind: 'receipt', status_field: 'status', post_values: ['received'], location_field: 'location_id', product_field: 'line_product_id', qty_field: 'line_stock_qty', value_field: 'line_cost' },
  },
  {
    // 1.0.31: making products from materials (state_stock.md §6.2).
    id: 'rt-production_run',
    api_name: 'production_run',
    label: 'Production Runs',
    description: 'One run of making a product: what was made, the materials it used (filled from the Bill of Materials) and extra costs. Status Done takes the materials out of stock and puts what was made in, at its cost.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 72,
    active: true,
    is_system: true,
    object_api_name: 'production_run',
    line_groups: [{ key: 'costs', label: 'Extra Costs' }],
    stock_posting: {
      kind: 'run', status_field: 'status', post_values: ['done'], location_field: 'location_id',
      product_field: 'material_product_id', qty_field: 'material_stock_qty',
      output: {
        product_field: 'product_id', qty_field: 'quantity_stock', extra_costs_field: 'extra_costs',
        materials_cost_field: 'materials_cost', total_cost_field: 'total_cost', unit_cost_field: 'unit_cost',
        line_cost_field: 'material_cost', line_planned_field: 'material_planned_qty', line_used_field: 'material_used_qty', line_unit_field: 'material_unit',
      },
    },
    // Units Produced: a statistic naming this type with Date and Value empty takes it (as Units Shipped).
    statistic_feed: { read_from: 'records', date_field: 'finished_date', value_field: 'quantity_stock', filter_field: 'status', filter_value: 'done' },
    // 1.0.46: a run's Total cost is what it cost to make the goods (Made, on the project it names).
    money: { amount_field: 'total_cost', made: '*' },
    actions: [
      {
        key: 'fill-materials', label: 'Fill from bill of materials', busy_label: 'Filling…', then: 'reload',
        hint: "Set the material lines from the product's Bill of Materials for the Quantity made (Used you changed is kept)",
        when: [{ field: 'status', value: 'done', not: true }],
        message: 'Materials filled from the Bill of Materials.',
      },
    ],
  },
  {
    // 1.0.30: stock from one Location to another (state_stock.md §6.3).
    id: 'rt-production_stock_move',
    api_name: 'production_stock_move',
    label: 'Stock Moves',
    description: 'Stock taken from one Location to another. Status Moved takes the lines out of From and puts them into To, at the same cost.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 75,
    active: true,
    is_system: true,
    object_api_name: 'production_stock_move',
    stock_posting: { kind: 'move', status_field: 'status', post_values: ['moved'], location_field: 'from_location_id', to_location_field: 'to_location_id', product_field: 'line_product_id', qty_field: 'line_stock_qty' },
  },
  {
    // 1.0.29: what is really there (state_stock.md §6.4). The first count at a Location is its opening stock.
    id: 'rt-production_stock_count',
    api_name: 'production_stock_count',
    label: 'Stock Counts',
    description: 'What was counted at a Location. Status Done writes each difference from what VBA has on hand as a correction. The first count at a Location enters its opening stock.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 80,
    active: true,
    is_system: true,
    object_api_name: 'production_stock_count',
    stock_posting: { kind: 'count', status_field: 'status', post_values: ['done'], location_field: 'location_id', product_field: 'line_product_id', qty_field: 'line_stock_qty', unit_cost_field: 'line_unit_cost', on_hand_field: 'line_on_hand' },
    actions: [
      {
        key: 'fill-products', label: "Fill with this Location's products", busy_label: 'Adding…', then: 'reload',
        hint: "Add a line for each product with stock or a reorder level at this count's Location",
        when: [{ field: 'status', value: 'done', not: true }],
        message: '{added} added: fill in Counted.', message_none: 'Every product at this Location is listed already.',
      },
    ],
  },
  // #246 Slice C (rev E section 3, 2026-08-31): 15 new system record types for
  // the locked element table - Communications (3), Dissemination (2), Treasury
  // (2, single RAM type per Stephen spelling), Qualifications (3),
  // Distribution/contacts (1), Environment (4). All structure=list (rev E
  // section 3). Vendor integrations are a record type again (Credentials /
  // Integrations / Exchange tabs); org-attached line_group=integrations is
  // no longer the Integrations tab.
  {
    id: 'rt-communication_message',
    api_name: 'communication_message',
    label: 'Messages',
    description: 'Messages sent and received across channels, typed by message type.',
    parent_kind: 'faculty',
    parent_api_name: 'communications',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'communication_message',
  },
  {
    id: 'rt-communication_report',
    api_name: 'inspection_report',
    label: 'Inspections & Reports',
    description: 'Inspections and reports.',
    parent_kind: 'faculty',
    parent_api_name: 'communications',
    structure: 'list',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'inspection_report',
  },
  {
    id: 'rt-custom',
    api_name: 'custom',
    label: 'Custom',
    description:
      'Parent for Environment Custom listings: Statistics and Pages. Elements and Rendering Drivers live on Page Builder → Canvas.',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'list',
    show_as_tab: false,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'custom',
  },
  {
    id: 'rt-public_html',
    api_name: 'page',
    label: 'Pages',
    description: 'Visitor pages. Body can render as Text or HTML.',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'list',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'page',
  },
  {
    id: 'rt-render_driver',
    api_name: 'render_driver',
    label: 'Rendering Drivers',
    description:
      'How records are painted on a canvas: one driver per record type, each backed by product code that declares its Render outputs. Listed on Page Builder → Canvas → Rendering Drivers, not Environment → Custom.',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'list',
    show_as_tab: false,
    sort_order: 50,
    active: true,
    is_system: true,
    object_api_name: 'render_driver',
  },
  {
    id: 'rt-driver_pairing',
    api_name: 'driver_pairing',
    label: 'Elements',
    description: 'Which records one Rendering Driver shows: the driver, a selection (one record, a filter, or all) and the record or filter. Cells place Elements. Listed on Page Builder → Canvas → Elements, not Environment → Custom.',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'list',
    show_as_tab: false,
    sort_order: 60,
    active: true,
    is_system: true,
    object_api_name: 'driver_pairing',
  },
  {
    id: 'rt-communication_staff',
    api_name: 'communication_staff',
    label: 'Staff',
    description: 'Communications staff assignments and contacts.',
    parent_kind: 'faculty',
    parent_api_name: 'communications',
    structure: 'list',
    show_as_tab: true,
    sort_order: 30,
    active: true,
    is_system: true,
    object_api_name: 'communication_staff',
  },
  {
    id: 'rt-dissemination_sales',
    api_name: 'dissemination_sales',
    label: 'Sales',
    description: 'Sales materials and publications for dissemination channels.',
    parent_kind: 'faculty',
    parent_api_name: 'dissemination',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'dissemination_sales',
  },
  {
    id: 'rt-dissemination_promotion_marketing',
    api_name: 'dissemination_promotion_marketing',
    label: 'Promotion & Marketing',
    description: 'Promotion and marketing campaigns and assets (campaigns fold under this type per C7).',
    parent_kind: 'faculty',
    parent_api_name: 'dissemination',
    structure: 'list',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'dissemination_promotion_marketing',
  },
  {
    id: 'rt-treasury_transaction',
    api_name: 'treasury_transaction',
    label: 'Transactions',
    description: 'Treasury documents: transaction, quote, estimate, or invoice (header + line items).',
    parent_kind: 'faculty',
    parent_api_name: 'treasury',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'treasury_transaction',
    // 1.0.46: Amount is the amount, one total per Document kind; an invoice is In and a bill is Out.
    money: { amount_field: 'amount', kind_field: 'document_kind', currency_field: 'currency', in: 'invoice', out: 'bill' },
    // 1.0.30: these buttons were written into the screen before (1.0.26, 1.0.29).
    actions: [
      {
        // 1.0.32: moved here from the screen (1.0.15).
        key: 'convert', label: 'Convert to invoice', busy_label: 'Converting…', then: 'open_here',
        hint: 'Copy this estimate into a new invoice',
        when: [{ field: 'document_kind', value: 'quote, estimate' }, { field: 'status', value: 'converted', not: true }],
        disabled_when: [{ field: 'external_id', value: '', not: true }],
        disabled_hint: 'This record came from an integration (External ID). Convert it there.',
        message: 'Invoice created',
      },
      {
        key: 'shipment', label: 'Create shipment', busy_label: 'Creating…', then: 'open',
        hint: 'Make a Draft shipment (Production → Shipments) of what this invoice still owes',
        when: [{ field: 'document_kind', value: 'invoice' }],
        message: 'Shipment {number} created: Production → Shipments.',
      },
      {
        key: 'receipt', label: 'Receive stock', busy_label: 'Creating…', then: 'open',
        hint: "Make a Draft stock receipt (Production → Stock Receipts) of this bill's products not yet received",
        when: [{ field: 'document_kind', value: 'bill' }],
        message: 'Stock receipt {number} created: Production → Stock Receipts.',
      },
    ],
  },
  {
    id: 'rt-treasury_records_assets_materiel',
    api_name: 'treasury_records_assets_materiel',
    label: 'Records, Assets and Materiel',
    description: 'Records, assets and materiel entries for Treasury (single RAM type, spelling per Stephen).',
    parent_kind: 'faculty',
    parent_api_name: 'treasury',
    structure: 'list',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'treasury_records_assets_materiel',
  },
  {
    // 1.0.14: one log per vehicle per tax year; each line is a trip or a day.
    // 1.0.16: a Custom Records type (Primary User), not a Treasury tab. It is a
    // pre-configured log built from generic features; its Vehicle lookup points
    // at Treasury → Records, Assets and Materiel. The api_name keeps its prefix.
    id: 'rt-treasury_vehicle_mileage_log',
    api_name: 'treasury_vehicle_mileage_log',
    label: 'Vehicle Mileage Logs',
    description: 'Mileage per vehicle and tax year: one line per trip or day, with business use. Totals and business-use % are worked out from the lines. Each log links to its vehicle in Treasury → Records, Assets and Materiel.',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 45,
    active: true,
    is_system: true,
    object_api_name: 'treasury_vehicle_mileage_log',
  },
  {
    id: 'rt-qualification_examination',
    api_name: 'qualification_examination',
    label: 'Examinations',
    description: 'Examinations administered by Qualifications.',
    parent_kind: 'faculty',
    parent_api_name: 'qualification',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'qualification_examination',
  },
  {
    id: 'rt-qualification_review',
    api_name: 'qualification_review',
    label: 'Reviews',
    description: 'Reviews raised when examinations do not pass.',
    parent_kind: 'faculty',
    parent_api_name: 'qualification',
    structure: 'list',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'qualification_review',
  },
  {
    id: 'rt-qualification_certifications_awards',
    api_name: 'qualification_certifications_awards',
    label: 'Certifications & Awards',
    description: 'Certifications and awards issued on examination pass.',
    parent_kind: 'faculty',
    parent_api_name: 'qualification',
    structure: 'list',
    show_as_tab: true,
    sort_order: 30,
    active: true,
    is_system: true,
    object_api_name: 'qualification_certifications_awards',
  },
  {
    id: 'rt-contact',
    api_name: 'contact',
    label: 'Contacts',
    description: 'Contact records centralized under Distribution; staff-type contacts belong to an organization, public-type do not.',
    parent_kind: 'faculty',
    parent_api_name: 'public',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'contact',
  },
  {
    id: 'rt-location',
    api_name: 'location',
    label: 'Locations',
    description: 'Business locations and places.',
    parent_kind: 'environment',
    parent_api_name: 'locations',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'location',
  },
  {
    id: 'rt-event',
    api_name: 'event',
    label: 'Events',
    description: 'Planned activity, future or past.',
    parent_kind: 'environment',
    parent_api_name: 'events',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'event',
  },
  {
    id: 'rt-knowledge',
    api_name: 'knowledge',
    label: 'Knowledge',
    description: 'Documents, recordings, photos, policies, research.',
    parent_kind: 'environment',
    parent_api_name: 'knowledge',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'knowledge',
  },
  {
    id: 'rt-schedule',
    api_name: 'schedule',
    label: 'Schedules',
    description: 'When an event, activity, or task occurs.',
    parent_kind: 'environment',
    parent_api_name: 'schedules',
    structure: 'list',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'schedule',
  },
  {
    id: 'rt-environment_stat',
    api_name: 'statistics',
    label: 'Statistics',
    description: 'Statistics as header + captured lines (I5.6.35 S-4). Each header defines a scale axis and a frequency window and renders as a graph; lines are the captured data points (UI + API capture share one validation layer).',
    parent_kind: 'environment',
    parent_api_name: 'custom',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 40,
    active: true,
    is_system: true,
    object_api_name: 'statistics',
  },
  {
    id: 'rt-vendor_credential',
    api_name: 'vendor_credential',
    label: 'Credentials',
    description: 'A secret this install keeps for a vendor or another install (encrypted, never shown), with a Users list of the people and agents whose scripts may use it (1.0.20).',
    parent_kind: 'collaboration',
    parent_api_name: 'vendor',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 10,
    active: true,
    is_system: true,
    object_api_name: 'vendor_credential',
  },
  {
    id: 'rt-vendor_integration',
    api_name: 'vendor_integration',
    label: 'Integrations',
    description: 'A link between this install and another system: direction, push or pull, and one line per record type that flows, with its filter (1.0.20).',
    parent_kind: 'collaboration',
    parent_api_name: 'vendor',
    structure: 'header_lines',
    show_as_tab: true,
    sort_order: 20,
    active: true,
    is_system: true,
    object_api_name: 'vendor_integration',
  },
  {
    id: 'rt-vendor_exchange',
    api_name: 'vendor_exchange',
    label: 'Exchange',
    description: 'Inbound and outbound I/O for a vendor integration.',
    parent_kind: 'collaboration',
    parent_api_name: 'vendor',
    structure: 'list',
    show_as_tab: true,
    sort_order: 30,
    active: true,
    is_system: true,
    object_api_name: 'vendor_exchange',
  },
  // Organization is a typed core table (Executive Orgs tab). Catalogued here
  // so Fields / Lookup / Layouts can address it without adding a second zone tab.
  {
    id: 'rt-organization',
    api_name: 'organization',
    label: 'Organization',
    description: 'Organization records (Org, Vendor, Customer, Partner, Branch). Managed on the Executive Orgs tab.',
    parent_kind: 'faculty',
    parent_api_name: 'executive',
    structure: 'list',
    show_as_tab: false,
    sort_order: 5,
    active: true,
    is_system: true,
    object_api_name: 'organization',
  },
  // Zone-level types (show_as_tab false): Fields / Lookup can target the
  // Organization faculties and Collaboration parties without extra zone tabs.
  {
    id: 'rt-executive',
    api_name: 'executive',
    label: 'Executive',
    description: 'Organization faculty — Executive division.',
    parent_kind: 'faculty',
    parent_api_name: 'executive',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'executive',
  },
  {
    id: 'rt-public',
    api_name: 'public',
    label: 'Distribution',
    description: 'Organization faculty — Distribution (renamed from Public).',
    parent_kind: 'faculty',
    parent_api_name: 'public',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'public',
  },
  {
    id: 'rt-communications',
    api_name: 'communications',
    label: 'Communications',
    description: 'Organization faculty — Communications division.',
    parent_kind: 'faculty',
    parent_api_name: 'communications',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'communications',
  },
  {
    id: 'rt-dissemination',
    api_name: 'dissemination',
    label: 'Dissemination',
    description: 'Organization faculty — Dissemination division.',
    parent_kind: 'faculty',
    parent_api_name: 'dissemination',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'dissemination',
  },
  {
    id: 'rt-treasury',
    api_name: 'treasury',
    label: 'Treasury',
    description: 'Organization faculty — Treasury division.',
    parent_kind: 'faculty',
    parent_api_name: 'treasury',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'treasury',
  },
  {
    id: 'rt-production',
    api_name: 'production',
    label: 'Production',
    description: 'Organization faculty — Production division.',
    parent_kind: 'faculty',
    parent_api_name: 'production',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'production',
  },
  {
    id: 'rt-qualification',
    api_name: 'qualification',
    label: 'Qualification',
    description: 'Organization faculty — Qualification division.',
    parent_kind: 'faculty',
    parent_api_name: 'qualification',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'qualification',
  },
  {
    id: 'rt-vendor',
    api_name: 'vendor',
    label: 'Vendor',
    description: 'Collaboration party — vendor organizations.',
    parent_kind: 'collaboration',
    parent_api_name: 'vendor',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'vendor',
  },
  {
    id: 'rt-customer',
    api_name: 'customer',
    label: 'Customer',
    description: 'Collaboration party — customer organizations.',
    parent_kind: 'collaboration',
    parent_api_name: 'customer',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'customer',
  },
  {
    id: 'rt-partner',
    api_name: 'partner',
    label: 'Partner',
    description: 'Collaboration party — partner organizations.',
    parent_kind: 'collaboration',
    parent_api_name: 'partner',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'partner',
  },
  {
    id: 'rt-branch',
    api_name: 'branch',
    label: 'Branch',
    description: 'Collaboration party — branch organizations.',
    parent_kind: 'collaboration',
    parent_api_name: 'branch',
    structure: 'list',
    show_as_tab: false,
    sort_order: 1,
    active: true,
    is_system: true,
    object_api_name: 'branch',
  },
];

const RECORD_TYPE_LIVE_KEY = "__versaRecordTypesLive__";

function recordTypeLive(): RecordTypeDefinition[] {
  const g = globalThis as Record<string, unknown>;
  const existing = g[RECORD_TYPE_LIVE_KEY] as RecordTypeDefinition[] | undefined;
  if (existing) return existing;
  const seeded = [...recordTypes];
  g[RECORD_TYPE_LIVE_KEY] = seeded;
  return seeded;
}

function setRecordTypeLive(next: RecordTypeDefinition[]): void {
  (globalThis as Record<string, unknown>)[RECORD_TYPE_LIVE_KEY] = next;
}

type RecordTypeHook = () => void;
type RecordTypeHooks = { hydrate: RecordTypeHook; persist: RecordTypeHook };
const RECORD_TYPE_HOOKS_KEY = "__versaRecordTypeDurableHooks__";

export function installRecordTypeDurableHooks(hooks: RecordTypeHooks): void {
  (globalThis as Record<string, unknown>)[RECORD_TYPE_HOOKS_KEY] = hooks;
}

function recordTypeHooks(): RecordTypeHooks | null {
  return (
    ((globalThis as Record<string, unknown>)[RECORD_TYPE_HOOKS_KEY] as RecordTypeHooks | null) ??
    null
  );
}

function ensureRecordTypesHydrated(): void {
  recordTypeHooks()?.hydrate();
}

function persistRecordTypes(): void {
  recordTypeHooks()?.persist();
}

export function exportRecordTypesLive(): { recordTypes: RecordTypeDefinition[] } {
  return { recordTypes: recordTypeLive() };
}

/** What an install may change on a shipped type and keep through a new release (1.0.55, OI-30). */
const KEPT_TYPE_ATTRIBUTES = ['label', 'description', 'show_as_tab', 'sort_order', 'active'] as const;

/** The kept attributes of a shipped type that differ from the release's. */
function editedTypeAttributes(next: RecordTypeDefinition): string[] {
  const shipped = recordTypes.find((row) => row.api_name === next.api_name);
  if (!shipped || !shipped.is_system) return [];
  return KEPT_TYPE_ATTRIBUTES.filter((key) => next[key] !== shipped[key]);
}

export function applyRecordTypeOverlay(overlay: {
  recordTypes?: RecordTypeDefinition[];
  systemSeedWins?: boolean;
}): void {
  const keyOf = (row: RecordTypeDefinition) => row.api_name;
  const over = (overlay.recordTypes ?? []).map((row) => ({
    ...row,
    object_api_name: row.object_api_name || row.api_name,
  }));
  const map = new Map(over.map((row) => [keyOf(row), row]));
  const seen = new Set<string>();
  const out: RecordTypeDefinition[] = [];
  const systemSeedWins = Boolean(overlay.systemSeedWins);
  for (const row of recordTypes) {
    const patch = map.get(row.api_name);
    if (patch && systemSeedWins && row.is_system) {
      // 1.0.55 (OI-30): the release's type, except the attributes this install changed.
      const kept = KEPT_TYPE_ATTRIBUTES.filter((key) => patch.edited?.includes(key) && patch[key] !== row[key]);
      const mine = Object.fromEntries(kept.map((key) => [key, patch[key]]));
      out.push(kept.length ? { ...row, ...mine, edited: [...kept] } : row);
    } else {
      out.push(patch ? { ...row, ...patch, is_system: row.is_system, id: row.id } : row);
    }
    seen.add(row.api_name);
  }
  for (const row of over) {
    // A record type a release removed (catalog/removed.ts) does not come back out of the stored copy.
    if (isRemovedRecordType(row.api_name)) continue;
    if (!seen.has(row.api_name)) out.push(row);
  }
  setRecordTypeLive(out);
}

export function resetRecordTypes(): void {
  setRecordTypeLive([...recordTypes]);
}

export function listRecordTypes(filters?: {
  parent_kind?: string;
  parent_api_name?: string;
  active_only?: boolean;
}): RecordTypeDefinition[] {
  ensureRecordTypesHydrated();
  let rows = [...recordTypeLive()];
  if (filters?.parent_kind) rows = rows.filter((r) => r.parent_kind === filters.parent_kind);
  if (filters?.parent_api_name)
    rows = rows.filter((r) => r.parent_api_name === filters.parent_api_name);
  if (filters?.active_only !== false) rows = rows.filter((r) => r.active);
  return rows.sort((a, b) => a.sort_order - b.sort_order || a.api_name.localeCompare(b.api_name));
}

export function getRecordType(apiName: string): RecordTypeDefinition | undefined {
  ensureRecordTypesHydrated();
  return recordTypeLive().find((r) => r.api_name === apiName);
}

export interface CreateRecordTypeInput {
  api_name: string;
  label: string;
  description?: string;
  parent_kind: ParentKind;
  parent_api_name: string;
  structure?: RecordStructure;
  show_as_tab?: boolean;
  sort_order?: number;
}

export type CreateRecordTypeResult =
  | { ok: true; type: RecordTypeDefinition }
  | { ok: false; code: string; message: string };

const PARENT_KINDS: ParentKind[] = ['faculty', 'collaboration', 'environment', 'baked_in'];
const STRUCTURES: RecordStructure[] = ['list', 'header', 'header_lines'];

export function createRecordType(input: CreateRecordTypeInput): CreateRecordTypeResult {
  ensureRecordTypesHydrated();
  const apiName = (input.api_name || '').trim();
  const named = validateTenantApiName(apiName);
  if (!named.ok) {
    return { ok: false, code: named.code, message: named.message };
  }
  if (recordTypeLive().some((r) => r.api_name === apiName)) {
    return { ok: false, code: 'TYPE_EXISTS', message: `Record type '${apiName}' already exists.` };
  }
  if (!PARENT_KINDS.includes(input.parent_kind)) {
    return {
      ok: false,
      code: 'INVALID_PARENT_KIND',
      message: `parent_kind must be one of: ${PARENT_KINDS.join(', ')}`,
    };
  }
  const structure = input.structure ?? 'list';
  if (!STRUCTURES.includes(structure)) {
    return {
      ok: false,
      code: 'INVALID_STRUCTURE',
      message: `structure must be one of: ${STRUCTURES.join(', ')}`,
    };
  }
  const parent = (input.parent_api_name || '').trim();
  if (!parent) {
    return { ok: false, code: 'PARENT_REQUIRED', message: 'parent_api_name is required.' };
  }
  // 1.0.50 (OI-62): a type under a division that does not exist was stored and showed on no screen.
  const parents = listEditorParents();
  if (!parents.some((p) => p.parent_kind === input.parent_kind && p.parent_api_name === parent)) {
    const ofKind = parents.filter((p) => p.parent_kind === input.parent_kind).map((p) => `${p.parent_api_name} (${p.label})`);
    return {
      ok: false,
      code: 'INVALID_PARENT',
      message: `There is no "${parent}" under ${input.parent_kind}. A record type goes under one of: ${ofKind.join(', ')}. GET /api/catalog/record-types lists every parent under "parents". Nothing was saved.`,
    };
  }
  const label = (input.label || apiName).trim();
  const siblings = recordTypeLive().filter(
    (r) => r.parent_kind === input.parent_kind && r.parent_api_name === parent,
  );
  // Slice F (rev E section 2.4): labels must be unique within the parent -
  // tab strips key on label display, so duplicate sibling labels are ambiguous.
  if (siblings.some((r) => r.label.toLowerCase() === label.toLowerCase())) {
    return {
      ok: false,
      code: 'LABEL_EXISTS',
      message: `A record type labeled '${label}' already exists under this parent.`,
    };
  }
  const nextOrder =
    input.sort_order ?? siblings.reduce((m, r) => Math.max(m, r.sort_order), 0) + 10;
  const type: RecordTypeDefinition = {
    id: `rt-${apiName}`,
    api_name: apiName,
    label,
    description: (input.description || '').trim(),
    parent_kind: input.parent_kind,
    parent_api_name: parent,
    structure,
    show_as_tab: input.show_as_tab !== false,
    sort_order: nextOrder,
    active: true,
    is_system: false,
    object_api_name: apiName,
  };
  recordTypeLive().push(type);
  persistRecordTypes();
  return { ok: true, type };
}

export interface UpdateRecordTypeInput {
  label?: string;
  description?: string;
  structure?: RecordStructure;
  show_as_tab?: boolean;
  sort_order?: number;
  active?: boolean;
  /** 1.0.30 (type-properties.ts, checked by the route): null clears. Custom types only. */
  line_groups?: Array<{ key: string; label: string }> | null;
  stock_posting?: StockPosting | null;
  statistic_feed?: StatisticFeed | null;
  /** 1.0.32: `set` buttons (type-properties.ts). */
  actions?: RecordAction[] | null;
  /** 1.0.46: the amount field and what a record counts as; whether an open record shows Money. */
  money?: TypeMoney | null;
  shows_money?: boolean | null;
}

export function updateRecordType(
  apiName: string,
  input: UpdateRecordTypeInput,
): CreateRecordTypeResult {
  ensureRecordTypesHydrated();
  const idx = recordTypeLive().findIndex((r) => r.api_name === apiName);
  if (idx < 0) {
    return { ok: false, code: 'NOT_FOUND', message: `Unknown record type '${apiName}'.` };
  }
  const cur = recordTypeLive()[idx];
  if (input.structure && !STRUCTURES.includes(input.structure)) {
    return {
      ok: false,
      code: 'INVALID_STRUCTURE',
      message: `structure must be one of: ${STRUCTURES.join(', ')}`,
    };
  }
  const next: RecordTypeDefinition = {
    ...cur,
    label: input.label !== undefined ? input.label.trim() : cur.label,
    description: input.description !== undefined ? input.description.trim() : cur.description,
    structure: input.structure ?? cur.structure,
    show_as_tab: input.show_as_tab !== undefined ? input.show_as_tab : cur.show_as_tab,
    sort_order: input.sort_order !== undefined ? input.sort_order : cur.sort_order,
    active: input.active !== undefined ? input.active : cur.active,
  };
  for (const key of ['line_groups', 'stock_posting', 'statistic_feed', 'actions', 'money', 'shows_money'] as const) {
    if (input[key] === undefined) continue;
    if (input[key] === null || input[key] === false) delete next[key];
    else (next as unknown as Record<string, unknown>)[key] = input[key];
  }
  if (cur.is_system) {
    const edited = editedTypeAttributes(next);
    if (edited.length) next.edited = edited;
    else delete next.edited;
  }
  recordTypeLive()[idx] = next;
  persistRecordTypes();
  return { ok: true, type: next };
}

/**
 * 1.0.46: a Money rule after the kind `from` became `to` (`to: null` only counts the figures that
 * name it). A kind counts in one figure: when `to` is already named under another figure (two kinds
 * merged into one), that figure keeps it and the figure that named `from` loses it.
 */
export function renameKindInMoney(money: TypeMoney, from: string, to: string | null): { money: TypeMoney; hits: number } {
  const next: TypeMoney = { ...money };
  const target = (to ?? '').trim().toLowerCase();
  const keeper = MONEY_FIGURES.find((figure) => namesValue(money[figure], target));
  let hits = 0;
  for (const figure of MONEY_FIGURES) {
    const kinds = money[figure];
    if (!kinds || kinds.trim() === '*' || !namesValue(kinds, from)) continue;
    hits += 1;
    if (to === null) continue;
    const swapped = swapNamedValue(kinds, from, to).split(',').map((kind) => kind.trim()).filter(Boolean);
    const kept = keeper && keeper !== figure ? swapped.filter((kind) => kind.toLowerCase() !== target) : swapped;
    if (kept.length) next[figure] = kept.join(', ');
    else delete next[figure];
  }
  return { money: next, hits };
}

/**
 * 1.0.33 (OI-22): the rules of Custom Record types that name a picklist value follow a rename or a
 * replacement: stock posting values, the statistic feed's filter, the kinds that count as In, Out or
 * Made (1.0.46), and buttons (the value a button sets, and its conditions). `usesSet(object, field)`: does that field take its values from the
 * picklist? `to: null` only counts. Types that ship with VBA name only values that ship with VBA,
 * which are never renamed.
 */
export function renameValueInTypeRules(
  usesSet: (objectApiName: string, fieldApiName: string) => boolean,
  from: string,
  to: string | null,
): number {
  ensureRecordTypesHydrated();
  const want = from.trim().toLowerCase();
  let hits = 0;
  const live = recordTypeLive();
  for (let i = 0; i < live.length; i++) {
    const cur = live[i];
    if (cur.is_system) continue;
    const object = cur.object_api_name || cur.api_name;
    const next: RecordTypeDefinition = { ...cur };
    let own = 0;
    const posting = cur.stock_posting;
    if (posting && usesSet(object, posting.status_field) && posting.post_values.some((v) => v.trim().toLowerCase() === want)) {
      own += 1;
      if (to !== null) {
        const values = posting.post_values.map((v) => (v.trim().toLowerCase() === want ? to : v));
        next.stock_posting = { ...posting, post_values: [...new Set(values)] };
      }
    }
    const feed = cur.statistic_feed;
    if (feed?.filter_field && usesSet(object, feed.filter_field)) {
      own += renameInSlot(feed.filter_value, (value) => { next.statistic_feed = { ...feed, filter_value: value }; }, from, to);
    }
    const money = cur.money;
    if (money?.kind_field && usesSet(object, money.kind_field)) {
      const renamed = renameKindInMoney(money, from, to);
      own += renamed.hits;
      if (renamed.hits && to !== null) next.money = renamed.money;
    }
    if (cur.actions?.length) {
      let touched = 0;
      const conditions = (list: ActionCondition[] | undefined) =>
        list?.map((c) => {
          if (!usesSet(object, c.field)) return c;
          let value = c.value;
          touched += renameInSlot(c.value, (v) => { value = v; }, from, to);
          return value === c.value ? c : { ...c, value };
        });
      const actions = cur.actions.map((a) => {
        const out: RecordAction = { ...a };
        if (a.set && usesSet(object, a.set.field)) {
          touched += renameInSlot(a.set.value, (v) => { out.set = { ...a.set!, value: v }; }, from, to);
        }
        if (a.when) out.when = conditions(a.when);
        if (a.disabled_when) out.disabled_when = conditions(a.disabled_when);
        return out;
      });
      own += touched;
      if (touched && to !== null) next.actions = actions;
    }
    if (own && to !== null) live[i] = next;
    hits += own;
  }
  if (hits && to !== null) persistRecordTypes();
  return hits;
}


export type DeleteRecordTypeResult =
  | {
      ok: true;
      type: RecordTypeDefinition;
      cascade: {
        fields_removed: number;
        layouts_removed: number;
        instances_removed: number;
        object_removed: boolean;
      };
    }
  | { ok: false; code: string; message: string };

/**
 * Hard-delete a non-system record type and cascade related fixture data.
 * System types are refused. Soft-retire remains via updateRecordType({ active: false }).
 */
export function deleteRecordType(apiName: string): DeleteRecordTypeResult {
  ensureRecordTypesHydrated();
  const idx = recordTypeLive().findIndex((r) => r.api_name === apiName);
  if (idx < 0) {
    return { ok: false, code: 'NOT_FOUND', message: `Unknown record type '${apiName}'.` };
  }
  const cur = recordTypeLive()[idx];
  if (cur.is_system) {
    return {
      ok: false,
      code: 'SYSTEM_TYPE',
      message: 'System record types cannot be hard-deleted.',
    };
  }

  const objectApi = cur.object_api_name || cur.api_name;
  const cascade = cascadeDeleteObjectForRecordType(objectApi);
  const instanceRows = listInstances({ type_api_name: apiName });
  let instances_removed = 0;
  for (const row of instanceRows) {
    if (deleteInstance(row.id)) instances_removed += 1;
  }
  // Also drop instances keyed by object api name if different
  if (objectApi !== apiName) {
    for (const row of listInstances({ type_api_name: objectApi })) {
      if (deleteInstance(row.id)) instances_removed += 1;
    }
  }
  let layouts_removed = 0;
  for (const lt of ['detail', 'edit', 'list'] as const) {
    if (deleteLayoutConfig(objectApi, lt)) layouts_removed += 1;
  }
  layouts_removed += cascade.layouts_removed;

  recordTypeLive().splice(idx, 1);
  persistRecordTypes();
  return {
    ok: true,
    type: cur,
    cascade: {
      fields_removed: cascade.fields_removed,
      layouts_removed,
      instances_removed,
      object_removed: cascade.object_removed,
    },
  };
}

export type EditorParent = {
  parent_kind: ParentKind;
  parent_api_name: string;
  label: string;
  group: "Organization" | "Collaboration" | "Environment";
  baked_in_tabs: string[];
};

/** Canonical Records Editor taxonomy. Labels are presentation-ready; API values remain stable. */
export function listEditorParents(): EditorParent[] {
  return [
    { parent_kind: "faculty", parent_api_name: "executive", label: "Executive", group: "Organization", baked_in_tabs: ["Policies", "Projects", "Tasks"] },
    { parent_kind: "faculty", parent_api_name: "public", label: "Distribution", group: "Organization", baked_in_tabs: [] },
    { parent_kind: "faculty", parent_api_name: "communications", label: "Communications", group: "Organization", baked_in_tabs: [] },
    { parent_kind: "faculty", parent_api_name: "dissemination", label: "Dissemination", group: "Organization", baked_in_tabs: [] },
    { parent_kind: "faculty", parent_api_name: "treasury", label: "Treasury", group: "Organization", baked_in_tabs: [] },
    { parent_kind: "faculty", parent_api_name: "production", label: "Production", group: "Organization", baked_in_tabs: ["Product", "Service"] },
    { parent_kind: "faculty", parent_api_name: "qualification", label: "Qualification", group: "Organization", baked_in_tabs: [] },
    { parent_kind: "collaboration", parent_api_name: "vendor", label: "Vendor", group: "Collaboration", baked_in_tabs: [] },
    { parent_kind: "collaboration", parent_api_name: "customer", label: "Customer", group: "Collaboration", baked_in_tabs: [] },
    { parent_kind: "collaboration", parent_api_name: "partner", label: "Partner", group: "Collaboration", baked_in_tabs: [] },
    { parent_kind: "collaboration", parent_api_name: "branch", label: "Branch", group: "Collaboration", baked_in_tabs: [] },
    { parent_kind: "environment", parent_api_name: "locations", label: "Locations", group: "Environment", baked_in_tabs: [] },
    { parent_kind: "environment", parent_api_name: "events", label: "Events", group: "Environment", baked_in_tabs: [] },
    { parent_kind: "environment", parent_api_name: "knowledge", label: "Knowledge", group: "Environment", baked_in_tabs: [] },
    { parent_kind: "environment", parent_api_name: "custom", label: "Custom", group: "Environment", baked_in_tabs: [] },
    { parent_kind: "environment", parent_api_name: "schedules", label: "Schedules", group: "Environment", baked_in_tabs: [] },
  ];
}

/**
 * 1.0.32: buttons every record has, after its type's own (Clone copies any record and its lines).
 * `GET /api/catalog/record-types/<name>` answers the type's actions followed by these.
 */
export const DEFAULT_RECORD_ACTIONS: RecordAction[] = [
  { key: 'clone', label: 'Clone', busy_label: 'Cloning…', then: 'open_here', hint: 'Copy this record and its lines', message: 'Copy created' },
];

/** A type's buttons as the screen shows them: its own, then the ones every record has. */
export function recordActionsOf(type: Pick<RecordTypeDefinition, 'actions'>): RecordAction[] {
  const own = type.actions ?? [];
  return [...own, ...DEFAULT_RECORD_ACTIONS.filter((d) => !own.some((a) => a.key === d.key))];
}
