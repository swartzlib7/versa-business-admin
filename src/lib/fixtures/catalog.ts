/**
 * ERD-B catalog stubs (baseline locked 2026-07-20) + I5.6.32b agent schema API.
 * Definitions only — values live on entity `data` JSON later (User pilot ERD-C; ERD-D Project/Task/Product).
 * HTTP: GET/POST under /api/catalog (auth). Custom fields, layouts, and value sets
 * persist through the durable catalog overlay (seed ∪ overlay).
 */
import { fieldWithSameLabel, labelPlaceChanged, type LabelledField } from '@/lib/catalog/field-labels';
import { cleanLookupFilter, type LookupFilter } from '@/lib/catalog/lookup-filter';
import { cleanOrganizationListUse, ORG_LISTS, type OrganizationListUse } from '@/lib/organizations/lists';
import { getRelationKind, RELATION_KINDS } from '@/lib/relations/kinds';
import { renameInSlot } from '@/lib/catalog/value-rules';
import { cleanAutoNumber, type AutoNumber } from '@/lib/records/auto-number';
import { canTakeFromLookup, cleanTakenFrom, TAKING_TYPES, type TakenFrom } from '@/lib/records/taken-from';
import { DOCUMENTS_OBJECTS } from "@/lib/catalog/documents-objects";
import { normalizeSummaryConfig, summaryConfigProblem, type SummaryConfig } from "@/lib/records/summary-fields";
import { compileFormula, orderFormulas } from "@/lib/records/formula";
import { listInstances } from './record-instances';
import { getRecordType } from './record-types';
import { validateTenantApiName } from '@/lib/catalog/custom-namespace';
import { PLATFORM_DEFAULT_FIELDS } from '@/lib/catalog/platform-fields';
import { isRemovedField, isRemovedRecordType, isRemovedValue, isRemovedValueSet } from '@/lib/catalog/removed';

export type CatalogDataType =
  | 'text'
  | 'long_text'
  | 'number'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'picklist'
  | 'multipicklist'
  | 'lookup'
  | 'email'
  | 'url'
  | 'phone'
  | 'currency'
  | 'file'
  | 'image_gallery'
  | 'text_list'
  | 'multi_lookup'
  /** 1.0.14: files of the types in the file_mime value set, up to 10. */
  | 'attachments'
  /** 1.0.14: read-only total of a lines field (header of a header_lines type). */
  | 'summary'
  /** 1.0.15: read-only calculation over fields of the same header or line (formula.ts). */
  | 'formula';

export interface ValueSet {
  id: string;
  api_name: string;
  label: string;
  description: string;
  /**
   * 1.0.31: the values follow a process or a sequence (Status: Draft, Packed, Shipped; Priority;
   * units of time), so lists show them in their own order. Every other picklist is shown
   * alphabetically (src/lib/ui/sort-options.ts).
   */
  keeps_order?: boolean;
}

export interface ValueSetItem {
  id: string;
  value_set_id: string;
  api_value: string;
  label: string;
  sort_order: number;
  active: boolean;
  /**
   * 1.0.34: a value that ships with VBA whose label, or whether it is offered, was changed on this
   * install. Those two outlast a new release; everything else about it follows the release.
   */
  edited?: boolean;
  /** 1.0.36: a hidden value that ships with VBA says why it is still here (see FieldDefinition.retired). */
  retired?: { in: string; use: string; read_by?: string } | null;
}

export interface FieldDefinition {
  id: string;
  object_api_name: string;
  api_name: string;
  /**
   * 1.0.55 (OI-30): on a field that ships with VBA, the attributes this install changed away from
   * the release's (`KEPT_FIELD_ATTRIBUTES`). A new release puts the field back to its own, except
   * these: a hidden field stays hidden, a new label stays. Everything else follows the release.
   */
  edited?: string[];
  label: string;
  data_type: CatalogDataType;
  is_system: boolean;
  is_required: boolean;
  default_value: string | null;
  value_set_api_name: string | null;
  lookup_object_api_name: string | null;
  /** Slice F (rev E section 4.2 lookup_field, C2): delete rule for lookup
   *  fields. NULL reads as the locked default 'orphan' (plain lookup);
   *  'cascade' (master-detail) is opt-in per field. */
  lookup_delete_rule?: 'cascade' | 'orphan' | null;
  sort_order: number;
  active: boolean;
  /** J4: header_lines placement - header | list (null = default). */
  zone_role?: 'header' | 'list' | null;
  /** O1: explicit lines-table column flag (header_lines list-zone fields). */
  show_in_column?: boolean;
  /** Mask on screen (Show / Hide). Stored value is unchanged. */
  is_secret?: boolean;
  /** 1.0.14: data_type 'summary' - how to total the lines (summary-fields.ts). */
  summary?: SummaryConfig | null;
  /** 1.0.15: data_type 'formula' - the expression (formula.ts). */
  formula?: string | null;
  /**
   * 1.0.15: a calculated default for a typed field. The field follows this
   * formula until someone types a different value; clearing it follows again.
   */
  default_formula?: string | null;
  /**
   * 1.0.35: the field is retired. It is hidden (`active: false`) and keeps the values records
   * hold until a later release removes it (catalog/removed.ts; state_upgradability.md §11).
   * `use` is the way to do it now. 1.0.36: `read_by` and `written_by` name the code that still
   * reads or writes it, which is what keeps it from being removed. While neither is set nothing
   * uses it, so a save that sets a new value is refused with `use` (records/known-fields.ts).
   */
  retired?: { in: string; use: string; read_by?: string; written_by?: string } | null;
  /**
   * 1.0.36: a working field kept off the screens on purpose (the reason). Not a leftover.
   * Every shipped field that is hidden says which it is: `retired` or `internal`
   * (catalog/lifecycle.test.ts).
   */
  internal?: string | null;
  /** 1.0.15: lookup fields - only offer target records whose `field` equals `value`. */
  lookup_filter?: LookupFilter | null;
  /**
   * 1.0.53: a lookup to an organization that uses it in one of the four Collaboration lists (a
   * Project's Customer; a transaction's Counterparty, by its Document kind). The picker offers that
   * list first, and saving a record with the field ticks the list on the organization
   * (src/lib/organizations/lists.ts).
   */
  organization_list?: OrganizationListUse | null;
  /**
   * 1.0.15: lookup fields on lines - each line takes a portion (`amount_field`)
   * of the target record's `target_total_field`; the sum may not exceed it.
   * The target's `target_allocated_field` holds the running total.
   */
  allocation?: {
    amount_field: string;
    target_total_field: string;
    target_allocated_field: string;
    target_remaining_field?: string;
  } | null;
  /** 1.0.15: worked out by VBA (e.g. an allocation total); shown read-only. */
  read_only?: boolean;
  /**
   * 1.0.26: header text fields - a new record left empty here gets the next number,
   * `prefix` + the number padded to `digits` (SH-0001). auto-number.ts.
   */
  auto_number?: AutoNumber | null;
  /**
   * 1.0.32: a Formula field that works out an amount of money (Line cost, Margin). It prints with
   * the currency sign, and a Summary of it does too. A formula has no type of its own to tell.
   */
  is_money?: boolean;
  /**
   * 1.0.29: lines fields - the lines group this field belongs to (declared on the record type's
   * `line_groups`). Empty = the type's main lines. line-groups.ts.
   */
  line_group?: string | null;
  /**
   * 1.0.29: a Unit field tied to a product and a quantity (state_stock.md §7): its choices are the
   * product's stock unit and its Units; the pipeline writes quantity × factor to `stock_qty_field`.
   */
  unit_of?: UnitOf | null;
  /**
   * 1.0.47: a typed field that takes its value from the record a lookup on the same row names
   * (records/taken-from.ts): a bill's Withhold % from its Counterparty. Filled when the record is
   * saved; a typed value stays.
   */
  taken_from?: TakenFrom | null;
}

/** 1.0.29: see FieldDefinition.unit_of. Field names are on the same line (or the header). */
export type UnitOf = { product_field: string; quantity_field: string; stock_qty_field?: string };

export interface LayoutDefinition {
  id: string;
  object_api_name: string;
  api_name: string;
  label: string;
  layout_type: 'detail' | 'edit' | 'list';
  version: number;
  body: {
    sections: Array<{
      id: string;
      label: string;
      columns: 1 | 2 | 4 | 6 | 8;
      fields: string[]; // field api_name
    }>;
  };
  is_default: boolean;
}

export const valueSets: ValueSet[] = [
  {
    id: 'vs-user-status',
    api_name: 'user_status',
    keeps_order: true,
    label: 'User status',
    description: 'Active lifecycle for User (pilot picklist example)',
  },
  {
    id: 'vs-user-role',
    api_name: 'user_role',
    label: 'User role',
    description: 'RBAC role codes for User',
  },
  {
    id: 'vs-project-status',
    api_name: 'project_status',
    keeps_order: true,
    label: 'Project status',
    description: 'Lifecycle for Project',
  },
  {
    id: 'vs-project-priority',
    api_name: 'project_priority',
    keeps_order: true,
    label: 'Project priority',
    description: 'Priority for Project',
  },
  {
    id: 'vs-task-status',
    api_name: 'task_status',
    keeps_order: true,
    label: 'Task status',
    description: 'Lifecycle for Task',
  },
  {
    id: 'vs-task-priority',
    api_name: 'task_priority',
    keeps_order: true,
    label: 'Task priority',
    description: 'Priority for Task',
  },
  {
    id: 'vs-product-status',
    api_name: 'product_status',
    keeps_order: true,
    label: 'Product status',
    description: 'Availability for Product',
  },
  {
    id: 'vs-product-category',
    api_name: 'product_category',
    label: 'Product category',
    description: 'Catalog category for Product',
  },
  {
    id: 'vs-faculty-status',
    api_name: 'faculty_status',
    keeps_order: true,
    label: 'Faculty status',
    description: 'Status for organization faculty',
  },
  {
    id: 'vs-zone-project-status',
    api_name: 'zone_project_status',
    keeps_order: true,
    label: 'Zone project status',
    description: 'Status for projects in zone views',
  },
  {
    id: 'vs-zone-task-status',
    api_name: 'zone_task_status',
    keeps_order: true,
    label: 'Zone task status',
    description: 'Status for tasks in zone views',
  },
  {
    id: 'vs-service-status',
    api_name: 'service_status',
    keeps_order: true,
    label: 'Service status',
    description: 'Status for Service records',
  },
  {
    id: 'vs-vendor-status',
    api_name: 'vendor_status',
    keeps_order: true,
    label: 'Vendor status',
    description: 'Status for Vendor records',
  },
  {
    id: 'vs-integration-kind',
    api_name: 'integration_kind',
    label: 'Integration kind',
    description: 'Kind of integration',
  },
  {
    id: 'vs-integration-status',
    api_name: 'integration_status',
    keeps_order: true,
    label: 'Integration status',
    description: 'Status for Integration records',
  },
  // 1.0.20 (state_integrations.md I17): which way an Integration moves data, and who calls.
  {
    id: 'vs-integration-direction',
    api_name: 'integration_direction',
    label: 'Integration direction',
    description: 'Send: records leave this install. Receive: records arrive here.',
  },
  {
    id: 'vs-integration-mode',
    api_name: 'integration_mode',
    label: 'Integration mode',
    description: 'Push: the sender calls. Pull: the receiver asks.',
  },
  {
    id: 'vs-exchange-action',
    api_name: 'exchange_action',
    label: 'Exchange action',
    description: "Which of an item's Exchange rows this is: its Create, its Update or its Delete (1.0.40).",
  },
  {
    id: 'vs-event-kind',
    api_name: 'event_kind',
    label: 'Event kind',
    description: 'Kind of event',
  },
  {
    id: 'vs-schedule-kind',
    api_name: 'schedule_kind',
    label: 'Schedule kind',
    description: 'Kind of schedule',
  },
  {
    id: 'vs-knowledge-kind',
    api_name: 'knowledge_kind',
    label: 'Knowledge kind',
    description: 'Kind of knowledge asset',
  },
  {
    id: 'vs-stat-frequency-type',
    api_name: 'stat_frequency_type',
    keeps_order: true,
    label: 'Stat frequency type',
    description: 'Frequency axis type for a Statistics header (S-4)',
  },
  {
    id: 'vs-stat-series-mode',
    api_name: 'stat_series_mode',
    label: 'Stat series mode',
    description: 'Series behavior for a Statistics header: Dynamic Series or Single Series (S-4)',
  },
  {
    id: 'vs-record-status',
    api_name: 'record_status',
    keeps_order: true,
    label: 'Record status',
    description: 'Generic status for faculty record types',
  },

  // #246 Slice C (rev E section 3, 2026-08-31): value sets for the new system
  // record types. message_type types Communications messages;
  // treasury_transaction_classification classifies Treasury transactions as
  // income | disbursement (rev E section 3.3); contact_kind carries the rev D
  // Distribution note (staff-type contacts belong to an organization,
  // public-type do not).
  {
    id: 'vs-message-type',
    api_name: 'message_type',
    label: 'Message type',
    description: 'Type of communication message',
  },
  {
    id: 'vs-treasury-transaction-classification',
    api_name: 'treasury_transaction_classification',
    label: 'Treasury transaction classification',
    description: 'Classification of treasury transactions: income | disbursement',
  },
  {
    id: 'vs-contact-kind',
    api_name: 'contact_kind',
    label: 'Contact kind',
    description: 'Staff-type contacts belong to an organization; public-type do not',
  },
  {
    id: 'vs-org-type',
    api_name: 'org_type',
    label: 'Organization type',
    description: 'Retired with the Organization type field (1.0.53): an organization is in any of four lists by its ticks (Branch, Customer, Partner, Vendor).',
  },
  {
    id: 'vs-staff-role',
    api_name: 'staff_role',
    label: 'Staff role',
    description: 'Role of a communication_staff record.',
  },
  {
    id: 'vs-page-body-format',
    api_name: 'page_body_format',
    label: 'Page body format',
    description: 'Render a Page body as Text or HTML.',
  },
  {
    id: 'vs-policy-status',
    api_name: 'policy_status',
    keeps_order: true,
    label: 'Policy status',
    description: 'Draft, active, or archived policy.',
  },
  {
    id: 'vs-document-kind',
    api_name: 'document_kind',
    label: 'Transaction document kind',
    description: 'treasury_transaction is the transaction table. Kinds: transaction, quote, estimate, invoice.',
  },
  {
    id: 'vs-interval-unit',
    api_name: 'interval_unit',
    keeps_order: true,
    label: 'Interval unit',
    description: 'Unit for schedule recurrence (paired with interval_count).',
  },
  {
    id: 'vs-file-mime',
    api_name: 'file_mime',
    label: 'File MIME type',
    description: 'File types an Attachments field accepts (1.0.14). Add a type here to allow it.',
  },
  {
    id: 'vs-stat-source-read',
    api_name: 'stat_source_read',
    label: 'Statistic source: read from',
    description: 'Statistics fed from records: total the lines, or the records themselves (1.0.15).',
  },
  {
    id: 'vs-shipment-status',
    api_name: 'shipment_status',
    keeps_order: true,
    label: 'Shipment status',
    description: 'Where a shipment is: Draft, Packed, Shipped, Delivered (1.0.26).',
  },
  {
    id: 'vs-unit-of-measure',
    api_name: 'unit_of_measure',
    label: 'Units of measure',
    description: 'Units a product is counted in (1.0.29, state_stock.md §2). A unit is a label; what it equals is set per product on its Units lines. Add units here.',
  },
  {
    id: 'vs-payee-kind',
    api_name: 'payee_kind',
    label: 'Payee kind',
    description: 'What a person or organization you pay for work is to you (1.0.47). Your own list: add, rename or hide values to match what your accountant asks for.',
  },
  {
    id: 'vs-tax-form-status',
    api_name: 'tax_form_status',
    label: 'Tax form status',
    description: 'Whether the tax form a payee owes you is here (1.0.47). The signed form itself goes in the payee\'s Documents & Photos.',
  },
  {
    id: 'vs-pay-rate-per',
    api_name: 'pay_rate_per',
    label: 'Rate per',
    description: 'What a payee\'s Rate is for: an hour, a day or a job (1.0.47).',
  },
  {
    id: 'vs-paid-by',
    api_name: 'paid_by',
    label: 'Paid by',
    description: 'How a payee is paid (1.0.47). Your own list: add the ways you pay.',
  },
  {
    id: 'vs-receipt-status',
    api_name: 'receipt_status',
    keeps_order: true,
    label: 'Stock receipt status',
    description: 'Draft, Received (1.0.29). Received puts the lines into stock.',
  },
  {
    id: 'vs-count-status',
    api_name: 'count_status',
    keeps_order: true,
    label: 'Stock count status',
    description: 'Counting, Done (1.0.29). Done writes the differences as corrections.',
  },
  {
    id: 'vs-run-status',
    api_name: 'run_status',
    keeps_order: true,
    label: 'Production run status',
    description: 'Planned, In progress, Done (1.0.31). Done takes the materials out of stock and puts what was made in.',
  },
  {
    id: 'vs-move-status',
    api_name: 'move_status',
    keeps_order: true,
    label: 'Stock move status',
    description: 'Draft, Moved (1.0.30). Moved takes the lines out of From and into To.',
  },
  {
    id: 'vs-print-page-size',
    api_name: 'print_page_size',
    label: 'Print page size',
    description: 'Paper for print templates (1.0.27).',
  },
  {
    id: 'vs-print-orientation',
    api_name: 'print_orientation',
    label: 'Print orientation',
    description: 'Portrait or landscape (1.0.27).',
  },
  {
    id: 'vs-print-font',
    api_name: 'print_font',
    label: 'Print font',
    description: 'Font of a print template (1.0.27): Helvetica and Times print Western European letters; Hack (the app font) prints most scripts.',
  },
  {
    id: 'vs-asset-category',
    api_name: 'asset_category',
    label: 'Asset category',
    description: 'Kind of asset on Records, Assets and Materiel (1.0.14).',
  },
  {
    id: 'vs-credential-auth-type',
    api_name: 'credential_auth_type',
    label: 'Credential auth type',
    description: 'How a vendor credential authenticates.',
  },
  {
    id: 'vs-exchange-origin',
    api_name: 'exchange_origin',
    label: 'Exchange origin',
    description: 'Inbound or outbound integration I/O.',
  },
  {
    id: 'vs-exchange-status',
    api_name: 'exchange_status',
    keeps_order: true,
    label: 'Exchange status',
    description: 'Status of an integration exchange row.',
  },
  {
    id: 'vs-document-status',
    api_name: 'document_status',
    keeps_order: true,
    label: 'Document status',
    description: 'Invoice, estimate, and transaction statuses (AGi Org / Wave vocab).',
  },
  {
    id: 'vs-product-kind',
    api_name: 'product_kind',
    label: 'Product kind',
    description: 'AGi products.type: service, product, subscription, expense.',
  },
  {
    id: 'vs-driver-pairing-selection-mode',
    api_name: 'driver_pairing_selection_mode',
    label: 'Element record selection',
    description: 'One record, a filter, or all records of the driver type.',
  },
];

export const valueSetItems: ValueSetItem[] = [
  {
    id: 'vsi-us-active',
    value_set_id: 'vs-user-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-us-inactive',
    value_set_id: 'vs-user-status',
    api_value: 'inactive',
    label: 'Inactive',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ur-admin',
    value_set_id: 'vs-user-role',
    api_value: 'admin',
    label: 'Admin',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ur-member',
    value_set_id: 'vs-user-role',
    api_value: 'member',
    label: 'Member',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ps-active',
    value_set_id: 'vs-project-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ps-paused',
    value_set_id: 'vs-project-status',
    api_value: 'paused',
    label: 'Paused',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ps-completed',
    value_set_id: 'vs-project-status',
    api_value: 'completed',
    label: 'Completed',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-ps-archived',
    value_set_id: 'vs-project-status',
    api_value: 'archived',
    label: 'Archived',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-pp-low',
    value_set_id: 'vs-project-priority',
    api_value: 'low',
    label: 'Low',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-pp-normal',
    value_set_id: 'vs-project-priority',
    api_value: 'normal',
    label: 'Normal',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-pp-high',
    value_set_id: 'vs-project-priority',
    api_value: 'high',
    label: 'High',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-ts-planned',
    value_set_id: 'vs-task-status',
    api_value: 'planned',
    label: 'Planned',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ts-in_progress',
    value_set_id: 'vs-task-status',
    api_value: 'in_progress',
    label: 'In progress',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ts-waiting',
    value_set_id: 'vs-task-status',
    api_value: 'waiting',
    label: 'Waiting',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-ts-blocked',
    value_set_id: 'vs-task-status',
    api_value: 'blocked',
    label: 'Blocked',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-ts-done',
    value_set_id: 'vs-task-status',
    api_value: 'done',
    label: 'Done',
    sort_order: 50,
    active: true,
  },
  {
    id: 'vsi-tp-low',
    value_set_id: 'vs-task-priority',
    api_value: 'low',
    label: 'Low',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-tp-normal',
    value_set_id: 'vs-task-priority',
    api_value: 'normal',
    label: 'Normal',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-tp-high',
    value_set_id: 'vs-task-priority',
    api_value: 'high',
    label: 'High',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-tp-urgent',
    value_set_id: 'vs-task-priority',
    api_value: 'urgent',
    label: 'Urgent',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-prs-available',
    value_set_id: 'vs-product-status',
    api_value: 'available',
    label: 'Available',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-prs-beta',
    value_set_id: 'vs-product-status',
    api_value: 'beta',
    label: 'Beta',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-prs-coming',
    value_set_id: 'vs-product-status',
    api_value: 'coming-soon',
    label: 'Coming soon',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-pc-packages',
    value_set_id: 'vs-product-category',
    api_value: 'device',
    label: 'Device',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-pk-manufactured',
    value_set_id: 'vs-product-category',
    api_value: 'manufactured',
    label: 'Manufactured',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-pc-service',
    value_set_id: 'vs-product-category',
    api_value: 'software',
    label: 'Software',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-pc-knowledge',
    value_set_id: 'vs-product-category',
    api_value: 'file',
    label: 'File',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-new-1',
    value_set_id: 'vs-faculty-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-2',
    value_set_id: 'vs-faculty-status',
    api_value: 'standby',
    label: 'Standby',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-3',
    value_set_id: 'vs-faculty-status',
    api_value: 'connected',
    label: 'Connected',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-8',
    value_set_id: 'vs-zone-project-status',
    api_value: 'planned',
    label: 'Planned',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-9',
    value_set_id: 'vs-zone-project-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-10',
    value_set_id: 'vs-zone-project-status',
    api_value: 'blocked',
    label: 'Blocked',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-11',
    value_set_id: 'vs-zone-project-status',
    api_value: 'done',
    label: 'Done',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-new-12',
    value_set_id: 'vs-zone-task-status',
    api_value: 'todo',
    label: 'To do',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-13',
    value_set_id: 'vs-zone-task-status',
    api_value: 'in_progress',
    label: 'In progress',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-14',
    value_set_id: 'vs-zone-task-status',
    api_value: 'waiting',
    label: 'Waiting',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-15',
    value_set_id: 'vs-zone-task-status',
    api_value: 'done',
    label: 'Done',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-zone-task-blocked',
    value_set_id: 'vs-zone-task-status',
    api_value: 'blocked',
    label: 'Blocked',
    sort_order: 35,
    active: true,
  },
  {
    id: 'vsi-new-16',
    value_set_id: 'vs-service-status',
    api_value: 'connected',
    label: 'Connected',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-17',
    value_set_id: 'vs-service-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-18',
    value_set_id: 'vs-service-status',
    api_value: 'standby',
    label: 'Standby',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-22',
    value_set_id: 'vs-vendor-status',
    api_value: 'connected',
    label: 'Connected',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-23',
    value_set_id: 'vs-vendor-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-24',
    value_set_id: 'vs-vendor-status',
    api_value: 'standby',
    label: 'Standby',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-25',
    value_set_id: 'vs-integration-kind',
    api_value: 'api',
    label: 'API',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-26',
    value_set_id: 'vs-integration-kind',
    api_value: 'webhook',
    label: 'Webhook',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-27',
    value_set_id: 'vs-integration-kind',
    api_value: 'sftp',
    label: 'SFTP',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-28',
    value_set_id: 'vs-integration-kind',
    api_value: 'manual',
    label: 'Manual',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-new-29',
    value_set_id: 'vs-integration-kind',
    api_value: 'other',
    label: 'Other',
    sort_order: 50,
    active: true,
  },
  {
    id: 'vsi-ik-accounting',
    value_set_id: 'vs-integration-kind',
    api_value: 'accounting',
    label: 'Accounting',
    sort_order: 60,
    active: true,
  },
  {
    id: 'vsi-new-30',
    value_set_id: 'vs-integration-status',
    api_value: 'connected',
    label: 'Connected',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-31',
    value_set_id: 'vs-integration-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-new-32',
    value_set_id: 'vs-integration-status',
    api_value: 'standby',
    label: 'Standby',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-new-33',
    value_set_id: 'vs-integration-status',
    api_value: 'error',
    label: 'Error',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-new-39',
    value_set_id: 'vs-event-kind',
    api_value: 'meeting',
    label: 'Meeting',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-40',
    value_set_id: 'vs-event-kind',
    api_value: 'launch',
    label: 'Launch',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ek-maintenance',
    value_set_id: 'vs-event-kind',
    api_value: 'maintenance',
    label: 'Maintenance',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-ek-other',
    value_set_id: 'vs-event-kind',
    api_value: 'other',
    label: 'Other',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-new-41',
    value_set_id: 'vs-schedule-kind',
    api_value: 'recurring',
    label: 'Recurring',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-new-42',
    value_set_id: 'vs-schedule-kind',
    api_value: 'one-time',
    label: 'One-time',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-sk-custom',
    value_set_id: 'vs-schedule-kind',
    api_value: 'custom',
    label: 'Custom',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-kk-document',
    value_set_id: 'vs-knowledge-kind',
    api_value: 'document',
    label: 'Document',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-kk-recording',
    value_set_id: 'vs-knowledge-kind',
    api_value: 'recording',
    label: 'Recording',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-kk-photo',
    value_set_id: 'vs-knowledge-kind',
    api_value: 'photo',
    label: 'Photo',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-kk-policy',
    value_set_id: 'vs-knowledge-kind',
    api_value: 'policy',
    label: 'Policy',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-kk-research',
    value_set_id: 'vs-knowledge-kind',
    api_value: 'research',
    label: 'Research',
    sort_order: 50,
    active: true,
  },
  {
    id: 'vsi-sft-sec',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'sec',
    label: 'Sec',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-sft-min',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'min',
    label: 'Min',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-sft-hour',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'hour',
    label: 'Hour',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-sft-day',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'day',
    label: 'Day',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-sft-week',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'week',
    label: 'Week',
    sort_order: 50,
    active: true,
  },
  {
    id: 'vsi-sft-month',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'month',
    label: 'Month',
    sort_order: 60,
    active: true,
  },
  {
    id: 'vsi-sft-year',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'year',
    label: 'Year',
    sort_order: 70,
    active: true,
  },
  {
    id: 'vsi-sft-decade',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'decade',
    label: 'Decade',
    sort_order: 80,
    active: true,
  },
  {
    id: 'vsi-sft-date',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'date',
    label: 'Date',
    sort_order: 90,
    active: true,
  },
  {
    id: 'vsi-sft-datetime',
    value_set_id: 'vs-stat-frequency-type',
    api_value: 'datetime',
    label: 'Datetime',
    sort_order: 100,
    active: true,
  },
  {
    id: 'vsi-ssm-dynamic',
    value_set_id: 'vs-stat-series-mode',
    api_value: 'dynamic',
    label: 'Dynamic Series',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ssm-single',
    value_set_id: 'vs-stat-series-mode',
    api_value: 'single',
    label: 'Single Series',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-rs-active',
    value_set_id: 'vs-record-status',
    api_value: 'active',
    label: 'Active',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-rs-archived',
    value_set_id: 'vs-record-status',
    api_value: 'archived',
    label: 'Archived',
    sort_order: 20,
    active: true,
  },

  // #246 Slice C: items for message_type, treasury_transaction_classification.
  {
    id: 'vsi-mt-email',
    value_set_id: 'vs-message-type',
    api_value: 'email',
    label: 'Email',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-mt-call',
    value_set_id: 'vs-message-type',
    api_value: 'call',
    label: 'Call',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-mt-meeting',
    value_set_id: 'vs-message-type',
    api_value: 'meeting',
    label: 'Meeting',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-mt-letter',
    value_set_id: 'vs-message-type',
    api_value: 'letter',
    label: 'Letter',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-mt-social',
    value_set_id: 'vs-message-type',
    api_value: 'social',
    label: 'Social',
    sort_order: 50,
    active: true,
  },
  {
    id: 'vsi-ttc-income',
    value_set_id: 'vs-treasury-transaction-classification',
    api_value: 'income',
    label: 'Income',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ttc-disbursement',
    value_set_id: 'vs-treasury-transaction-classification',
    api_value: 'disbursement',
    label: 'Disbursement',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ck-staff',
    value_set_id: 'vs-contact-kind',
    api_value: 'staff',
    label: 'Staff',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ck-public',
    value_set_id: 'vs-contact-kind',
    api_value: 'public',
    label: 'Public',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ot-internal',
    value_set_id: 'vs-org-type',
    api_value: 'internal',
    label: 'Org',
    sort_order: 10,
    active: true,
  },
  {
    id: 'vsi-ot-vendor',
    value_set_id: 'vs-org-type',
    api_value: 'vendor',
    label: 'Vendor',
    sort_order: 20,
    active: true,
  },
  {
    id: 'vsi-ot-customer',
    value_set_id: 'vs-org-type',
    api_value: 'customer',
    label: 'Customer',
    sort_order: 30,
    active: true,
  },
  {
    id: 'vsi-ot-partner',
    value_set_id: 'vs-org-type',
    api_value: 'partner',
    label: 'Partner',
    sort_order: 40,
    active: true,
  },
  {
    id: 'vsi-ot-branch',
    value_set_id: 'vs-org-type',
    api_value: 'branch',
    label: 'Branch',
    sort_order: 50,
    active: true,
  },
  { id: 'vsi-sr-executive', value_set_id: 'vs-staff-role', api_value: 'executive', label: 'Executive', sort_order: 10, active: true },
  { id: 'vsi-sr-operations', value_set_id: 'vs-staff-role', api_value: 'operations', label: 'Operations', sort_order: 20, active: true },
  { id: 'vsi-sr-finance', value_set_id: 'vs-staff-role', api_value: 'finance', label: 'Finance', sort_order: 30, active: true },
  { id: 'vsi-sr-production', value_set_id: 'vs-staff-role', api_value: 'production', label: 'Production', sort_order: 40, active: true },
  { id: 'vsi-sr-communications', value_set_id: 'vs-staff-role', api_value: 'communications', label: 'Communications', sort_order: 50, active: true },
  { id: 'vsi-sr-sales', value_set_id: 'vs-staff-role', api_value: 'sales', label: 'Sales', sort_order: 60, active: true },
  { id: 'vsi-sr-support', value_set_id: 'vs-staff-role', api_value: 'support', label: 'Support', sort_order: 70, active: true },
  { id: 'vsi-sr-other', value_set_id: 'vs-staff-role', api_value: 'other', label: 'Other', sort_order: 80, active: true },
  { id: 'vsi-pbf-html', value_set_id: 'vs-page-body-format', api_value: 'html', label: 'HTML', sort_order: 10, active: true },
  { id: 'vsi-pbf-text', value_set_id: 'vs-page-body-format', api_value: 'text', label: 'Text', sort_order: 20, active: true },
  { id: 'vsi-pbf-page', value_set_id: 'vs-page-body-format', api_value: 'page', label: 'Full page', sort_order: 30, active: true },
  { id: 'vsi-polstat-draft', value_set_id: 'vs-policy-status', api_value: 'draft', label: 'Draft', sort_order: 10, active: true },
  { id: 'vsi-polstat-active', value_set_id: 'vs-policy-status', api_value: 'active', label: 'Active', sort_order: 20, active: true },
  { id: 'vsi-polstat-archived', value_set_id: 'vs-policy-status', api_value: 'archived', label: 'Archived', sort_order: 30, active: true },
  { id: 'vsi-dk-transaction', value_set_id: 'vs-document-kind', api_value: 'transaction', label: 'Transaction', sort_order: 10, active: true },
  // 1.0.31: Quote is hidden (the same thing as Estimate; Primary User 2026-11-28). Kept, not deleted: transactions saved as Quote still read and convert.
  { id: 'vsi-dk-quote', value_set_id: 'vs-document-kind', api_value: 'quote', label: 'Quote', sort_order: 20, active: false, retired: { in: '1.0.31', use: 'Estimate is the same thing.', read_by: 'transactions saved as Quote still show, print and convert to an invoice (records/record-actions.ts)' } },
  { id: 'vsi-dk-estimate', value_set_id: 'vs-document-kind', api_value: 'estimate', label: 'Estimate', sort_order: 30, active: true },
  { id: 'vsi-dk-invoice', value_set_id: 'vs-document-kind', api_value: 'invoice', label: 'Invoice', sort_order: 40, active: true },
  // 1.0.15: a vendor's bill (Classification Disbursement); BOM lines are matched to it.
  { id: 'vsi-dk-bill', value_set_id: 'vs-document-kind', api_value: 'bill', label: 'Bill', sort_order: 45, active: true },
  { id: 'vsi-iu-minute', value_set_id: 'vs-interval-unit', api_value: 'minute', label: 'Minutes', sort_order: 10, active: true },
  { id: 'vsi-iu-hour', value_set_id: 'vs-interval-unit', api_value: 'hour', label: 'Hours', sort_order: 20, active: true },
  { id: 'vsi-iu-day', value_set_id: 'vs-interval-unit', api_value: 'day', label: 'Days', sort_order: 30, active: true },
  { id: 'vsi-iu-week', value_set_id: 'vs-interval-unit', api_value: 'week', label: 'Weeks', sort_order: 40, active: true },
  { id: 'vsi-iu-month', value_set_id: 'vs-interval-unit', api_value: 'month', label: 'Months', sort_order: 50, active: true },
  { id: 'vsi-iu-year', value_set_id: 'vs-interval-unit', api_value: 'year', label: 'Years', sort_order: 60, active: true },
  { id: 'vsi-fm-pdf', value_set_id: 'vs-file-mime', api_value: 'application/pdf', label: 'PDF', sort_order: 10, active: true },
  { id: 'vsi-fm-png', value_set_id: 'vs-file-mime', api_value: 'image/png', label: 'PNG', sort_order: 20, active: true },
  { id: 'vsi-fm-jpeg', value_set_id: 'vs-file-mime', api_value: 'image/jpeg', label: 'JPEG', sort_order: 30, active: true },
  { id: 'vsi-fm-webp', value_set_id: 'vs-file-mime', api_value: 'image/webp', label: 'WebP', sort_order: 40, active: true },
  { id: 'vsi-fm-gif', value_set_id: 'vs-file-mime', api_value: 'image/gif', label: 'GIF', sort_order: 50, active: true },
  { id: 'vsi-fm-plain', value_set_id: 'vs-file-mime', api_value: 'text/plain', label: 'Plain text', sort_order: 60, active: true },
  { id: 'vsi-fm-csv', value_set_id: 'vs-file-mime', api_value: 'text/csv', label: 'CSV', sort_order: 70, active: true },
  { id: 'vsi-fm-json', value_set_id: 'vs-file-mime', api_value: 'application/json', label: 'JSON', sort_order: 80, active: true },
  { id: 'vsi-fm-zip', value_set_id: 'vs-file-mime', api_value: 'application/zip', label: 'ZIP', sort_order: 90, active: true },
  // 1.0.14: Attachments accept office documents and phone photos too.
  { id: 'vsi-fm-docx', value_set_id: 'vs-file-mime', api_value: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word (.docx)', sort_order: 100, active: true },
  { id: 'vsi-fm-doc', value_set_id: 'vs-file-mime', api_value: 'application/msword', label: 'Word (.doc)', sort_order: 110, active: true },
  { id: 'vsi-fm-xlsx', value_set_id: 'vs-file-mime', api_value: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel (.xlsx)', sort_order: 120, active: true },
  { id: 'vsi-fm-xls', value_set_id: 'vs-file-mime', api_value: 'application/vnd.ms-excel', label: 'Excel (.xls)', sort_order: 130, active: true },
  { id: 'vsi-fm-heic', value_set_id: 'vs-file-mime', api_value: 'image/heic', label: 'HEIC (iPhone photo)', sort_order: 140, active: true },
  { id: 'vsi-fm-heif', value_set_id: 'vs-file-mime', api_value: 'image/heif', label: 'HEIF', sort_order: 150, active: true },
  // 1.0.27: Print templates.
  { id: 'vsi-pps-letter', value_set_id: 'vs-print-page-size', api_value: 'letter', label: 'Letter', sort_order: 10, active: true },
  { id: 'vsi-pps-a4', value_set_id: 'vs-print-page-size', api_value: 'a4', label: 'A4', sort_order: 20, active: true },
  { id: 'vsi-pps-legal', value_set_id: 'vs-print-page-size', api_value: 'legal', label: 'Legal', sort_order: 30, active: true },
  { id: 'vsi-po-portrait', value_set_id: 'vs-print-orientation', api_value: 'portrait', label: 'Portrait', sort_order: 10, active: true },
  { id: 'vsi-po-landscape', value_set_id: 'vs-print-orientation', api_value: 'landscape', label: 'Landscape', sort_order: 20, active: true },
  { id: 'vsi-pf-helvetica', value_set_id: 'vs-print-font', api_value: 'helvetica', label: 'Helvetica', sort_order: 10, active: true },
  { id: 'vsi-pf-times', value_set_id: 'vs-print-font', api_value: 'times', label: 'Times', sort_order: 20, active: true },
  { id: 'vsi-pf-hack', value_set_id: 'vs-print-font', api_value: 'hack', label: 'Hack (app font)', sort_order: 30, active: true },
  // 1.0.26: Shipments (Production).
  { id: 'vsi-shs-draft', value_set_id: 'vs-shipment-status', api_value: 'draft', label: 'Draft', sort_order: 10, active: true },
  { id: 'vsi-shs-packed', value_set_id: 'vs-shipment-status', api_value: 'packed', label: 'Packed', sort_order: 20, active: true },
  { id: 'vsi-shs-shipped', value_set_id: 'vs-shipment-status', api_value: 'shipped', label: 'Shipped', sort_order: 30, active: true },
  { id: 'vsi-shs-delivered', value_set_id: 'vs-shipment-status', api_value: 'delivered', label: 'Delivered', sort_order: 40, active: true },
  { id: 'vsi-uom-each', value_set_id: 'vs-unit-of-measure', api_value: 'each', label: 'each', sort_order: 10, active: true },
  { id: 'vsi-uom-pair', value_set_id: 'vs-unit-of-measure', api_value: 'pair', label: 'pair', sort_order: 20, active: true },
  { id: 'vsi-uom-g', value_set_id: 'vs-unit-of-measure', api_value: 'g', label: 'g', sort_order: 30, active: true },
  { id: 'vsi-uom-kg', value_set_id: 'vs-unit-of-measure', api_value: 'kg', label: 'kg', sort_order: 40, active: true },
  { id: 'vsi-uom-mg', value_set_id: 'vs-unit-of-measure', api_value: 'mg', label: 'mg', sort_order: 50, active: true },
  { id: 'vsi-uom-m', value_set_id: 'vs-unit-of-measure', api_value: 'm', label: 'm', sort_order: 60, active: true },
  { id: 'vsi-uom-cm', value_set_id: 'vs-unit-of-measure', api_value: 'cm', label: 'cm', sort_order: 70, active: true },
  { id: 'vsi-uom-mm', value_set_id: 'vs-unit-of-measure', api_value: 'mm', label: 'mm', sort_order: 80, active: true },
  { id: 'vsi-uom-m2', value_set_id: 'vs-unit-of-measure', api_value: 'm2', label: 'm²', sort_order: 90, active: true },
  { id: 'vsi-uom-l', value_set_id: 'vs-unit-of-measure', api_value: 'l', label: 'l', sort_order: 100, active: true },
  { id: 'vsi-uom-ml', value_set_id: 'vs-unit-of-measure', api_value: 'ml', label: 'ml', sort_order: 110, active: true },
  { id: 'vsi-uom-spool', value_set_id: 'vs-unit-of-measure', api_value: 'spool', label: 'spool', sort_order: 120, active: true },
  { id: 'vsi-uom-roll', value_set_id: 'vs-unit-of-measure', api_value: 'roll', label: 'roll', sort_order: 130, active: true },
  { id: 'vsi-uom-box', value_set_id: 'vs-unit-of-measure', api_value: 'box', label: 'box', sort_order: 140, active: true },
  { id: 'vsi-uom-sheet', value_set_id: 'vs-unit-of-measure', api_value: 'sheet', label: 'sheet', sort_order: 150, active: true },
  { id: 'vsi-uom-h', value_set_id: 'vs-unit-of-measure', api_value: 'h', label: 'h', sort_order: 160, active: true },
  // 1.0.47: work paid by the day (a line with no product offers every unit).
  { id: 'vsi-uom-day', value_set_id: 'vs-unit-of-measure', api_value: 'day', label: 'day', sort_order: 170, active: true },
  // 1.0.47 (state_payee_payments_project_costs.md §4.2, B1): what an install keeps about a payee.
  { id: 'vsi-payee-kind-contractor', value_set_id: 'vs-payee-kind', api_value: 'contractor', label: 'Contractor', sort_order: 10, active: true },
  { id: 'vsi-payee-kind-contractor_abroad', value_set_id: 'vs-payee-kind', api_value: 'contractor_abroad', label: 'Contractor abroad', sort_order: 20, active: true },
  { id: 'vsi-payee-kind-employee', value_set_id: 'vs-payee-kind', api_value: 'employee', label: 'Employee', sort_order: 30, active: true },
  { id: 'vsi-payee-kind-family_employee', value_set_id: 'vs-payee-kind', api_value: 'family_employee', label: 'Family employee', sort_order: 40, active: true },
  { id: 'vsi-tax-form-status-missing', value_set_id: 'vs-tax-form-status', api_value: 'missing', label: 'Missing', sort_order: 10, active: true },
  { id: 'vsi-tax-form-status-not_needed', value_set_id: 'vs-tax-form-status', api_value: 'not_needed', label: 'Not needed', sort_order: 20, active: true },
  { id: 'vsi-tax-form-status-on_file', value_set_id: 'vs-tax-form-status', api_value: 'on_file', label: 'On file', sort_order: 30, active: true },
  { id: 'vsi-pay-rate-per-day', value_set_id: 'vs-pay-rate-per', api_value: 'day', label: 'Day', sort_order: 10, active: true },
  { id: 'vsi-pay-rate-per-hour', value_set_id: 'vs-pay-rate-per', api_value: 'hour', label: 'Hour', sort_order: 20, active: true },
  { id: 'vsi-pay-rate-per-job', value_set_id: 'vs-pay-rate-per', api_value: 'job', label: 'Job', sort_order: 30, active: true },
  { id: 'vsi-paid-by-bank_transfer', value_set_id: 'vs-paid-by', api_value: 'bank_transfer', label: 'Bank transfer', sort_order: 10, active: true },
  { id: 'vsi-paid-by-cash', value_set_id: 'vs-paid-by', api_value: 'cash', label: 'Cash', sort_order: 20, active: true },
  { id: 'vsi-paid-by-check', value_set_id: 'vs-paid-by', api_value: 'check', label: 'Check', sort_order: 30, active: true },
  { id: 'vsi-paid-by-transfer_service', value_set_id: 'vs-paid-by', api_value: 'transfer_service', label: 'Transfer service', sort_order: 40, active: true },
  { id: 'vsi-rcs-draft', value_set_id: 'vs-receipt-status', api_value: 'draft', label: 'Draft', sort_order: 10, active: true },
  { id: 'vsi-rcs-received', value_set_id: 'vs-receipt-status', api_value: 'received', label: 'Received', sort_order: 20, active: true },
  { id: 'vsi-cns-counting', value_set_id: 'vs-count-status', api_value: 'counting', label: 'Counting', sort_order: 10, active: true },
  { id: 'vsi-cns-done', value_set_id: 'vs-count-status', api_value: 'done', label: 'Done', sort_order: 20, active: true },
  { id: 'vsi-rns-planned', value_set_id: 'vs-run-status', api_value: 'planned', label: 'Planned', sort_order: 10, active: true },
  { id: 'vsi-rns-in-progress', value_set_id: 'vs-run-status', api_value: 'in_progress', label: 'In progress', sort_order: 20, active: true },
  { id: 'vsi-rns-done', value_set_id: 'vs-run-status', api_value: 'done', label: 'Done', sort_order: 30, active: true },
  { id: 'vsi-mvs-draft', value_set_id: 'vs-move-status', api_value: 'draft', label: 'Draft', sort_order: 10, active: true },
  { id: 'vsi-mvs-moved', value_set_id: 'vs-move-status', api_value: 'moved', label: 'Moved', sort_order: 20, active: true },
  { id: 'vsi-ssr-lines', value_set_id: 'vs-stat-source-read', api_value: 'lines', label: 'Lines', sort_order: 10, active: true },
  { id: 'vsi-ssr-records', value_set_id: 'vs-stat-source-read', api_value: 'records', label: 'Records (header fields)', sort_order: 20, active: true },
  { id: 'vsi-ac-vehicle', value_set_id: 'vs-asset-category', api_value: 'vehicle', label: 'Vehicle', sort_order: 10, active: true },
  { id: 'vsi-ac-equipment', value_set_id: 'vs-asset-category', api_value: 'equipment', label: 'Equipment', sort_order: 20, active: true },
  { id: 'vsi-ac-computer', value_set_id: 'vs-asset-category', api_value: 'computer', label: 'Computer', sort_order: 30, active: true },
  { id: 'vsi-ac-furniture', value_set_id: 'vs-asset-category', api_value: 'furniture', label: 'Furniture', sort_order: 40, active: true },
  { id: 'vsi-ac-other', value_set_id: 'vs-asset-category', api_value: 'other', label: 'Other', sort_order: 50, active: true },
  { id: 'vsi-cat-apikey', value_set_id: 'vs-credential-auth-type', api_value: 'api_key', label: 'API key', sort_order: 10, active: true },
  { id: 'vsi-cat-oauth2', value_set_id: 'vs-credential-auth-type', api_value: 'oauth2', label: 'OAuth 2', sort_order: 20, active: true },
  { id: 'vsi-cat-basic', value_set_id: 'vs-credential-auth-type', api_value: 'basic', label: 'Basic', sort_order: 30, active: true },
  { id: 'vsi-cat-smtp', value_set_id: 'vs-credential-auth-type', api_value: 'smtp', label: 'SMTP', sort_order: 40, active: true },
  { id: 'vsi-cat-custom', value_set_id: 'vs-credential-auth-type', api_value: 'custom', label: 'Custom', sort_order: 50, active: true },
  { id: 'vsi-cat-imap', value_set_id: 'vs-credential-auth-type', api_value: 'imap', label: 'IMAP', sort_order: 60, active: true },
  { id: 'vsi-cat-mcp', value_set_id: 'vs-credential-auth-type', api_value: 'mcp', label: 'MCP', sort_order: 70, active: true },
  { id: 'vsi-cat-api', value_set_id: 'vs-credential-auth-type', api_value: 'api', label: 'API', sort_order: 80, active: true },
  // 1.0.20: a VBA access token (state_integrations.md §3.2).
  { id: 'vsi-cat-token', value_set_id: 'vs-credential-auth-type', api_value: 'token', label: 'Access token', sort_order: 5, active: true },
  { id: 'vsi-idir-send', value_set_id: 'vs-integration-direction', api_value: 'send', label: 'Send', sort_order: 10, active: true },
  { id: 'vsi-idir-receive', value_set_id: 'vs-integration-direction', api_value: 'receive', label: 'Receive', sort_order: 20, active: true },
  { id: 'vsi-imode-push', value_set_id: 'vs-integration-mode', api_value: 'push', label: 'Push', sort_order: 10, active: true },
  { id: 'vsi-imode-pull', value_set_id: 'vs-integration-mode', api_value: 'pull', label: 'Pull', sort_order: 20, active: true },
  // 1.0.40: an item has one Exchange row per operation, in the order of its life (exchange-rows.ts).
  { id: 'vsi-ea-create', value_set_id: 'vs-exchange-action', api_value: 'create', label: 'Create', sort_order: 10, active: true },
  { id: 'vsi-ea-update', value_set_id: 'vs-exchange-action', api_value: 'update', label: 'Update', sort_order: 20, active: true },
  { id: 'vsi-ea-delete', value_set_id: 'vs-exchange-action', api_value: 'delete', label: 'Delete', sort_order: 30, active: true },
  { id: 'vsi-eo-in', value_set_id: 'vs-exchange-origin', api_value: 'inbound', label: 'Inbound', sort_order: 10, active: true },
  { id: 'vsi-eo-out', value_set_id: 'vs-exchange-origin', api_value: 'outbound', label: 'Outbound', sort_order: 20, active: true },
  { id: 'vsi-eo-agent', value_set_id: 'vs-exchange-origin', api_value: 'agent', label: 'Agent', sort_order: 30, active: false, retired: { in: '1.0.49', use: 'Inbound or Outbound: the integration engine sets no other origin.' } },
  { id: 'vsi-eo-user', value_set_id: 'vs-exchange-origin', api_value: 'user', label: 'User', sort_order: 40, active: false, retired: { in: '1.0.49', use: 'Inbound or Outbound: the integration engine sets no other origin.' } },
  { id: 'vsi-eo-integration', value_set_id: 'vs-exchange-origin', api_value: 'integration', label: 'Integration', sort_order: 50, active: false, retired: { in: '1.0.49', use: 'Inbound or Outbound: the integration engine sets no other origin.' } },
  { id: 'vsi-es-pending', value_set_id: 'vs-exchange-status', api_value: 'pending', label: 'Pending', sort_order: 10, active: true },
  { id: 'vsi-es-ok', value_set_id: 'vs-exchange-status', api_value: 'ok', label: 'OK', sort_order: 20, active: true },
  { id: 'vsi-es-error', value_set_id: 'vs-exchange-status', api_value: 'error', label: 'Error', sort_order: 30, active: true },
  { id: 'vsi-es-new', value_set_id: 'vs-exchange-status', api_value: 'new', label: 'New', sort_order: 40, active: true },
  { id: 'vsi-es-sync-done', value_set_id: 'vs-exchange-status', api_value: 'sync-done', label: 'Sync done', sort_order: 50, active: false, retired: { in: '1.0.49', use: 'OK or Error: the integration engine sets no other result.' } },
  { id: 'vsi-es-sync-failed', value_set_id: 'vs-exchange-status', api_value: 'sync-failed', label: 'Sync failed', sort_order: 60, active: false, retired: { in: '1.0.49', use: 'OK or Error: the integration engine sets no other result.' } },
  { id: 'vsi-es-skipped', value_set_id: 'vs-exchange-status', api_value: 'skipped', label: 'Skipped (filter)', sort_order: 70, active: true },
  { id: 'vsi-ds-draft', value_set_id: 'vs-document-status', api_value: 'draft', label: 'Draft', sort_order: 10, active: true },
  { id: 'vsi-ds-sent', value_set_id: 'vs-document-status', api_value: 'sent', label: 'Sent', sort_order: 20, active: true },
  { id: 'vsi-ds-viewed', value_set_id: 'vs-document-status', api_value: 'viewed', label: 'Viewed', sort_order: 30, active: true },
  { id: 'vsi-ds-partial', value_set_id: 'vs-document-status', api_value: 'partial', label: 'Partial', sort_order: 40, active: true },
  { id: 'vsi-ds-overdue', value_set_id: 'vs-document-status', api_value: 'overdue', label: 'Overdue', sort_order: 50, active: true },
  { id: 'vsi-ds-paid', value_set_id: 'vs-document-status', api_value: 'paid', label: 'Paid', sort_order: 60, active: true },
  { id: 'vsi-ds-accepted', value_set_id: 'vs-document-status', api_value: 'accepted', label: 'Accepted', sort_order: 70, active: true },
  { id: 'vsi-ds-declined', value_set_id: 'vs-document-status', api_value: 'declined', label: 'Declined', sort_order: 80, active: true },
  { id: 'vsi-ds-expired', value_set_id: 'vs-document-status', api_value: 'expired', label: 'Expired', sort_order: 90, active: true },
  { id: 'vsi-ds-invoiced', value_set_id: 'vs-document-status', api_value: 'invoiced', label: 'Invoiced', sort_order: 100, active: true },
  { id: 'vsi-ds-converted', value_set_id: 'vs-document-status', api_value: 'converted', label: 'Converted', sort_order: 110, active: true },
  { id: 'vsi-ds-active', value_set_id: 'vs-document-status', api_value: 'active', label: 'Active', sort_order: 120, active: true },
  { id: 'vsi-pk-product', value_set_id: 'vs-product-kind', api_value: 'product', label: 'Product', sort_order: 10, active: true },
  { id: 'vsi-pk-service', value_set_id: 'vs-product-kind', api_value: 'service', label: 'Service', sort_order: 20, active: true },
  { id: 'vsi-pk-subscription', value_set_id: 'vs-product-kind', api_value: 'subscription', label: 'Subscription', sort_order: 30, active: true },
  { id: 'vsi-pk-expense', value_set_id: 'vs-product-kind', api_value: 'expense', label: 'Expense', sort_order: 40, active: true },
  { id: 'vsi-dpsm-one', value_set_id: 'vs-driver-pairing-selection-mode', api_value: 'one', label: 'One record', sort_order: 10, active: true },
  { id: 'vsi-dpsm-filter', value_set_id: 'vs-driver-pairing-selection-mode', api_value: 'filter', label: 'Filter', sort_order: 20, active: true },
  { id: 'vsi-dpsm-all', value_set_id: 'vs-driver-pairing-selection-mode', api_value: 'all', label: 'All records', sort_order: 30, active: true },
];

/** System + sample flexible fields for User pilot object */
export const fieldDefinitions: FieldDefinition[] = [
  {
    id: 'fd-user-email',
    object_api_name: 'user',
    api_name: 'email',
    label: 'Email',
    data_type: 'email',
    is_system: true,
    is_required: true,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 10,
    active: true,
  },
  {
    id: 'fd-user-name',
    object_api_name: 'user',
    api_name: 'name',
    label: 'Display name',
    data_type: 'text',
    is_system: true,
    is_required: true,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 20,
    active: true,
  },
  {
    id: 'fd-user-role',
    object_api_name: 'user',
    api_name: 'role',
    label: 'Role',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'member',
    value_set_api_name: 'user_role',
    lookup_object_api_name: null,
    sort_order: 30,
    active: true,
  },
  {
    id: 'fd-user-type',
    object_api_name: 'user',
    api_name: 'type',
    label: 'Type',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'human',
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 40,
    active: true,
  },
  {
    id: 'fd-user-status',
    object_api_name: 'user',
    api_name: 'status',
    label: 'Status',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'active',
    value_set_api_name: 'user_status',
    lookup_object_api_name: null,
    sort_order: 50,
    active: true,
  },
  {
    id: 'fd-user-created-by',
    object_api_name: 'user',
    api_name: 'created_by',
    label: 'Created by',
    data_type: 'lookup',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: 'user',
    sort_order: 9000,
    active: true,
  },
  {
    id: 'fd-user-last-modified-by',
    object_api_name: 'user',
    api_name: 'last_modified_by',
    label: 'Last modified by',
    data_type: 'lookup',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: 'user',
    sort_order: 9010,
    active: true,
  },
  {
    id: 'fd-user-title',
    object_api_name: 'user',
    api_name: 'job_title',
    label: 'Job title',
    data_type: 'text',
    is_system: false,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 110,
    active: true,
  },
  // --- Project ---
  {
    id: 'fd-project-name',
    object_api_name: 'project',
    api_name: 'name',
    label: 'Project name',
    data_type: 'text',
    is_system: true,
    is_required: true,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 10,
    active: true,
  },
  {
    id: 'fd-project-status',
    object_api_name: 'project',
    api_name: 'status',
    label: 'Status',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'active',
    value_set_api_name: 'project_status',
    lookup_object_api_name: null,
    sort_order: 20,
    active: true,
  },
  {
    id: 'fd-project-priority',
    object_api_name: 'project',
    api_name: 'priority',
    label: 'Priority',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'normal',
    value_set_api_name: 'project_priority',
    lookup_object_api_name: null,
    sort_order: 30,
    active: true,
  },
  {
    id: 'fd-project-owner',
    object_api_name: 'project',
    api_name: 'owner_name',
    label: 'Owner',
    data_type: 'text',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 40,
    active: true,
  },
  {
    id: 'fd-project-start',
    object_api_name: 'project',
    api_name: 'start_date',
    label: 'Start date',
    data_type: 'date',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 50,
    active: true,
  },
  {
    id: 'fd-project-target',
    object_api_name: 'project',
    api_name: 'target_date',
    label: 'Target date',
    data_type: 'date',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 60,
    active: true,
  },
  {
    id: 'fd-project-task-count',
    object_api_name: 'project',
    api_name: 'task_count',
    label: 'Task count',
    data_type: 'number',
    is_system: true,
    is_required: false,
    default_value: '0',
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 70,
    active: true,
  },
  {
    id: 'fd-project-description',
    object_api_name: 'project',
    api_name: 'description',
    label: 'Description',
    data_type: 'long_text',
    is_system: false,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 100,
    active: true,
  },
  // --- Task ---
  {
    id: 'fd-task-title',
    object_api_name: 'task',
    api_name: 'title',
    label: 'Title',
    data_type: 'text',
    is_system: true,
    is_required: true,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 10,
    active: true,
  },
  {
    id: 'fd-task-status',
    object_api_name: 'task',
    api_name: 'status',
    label: 'Status',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'planned',
    value_set_api_name: 'task_status',
    lookup_object_api_name: null,
    sort_order: 20,
    active: true,
  },
  {
    id: 'fd-task-priority',
    object_api_name: 'task',
    api_name: 'priority',
    label: 'Priority',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'normal',
    value_set_api_name: 'task_priority',
    lookup_object_api_name: null,
    sort_order: 30,
    active: true,
  },
  {
    id: 'fd-task-project',
    object_api_name: 'task',
    api_name: 'project_name',
    label: 'Project',
    data_type: 'text',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 40,
    active: true,
  },
  {
    id: 'fd-task-assignee',
    object_api_name: 'task',
    api_name: 'assignee_name',
    label: 'Assignee',
    data_type: 'text',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 50,
    active: true,
  },
  {
    id: 'fd-task-due',
    object_api_name: 'task',
    api_name: 'due_date',
    label: 'Due date',
    data_type: 'date',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 60,
    active: true,
  },
  {
    id: 'fd-task-description',
    object_api_name: 'task',
    api_name: 'description',
    label: 'Description',
    data_type: 'long_text',
    is_system: false,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 100,
    active: true,
  },
  // --- Product ---
  {
    id: 'fd-product-name',
    object_api_name: 'product',
    api_name: 'name',
    label: 'Product name',
    data_type: 'text',
    is_system: true,
    is_required: true,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 10,
    active: true,
  },
  {
    id: 'fd-product-tagline',
    object_api_name: 'product',
    api_name: 'tagline',
    label: 'Tagline',
    data_type: 'text',
    is_system: true,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 20,
    active: true,
  },
  {
    id: 'fd-product-category',
    object_api_name: 'product',
    api_name: "category",
    label: "Category",
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: "Packages",
    value_set_api_name: 'product_category',
    lookup_object_api_name: null,
    sort_order: 30,
    active: true,
  },
  {
    id: 'fd-product-status',
    object_api_name: 'product',
    api_name: 'status',
    label: 'Status',
    data_type: 'picklist',
    is_system: true,
    is_required: true,
    default_value: 'available',
    value_set_api_name: 'product_status',
    lookup_object_api_name: null,
    sort_order: 40,
    active: true,
  },
  {
    id: 'fd-product-description',
    object_api_name: 'product',
    api_name: 'description',
    label: 'Description',
    data_type: 'long_text',
    is_system: false,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 100,
    active: true,
  },
  {
    id: 'fd-product-features',
    object_api_name: 'product',
    api_name: 'features',
    label: 'Features',
    data_type: 'long_text',
    is_system: false,
    is_required: false,
    default_value: null,
    value_set_api_name: null,
    lookup_object_api_name: null,
    sort_order: 110,
    active: true,
  },
];

export const layoutDefinitions: LayoutDefinition[] = [
  {
    id: 'lay-user-detail-default',
    object_api_name: 'user',
    api_name: 'user_detail_default',
    label: 'User detail (default)',
    layout_type: 'detail',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-identity',
          label: 'Identity',
          columns: 2,
          fields: ['name', 'email', 'type', 'role', 'status'],
        },
        {
          id: 'sec-profile',
          label: 'Profile',
          columns: 1,
          fields: ['job_title'],
        },
      ],
    },
  },
  {
    id: 'lay-user-edit-default',
    object_api_name: 'user',
    api_name: 'user_edit_default',
    label: 'User edit (default)',
    layout_type: 'edit',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-identity',
          label: 'Identity',
          columns: 2,
          fields: ['name', 'email', 'type', 'role', 'status'],
        },
        {
          id: 'sec-profile',
          label: 'Profile',
          columns: 1,
          fields: ['job_title'],
        },
      ],
    },
  },
  {
    id: 'lay-user-list-default',
    object_api_name: 'user',
    api_name: 'user_list_default',
    label: 'User list (default)',
    layout_type: 'list',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-columns',
          label: 'Columns',
          columns: 1,
          fields: ['name', 'email', 'role', 'type', 'status'],
        },
      ],
    },
  },
  // Project layouts
  {
    id: 'lay-project-detail-default',
    object_api_name: 'project',
    api_name: 'project_detail_default',
    label: 'Project detail (default)',
    layout_type: 'detail',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-core',
          label: 'Core',
          columns: 2,
          fields: ['name', 'status', 'priority', 'owner_name'],
        },
        {
          id: 'sec-schedule',
          label: 'Schedule',
          columns: 2,
          fields: ['start_date', 'target_date', 'task_count'],
        },
        {
          id: 'sec-about',
          label: 'About',
          columns: 1,
          fields: ['description'],
        },
      ],
    },
  },
  {
    id: 'lay-project-edit-default',
    object_api_name: 'project',
    api_name: 'project_edit_default',
    label: 'Project edit (default)',
    layout_type: 'edit',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-core',
          label: 'Core',
          columns: 2,
          fields: ['name', 'status', 'priority', 'owner_name'],
        },
        {
          id: 'sec-schedule',
          label: 'Schedule',
          columns: 2,
          fields: ['start_date', 'target_date', 'task_count'],
        },
        {
          id: 'sec-about',
          label: 'About',
          columns: 1,
          fields: ['description'],
        },
      ],
    },
  },
  {
    id: 'lay-project-list-default',
    object_api_name: 'project',
    api_name: 'project_list_default',
    label: 'Project list (default)',
    layout_type: 'list',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-columns',
          label: 'Columns',
          columns: 1,
          fields: ['name', 'status', 'priority', 'owner_name', 'target_date', 'task_count'],
        },
      ],
    },
  },
  // Task layouts
  {
    id: 'lay-task-detail-default',
    object_api_name: 'task',
    api_name: 'task_detail_default',
    label: 'Task detail (default)',
    layout_type: 'detail',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-core',
          label: 'Core',
          columns: 2,
          fields: ['title', 'status', 'priority', 'project_name', 'assignee_name', 'due_date'],
        },
        {
          id: 'sec-about',
          label: 'About',
          columns: 1,
          fields: ['description'],
        },
      ],
    },
  },
  {
    id: 'lay-task-edit-default',
    object_api_name: 'task',
    api_name: 'task_edit_default',
    label: 'Task edit (default)',
    layout_type: 'edit',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-core',
          label: 'Core',
          columns: 2,
          fields: ['title', 'status', 'priority', 'project_name', 'assignee_name', 'due_date'],
        },
        {
          id: 'sec-about',
          label: 'About',
          columns: 1,
          fields: ['description'],
        },
      ],
    },
  },
  {
    id: 'lay-task-list-default',
    object_api_name: 'task',
    api_name: 'task_list_default',
    label: 'Task list (default)',
    layout_type: 'list',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-columns',
          label: 'Columns',
          columns: 1,
          fields: ['title', 'status', 'priority', 'project_name', 'assignee_name', 'due_date'],
        },
      ],
    },
  },
  // Product layouts
  {
    id: 'lay-product-detail-default',
    object_api_name: 'product',
    api_name: 'product_detail_default',
    label: 'Product detail (default)',
    layout_type: 'detail',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-core',
          label: 'Core',
          columns: 2,
          fields: ['name', 'tagline', 'kind', 'status'],
        },
        {
          id: 'sec-about',
          label: 'About',
          columns: 1,
          fields: ['description', 'features'],
        },
      ],
    },
  },
  {
    id: 'lay-product-edit-default',
    object_api_name: 'product',
    api_name: 'product_edit_default',
    label: 'Product edit (default)',
    layout_type: 'edit',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-core',
          label: 'Core',
          columns: 2,
          fields: ['name', 'tagline', 'kind', 'status'],
        },
        {
          id: 'sec-about',
          label: 'About',
          columns: 1,
          fields: ['description', 'features'],
        },
      ],
    },
  },
  {
    id: 'lay-product-list-default',
    object_api_name: 'product',
    api_name: 'product_list_default',
    label: 'Product list (default)',
    layout_type: 'list',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-columns',
          label: 'Columns',
          columns: 1,
          fields: ['name', 'tagline', 'kind', 'status'],
        },
      ],
    },
  },
  // 1.0.14: Records, Assets and Materiel - sections for the asset fields.
  {
    id: 'lay-treasury_records_assets_materiel-edit-default',
    object_api_name: 'treasury_records_assets_materiel',
    api_name: 'treasury_records_assets_materiel_edit_default',
    label: 'Asset edit (default)',
    layout_type: 'edit',
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-asset-identity', label: 'Asset', columns: 2, fields: ['name', 'status', 'asset_category', 'serial_number'] },
        { id: 'sec-asset-purchase', label: 'Purchase', columns: 2, fields: ['purchase_date', 'purchase_price', 'business_use_pct'] },
        { id: 'sec-asset-service', label: 'Service', columns: 2, fields: ['current_odometer', 'next_service_due'] },
        { id: 'sec-asset-documents', label: 'Documents', columns: 1, fields: ['documents', 'file'] },
        { id: 'sec-asset-notes', label: 'Notes', columns: 1, fields: ['description', 'notes'] },
      ],
    },
  },
  // 1.0.14: Vehicle Mileage Log - header sections (the lines are the trips).
  ...(['detail', 'edit'] as const).map((layoutType): LayoutDefinition => ({
    id: `lay-treasury_vehicle_mileage_log-${layoutType}-default`,
    object_api_name: 'treasury_vehicle_mileage_log',
    api_name: `treasury_vehicle_mileage_log_${layoutType}_default`,
    label: `Mileage log ${layoutType} (default)`,
    layout_type: layoutType,
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-mileage-log', label: 'Log', columns: 2, fields: ['name', 'status', 'vehicle_id', 'tax_year', 'starting_odometer'] },
        { id: 'sec-mileage-totals', label: 'Totals', columns: 2, fields: ['total_miles', 'business_miles', 'business_use_pct'] },
        { id: 'sec-mileage-notes', label: 'Notes', columns: 1, fields: ['notes'] },
        { id: 'sec-documents', label: 'Documents', columns: 1, fields: ['documents'] },
      ],
    },
  })),
  // 1.0.29: Stock Receipts and Stock Counts (state_stock.md §6).
  ...(['detail', 'edit'] as const).map((layoutType): LayoutDefinition => ({
    id: `lay-production_stock_receipt-${layoutType}-default`,
    object_api_name: 'production_stock_receipt',
    api_name: `production_stock_receipt_${layoutType}_default`,
    label: `Stock receipt ${layoutType} (default)`,
    layout_type: layoutType,
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-receipt', label: 'Receipt', columns: 2, fields: ['name', 'receipt_number', 'status', 'received_date', 'location_id', 'total_cost'] },
        { id: 'sec-receipt-vendor', label: 'Vendor', columns: 2, fields: ['vendor_org_id', 'vendor_bill_id'] },
        { id: 'sec-receipt-notes', label: 'Notes', columns: 1, fields: ['notes'] },
        { id: 'sec-documents', label: 'Documents', columns: 1, fields: ['documents'] },
      ],
    },
  })),
  ...(['detail', 'edit'] as const).map((layoutType): LayoutDefinition => ({
    id: `lay-production_stock_count-${layoutType}-default`,
    object_api_name: 'production_stock_count',
    api_name: `production_stock_count_${layoutType}_default`,
    label: `Stock count ${layoutType} (default)`,
    layout_type: layoutType,
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-count', label: 'Count', columns: 2, fields: ['name', 'count_number', 'status', 'count_date', 'location_id'] },
        { id: 'sec-count-notes', label: 'Notes', columns: 1, fields: ['notes'] },
        { id: 'sec-documents', label: 'Documents', columns: 1, fields: ['documents'] },
      ],
    },
  })),
  // 1.0.31: Production Runs (state_stock.md §6.2).
  ...(['detail', 'edit'] as const).map((layoutType): LayoutDefinition => ({
    id: `lay-production_run-${layoutType}-default`,
    object_api_name: 'production_run',
    api_name: `production_run_${layoutType}_default`,
    label: `Production run ${layoutType} (default)`,
    layout_type: layoutType,
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-run', label: 'Run', columns: 2, fields: ['name', 'run_number', 'status', 'location_id', 'project_id', 'started_date', 'finished_date'] },
        { id: 'sec-run-made', label: 'What was made', columns: 2, fields: ['product_id', 'quantity_made', 'unit', 'quantity_stock'] },
        { id: 'sec-run-cost', label: 'Cost', columns: 2, fields: ['materials_cost', 'extra_costs', 'total_cost', 'unit_cost'] },
        { id: 'sec-run-notes', label: 'Notes', columns: 1, fields: ['notes'] },
        { id: 'sec-documents', label: 'Documents', columns: 1, fields: ['documents'] },
      ],
    },
  })),
  // 1.0.30: Stock Moves (state_stock.md §6.3).
  ...(['detail', 'edit'] as const).map((layoutType): LayoutDefinition => ({
    id: `lay-production_stock_move-${layoutType}-default`,
    object_api_name: 'production_stock_move',
    api_name: `production_stock_move_${layoutType}_default`,
    label: `Stock move ${layoutType} (default)`,
    layout_type: layoutType,
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-move', label: 'Move', columns: 2, fields: ['name', 'move_number', 'status', 'move_date', 'from_location_id', 'to_location_id'] },
        { id: 'sec-move-notes', label: 'Notes', columns: 1, fields: ['notes'] },
        { id: 'sec-documents', label: 'Documents', columns: 1, fields: ['documents'] },
      ],
    },
  })),
  // 1.0.26: Shipments - header sections (the lines are what is in the boxes).
  ...(['detail', 'edit'] as const).map((layoutType): LayoutDefinition => ({
    id: `lay-production_shipment-${layoutType}-default`,
    object_api_name: 'production_shipment',
    api_name: `production_shipment_${layoutType}_default`,
    label: `Shipment ${layoutType} (default)`,
    layout_type: layoutType,
    version: 1,
    is_default: true,
    body: {
      sections: [
        { id: 'sec-shipment', label: 'Shipment', columns: 2, fields: ['name', 'shipment_number', 'status', 'source_invoice_id', 'project_id', 'units_shipped'] },
        { id: 'sec-shipment-parties', label: 'Customer and addresses', columns: 2, fields: ['customer_org_id', 'ship_to_location_id', 'ship_from_location_id'] },
        { id: 'sec-shipment-delivery', label: 'Delivery', columns: 2, fields: ['ship_date', 'carrier', 'tracking_number', 'box_count', 'delivered_date', 'received_by'] },
        { id: 'sec-shipment-notes', label: 'Notes', columns: 1, fields: ['packing_notes', 'notes'] },
        { id: 'sec-documents', label: 'Documents', columns: 1, fields: ['documents'] },
      ],
    },
  })),
  {
    id: 'lay-environment_stat-detail-default',
    object_api_name: 'statistics',
    api_name: 'environment_stat_detail_default',
    label: 'Statistic header (default)',
    layout_type: 'detail',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-stat-identity',
          label: 'Statistic',
          columns: 2,
          fields: ['name', 'series_mode'],
        },
        {
          id: 'sec-stat-scale',
          label: 'Scale',
          columns: 2,
          fields: ['scale_name', 'scale_start', 'scale_end', 'scale_step'],
        },
        {
          id: 'sec-stat-frequency',
          label: 'Frequency',
          columns: 2,
          fields: ['frequency_type', 'frequency_start', 'frequency_qty', 'start_datetime', 'time_zone', 'period_target', 'slot_target'],
        },
        {
          id: 'sec-stat-source',
          label: 'Source',
          columns: 2,
          fields: ['source_record_type', 'source_read_from', 'source_record_id', 'source_date_field', 'source_value_field', 'source_filter_field', 'source_filter_value', 'source_filter_field_2', 'source_filter_value_2'],
        },
        {
          id: 'sec-stat-audit',
          label: 'Audit',
          columns: 2,
          fields: ['created_by', 'last_modified_by'],
        },
      ],
    },
  },
  {
    id: 'lay-environment_stat-edit-default',
    object_api_name: 'statistics',
    api_name: 'environment_stat_edit_default',
    label: 'Statistic header edit (default)',
    layout_type: 'edit',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-stat-identity',
          label: 'Statistic',
          columns: 2,
          fields: ['name', 'series_mode'],
        },
        {
          id: 'sec-stat-scale',
          label: 'Scale',
          columns: 2,
          fields: ['scale_name', 'scale_start', 'scale_end', 'scale_step'],
        },
        {
          id: 'sec-stat-frequency',
          label: 'Frequency',
          columns: 2,
          fields: ['frequency_type', 'frequency_start', 'frequency_qty', 'start_datetime', 'time_zone', 'period_target', 'slot_target'],
        },
        {
          id: 'sec-stat-source',
          label: 'Source',
          columns: 2,
          fields: ['source_record_type', 'source_read_from', 'source_record_id', 'source_date_field', 'source_value_field', 'source_filter_field', 'source_filter_value', 'source_filter_field_2', 'source_filter_value_2'],
        },
        {
          id: 'sec-stat-audit',
          label: 'Audit',
          columns: 2,
          fields: ['created_by', 'last_modified_by'],
        },
      ],
    },
  },
  {
    id: 'lay-environment_stat-list-default',
    object_api_name: 'statistics',
    api_name: 'environment_stat_list_default',
    label: 'Statistic list (default)',
    layout_type: 'list',
    version: 1,
    is_default: true,
    body: {
      sections: [
        {
          id: 'sec-columns',
          label: 'Columns',
          columns: 1,
          fields: ['name'],
        },
      ],
    },
  },
];


// Faculty / dynamic record baseline fields (I5.6.32 Slice 2.1 #220)
// Unspec seed types removed - fields are created with record types via editor/API.
//
// #218 Zone Pages Live Dynamic Records (COA-locked slice, 2026-08-30):
// fields for the 6 system record types backing the baked-in zone listing tabs.
// Picklist fields wire to existing value sets (zone_project_status,
// zone_task_status, product_category, service_status, integration_kind,
// integration_status). executive_policy is header_lines: header-placed fields
// render in the saveable header form; list-placed fields with show_in_column
// render as lines-table columns (O1 semantics).
// executive_policy and production_product carry explicit text 'status' fields
// (no value set exists for them among the locked 7): ensureObjectForRecordType
// auto-seeds name/status on every registered object, so stating them here keeps
// the seed deterministic instead of relying on runtime mutation.
const facultyRecordFieldSeedBase: FieldDefinition[] = [
  { id: 'fld-executive_policy-name', object_api_name: 'executive_policy', api_name: 'name', label: 'Policy title', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-executive_policy-owner_id', object_api_name: 'executive_policy', api_name: 'owner_id', label: 'Owner', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'communication_staff', sort_order: 31, active: true, zone_role: 'header' },
  { id: 'fld-executive_policy-title', object_api_name: 'executive_policy', api_name: 'title', label: 'Title', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 51, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_policy-status', object_api_name: 'executive_policy', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'draft', value_set_api_name: 'policy_status', lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'header' },
  { id: 'fld-executive_policy-body', object_api_name: 'executive_policy', api_name: 'body', label: 'Body', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 61, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_policy-render_as_html', object_api_name: 'executive_policy', api_name: 'render_as_html', label: 'Render as HTML', data_type: 'boolean', is_system: true, is_required: false, default_value: 'false', value_set_api_name: null, lookup_object_api_name: null, sort_order: 62, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-name', object_api_name: 'executive_project', api_name: 'name', label: 'Project name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true , zone_role: 'header' },
  { id: 'fld-executive_project-status', object_api_name: 'executive_project', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'zone_project_status', lookup_object_api_name: null, sort_order: 20, active: true , zone_role: 'header' },
  { id: 'fld-executive_project-owner_id', object_api_name: 'executive_project', api_name: 'owner_id', label: 'Owner', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'communication_staff', sort_order: 31, active: true, zone_role: 'header' },
  // 1.0.15: one customer per project; a project has many transactions (Transaction -> Project).
  { id: 'fld-executive_project-customer_org_id', object_api_name: 'executive_project', api_name: 'customer_org_id', label: 'Customer', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 15, active: true, zone_role: 'header', organization_list: 'customer' },
  { id: 'fld-executive_project-priority', object_api_name: 'executive_project', api_name: 'priority', label: 'Priority', data_type: 'picklist', is_system: true, is_required: false, default_value: 'normal', value_set_api_name: 'project_priority', lookup_object_api_name: null, sort_order: 25, active: true, zone_role: 'header' },
  { id: 'fld-executive_project-start_date', object_api_name: 'executive_project', api_name: 'start_date', label: 'Start date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 35, active: true, zone_role: 'header' },
  { id: 'fld-executive_project-target_date', object_api_name: 'executive_project', api_name: 'target_date', label: 'Target date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 36, active: true, zone_role: 'header' },
  { id: 'fld-executive_project-description', object_api_name: 'executive_project', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true , zone_role: 'header' },
  { id: 'fld-executive_project-external_id', object_api_name: 'executive_project', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 45, active: true, zone_role: 'header' },
  // Hats (1.0.10, state_hats.md § 1.3): list structure; purposes / know-how /
  // duties are text lists, holders a multi-lookup to Staff.
  { id: 'fld-executive_hat-name', object_api_name: 'executive_hat', api_name: 'name', label: 'Hat name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-executive_hat-status', object_api_name: 'executive_hat', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-executive_hat-holder_ids', object_api_name: 'executive_hat', api_name: 'holder_ids', label: 'Holders', data_type: 'multi_lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'communication_staff', sort_order: 30, active: true },
  { id: 'fld-executive_hat-purposes', object_api_name: 'executive_hat', api_name: 'purposes', label: 'Purposes', data_type: 'text_list', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-executive_hat-know_how', object_api_name: 'executive_hat', api_name: 'know_how', label: 'Know-How', data_type: 'text_list', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-executive_hat-duties', object_api_name: 'executive_hat', api_name: 'duties', label: 'Duties', data_type: 'text_list', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true },
  { id: 'fld-executive_hat-images', object_api_name: 'executive_hat', api_name: 'images', label: 'Images', data_type: 'image_gallery', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true },
  { id: 'fld-production_product-name', object_api_name: 'production_product', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true , zone_role: 'header' },
  { id: 'fld-production_product-tagline', object_api_name: 'production_product', api_name: 'tagline', label: 'Tagline', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 15, active: true, zone_role: 'header' },
  { id: 'fld-production_product-category', object_api_name: 'production_product', api_name: 'category', label: 'Category', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'product_category', lookup_object_api_name: null, sort_order: 20, active: true , zone_role: 'header' },
  { id: 'fld-production_product-description', object_api_name: 'production_product', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true , zone_role: 'header' },
  { id: 'fld-production_product-features', object_api_name: 'production_product', api_name: 'features', label: 'Features', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: true, zone_role: 'header' },
  { id: 'fld-production_product-status', object_api_name: 'production_product', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'product_status', lookup_object_api_name: null, sort_order: 40, active: true , zone_role: 'header' },
  { id: 'fld-production_service-name', object_api_name: 'production_service', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true , zone_role: 'header' },
  { id: 'fld-production_service-status', object_api_name: 'production_service', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'service_status', lookup_object_api_name: null, sort_order: 20, active: true , zone_role: 'header' },
  { id: 'fld-production_service-description', object_api_name: 'production_service', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true , zone_role: 'header' },
  // #185 Slice A (rev E section 7.2 + rev A section 4.2): line fields for the
  // 4 corrected header_lines objects - first lines group per type. zone_role
  // 'list' + show_in_column (policy line-field pattern, #218).
  { id: 'fld-executive_project-task_title', object_api_name: 'executive_project', api_name: 'task_title', label: 'Task', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-task_parent_id', object_api_name: 'executive_project', api_name: 'task_parent_id', label: 'Parent task', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 71, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-task_assignee_id', object_api_name: 'executive_project', api_name: 'task_assignee_id', label: 'Assignee', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'communication_staff', sort_order: 72, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-task_due_date', object_api_name: 'executive_project', api_name: 'task_due_date', label: 'Due date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 73, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-task_percent', object_api_name: 'executive_project', api_name: 'task_percent', label: 'Percent', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 74, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-task_status', object_api_name: 'executive_project', api_name: 'task_status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'todo', value_set_api_name: 'zone_task_status', lookup_object_api_name: null, sort_order: 75, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-executive_project-task_notes', object_api_name: 'executive_project', api_name: 'task_notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 76, active: true, zone_role: 'list', show_in_column: false },
  { id: 'fld-production_product-variant_name', object_api_name: 'production_product', api_name: 'variant_name', label: 'Variant name', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_product-variant_price', object_api_name: 'production_product', api_name: 'variant_price', label: 'Variant price', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_product-sku', object_api_name: 'production_product', api_name: 'sku', label: 'SKU', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 25, active: true, zone_role: 'header' },
  { id: 'fld-production_product-external_id', object_api_name: 'production_product', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'header' },
  { id: 'fld-production_product-organization_id', object_api_name: 'production_product', api_name: 'organization_id', label: 'Organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 22, active: true, zone_role: 'header' },
  { id: 'fld-production_product-product_kind', object_api_name: 'production_product', api_name: 'product_kind', label: 'Kind', data_type: 'picklist', is_system: true, is_required: false, default_value: 'product', value_set_api_name: 'product_kind', lookup_object_api_name: null, sort_order: 21, active: true, zone_role: 'header' },
  { id: 'fld-production_product-currency', object_api_name: 'production_product', api_name: 'currency', label: 'Currency', data_type: 'text', is_system: true, is_required: false, default_value: 'USD', value_set_api_name: null, lookup_object_api_name: null, sort_order: 26, active: true, zone_role: 'header' },
  { id: 'fld-production_product-is_active', object_api_name: 'production_product', api_name: 'is_active', label: 'Active', data_type: 'boolean', is_system: true, is_required: false, default_value: 'true', value_set_api_name: null, lookup_object_api_name: null, sort_order: 41, active: true, zone_role: 'header' },
  // 1.0.29 (state_stock.md §2): what the product is for, its stock unit, its Units and Reorder Levels.
  { id: 'fld-production_product-is_sold', object_api_name: 'production_product', api_name: 'is_sold', label: 'Sold', data_type: 'boolean', is_system: true, is_required: false, default_value: 'true', value_set_api_name: null, lookup_object_api_name: null, sort_order: 42, active: true, zone_role: 'header' },
  { id: 'fld-production_product-is_made', object_api_name: 'production_product', api_name: 'is_made', label: 'Made here', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 43, active: true, zone_role: 'header' },
  { id: 'fld-production_product-is_used', object_api_name: 'production_product', api_name: 'is_used', label: 'Used in production', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 44, active: true, zone_role: 'header' },
  { id: 'fld-production_product-stock_unit', object_api_name: 'production_product', api_name: 'stock_unit', label: 'Stock unit', data_type: 'picklist', is_system: true, is_required: false, default_value: 'each', value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 45, active: true, zone_role: 'header' },
  { id: 'fld-production_product-uom_unit', object_api_name: 'production_product', api_name: 'uom_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: true, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 200, active: true, zone_role: 'list', show_in_column: true, line_group: 'units' },
  { id: 'fld-production_product-uom_factor', object_api_name: 'production_product', api_name: 'uom_factor', label: 'Equals (in stock units)', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 201, active: true, zone_role: 'list', show_in_column: true, line_group: 'units' },
  { id: 'fld-production_product-reorder_location_id', object_api_name: 'production_product', api_name: 'reorder_location_id', label: 'Location', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 210, active: true, zone_role: 'list', show_in_column: true, line_group: 'reorder', lookup_filter: { field: 'holds_stock', value: 'true' } },
  { id: 'fld-production_product-reorder_level', object_api_name: 'production_product', api_name: 'reorder_level', label: 'Reorder level (stock unit)', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 211, active: true, zone_role: 'list', show_in_column: true, line_group: 'reorder' },
  { id: 'fld-production_product-reorder_qty', object_api_name: 'production_product', api_name: 'reorder_qty', label: 'Order quantity', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 212, active: true, zone_role: 'list', show_in_column: true, line_group: 'reorder' },
  // 1.0.31: Bill of Materials (state_stock.md §2): what one of this product is made of.
  { id: 'fld-production_product-bom_product_id', object_api_name: 'production_product', api_name: 'bom_product_id', label: 'Material', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 220, active: true, zone_role: 'list', show_in_column: true, line_group: 'materials', lookup_filter: { field: 'is_used', value: 'true' } },
  { id: 'fld-production_product-bom_qty', object_api_name: 'production_product', api_name: 'bom_qty', label: 'Quantity for one', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 221, active: true, zone_role: 'list', show_in_column: true, line_group: 'materials' },
  { id: 'fld-production_product-bom_unit', object_api_name: 'production_product', api_name: 'bom_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 222, active: true, zone_role: 'list', show_in_column: true, line_group: 'materials', unit_of: { product_field: 'bom_product_id', quantity_field: 'bom_qty', stock_qty_field: 'bom_stock_qty' } },
  { id: 'fld-production_product-bom_stock_qty', object_api_name: 'production_product', api_name: 'bom_stock_qty', label: 'In its stock unit', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 223, active: true, zone_role: 'list', show_in_column: true, read_only: true, line_group: 'materials' },
  { id: 'fld-production_product-bom_notes', object_api_name: 'production_product', api_name: 'bom_notes', label: 'Notes', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 224, active: true, zone_role: 'list', show_in_column: true, line_group: 'materials' },
  { id: 'fld-production_service-rate_item', object_api_name: 'production_service', api_name: 'rate_item', label: 'Rate item', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_service-rate_amount', object_api_name: 'production_service', api_name: 'rate_amount', label: 'Rate amount', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_service-organization_id', object_api_name: 'production_service', api_name: 'organization_id', label: 'Organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 25, active: true, zone_role: 'header' },
  { id: 'fld-production_service-external_id', object_api_name: 'production_service', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'header' },

  // #246 Slice C (rev E section 3, 2026-08-31): fields for the 15 new system
  // record types. All are structure=list, so no zone_role placement (fields
  // render in the tab's New/edit form; first four are the legacy columns).
  // Picklists wire to locked value sets: message_type,
  // treasury_transaction_classification, plus existing record_status / event_kind /
  // knowledge_kind / schedule_kind. name/status stated explicitly per object
  // to keep the seed deterministic against ensureObjectForRecordType
  // auto-seeding (same pattern as executive_policy / production_product).
  { id: 'fld-communication_message-name', object_api_name: 'communication_message', api_name: 'name', label: 'Message subject', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-communication_message-message_type', object_api_name: 'communication_message', api_name: 'message_type', label: 'Message type', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'message_type', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-communication_message-status', object_api_name: 'communication_message', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-communication_message-notes', object_api_name: 'communication_message', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-communication_report-name', object_api_name: 'inspection_report', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-communication_report-status', object_api_name: 'inspection_report', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-communication_report-summary', object_api_name: 'inspection_report', api_name: 'summary', label: 'Summary', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-communication_report-notes', object_api_name: 'inspection_report', api_name: 'notes', label: 'Data', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-custom-name', object_api_name: 'custom', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-custom-notes', object_api_name: 'custom', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-custom-status', object_api_name: 'custom', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-public_html-name', object_api_name: 'page', api_name: 'name', label: 'Title', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-public_html-status', object_api_name: 'page', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-public_html-body_format', object_api_name: 'page', api_name: 'body_format', label: 'Render as', data_type: 'picklist', is_system: true, is_required: false, default_value: 'html', value_set_api_name: 'page_body_format', lookup_object_api_name: null, sort_order: 35, active: true },
  { id: 'fld-public_html-body_html', object_api_name: 'page', api_name: 'body_html', label: 'Body', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-render_driver-name', object_api_name: 'render_driver', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-render_driver-code_key', object_api_name: 'render_driver', api_name: 'code_key', label: 'Code key', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header' },
  { id: 'fld-render_driver-compatible_record_type', object_api_name: 'render_driver', api_name: 'compatible_record_type', label: 'Record type', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'record_type', sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-render_driver-description', object_api_name: 'render_driver', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-render_driver-status', object_api_name: 'render_driver', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header' },
  { id: 'fld-driver_pairing-name', object_api_name: 'driver_pairing', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-driver_pairing-driver_id', object_api_name: 'driver_pairing', api_name: 'driver_id', label: 'Driver', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'render_driver', sort_order: 20, active: true },
  { id: 'fld-driver_pairing-target_record_type', object_api_name: 'driver_pairing', api_name: 'target_record_type', label: 'Record type', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'record_type', sort_order: 30, active: true },
  { id: 'fld-driver_pairing-selection_mode', object_api_name: 'driver_pairing', api_name: 'selection_mode', label: 'Selection Type', data_type: 'picklist', is_system: true, is_required: true, default_value: 'one', value_set_api_name: 'driver_pairing_selection_mode', lookup_object_api_name: null, sort_order: 35, active: true },
  { id: 'fld-driver_pairing-target_record_id', object_api_name: 'driver_pairing', api_name: 'target_record_id', label: 'Record', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'record', sort_order: 40, active: true },
  { id: 'fld-driver_pairing-filter_json', object_api_name: 'driver_pairing', api_name: 'filter_json', label: 'Filter', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 42, active: true },
  { id: 'fld-driver_pairing-status', object_api_name: 'driver_pairing', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 110, active: true },
  { id: 'fld-communication_staff-name', object_api_name: 'communication_staff', api_name: 'name', label: 'Staff member', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-communication_staff-role', object_api_name: 'communication_staff', api_name: 'role', label: 'Role', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'staff_role', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-communication_staff-status', object_api_name: 'communication_staff', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-communication_staff-notes', object_api_name: 'communication_staff', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-communication_staff-organization_id', object_api_name: 'communication_staff', api_name: 'organization_id', label: 'Organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 50, active: true },
  { id: 'fld-communication_staff-external_id', object_api_name: 'communication_staff', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true },
  { id: 'fld-communication_staff-vv_connection_uid', object_api_name: 'communication_staff', api_name: 'vv_connection_uid', label: 'VersaVoice connection uid', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true },
  { id: 'fld-dissemination_sales-name', object_api_name: 'dissemination_sales', api_name: 'name', label: 'Sales item', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-dissemination_sales-status', object_api_name: 'dissemination_sales', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-dissemination_sales-description', object_api_name: 'dissemination_sales', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-dissemination_sales-notes', object_api_name: 'dissemination_sales', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-dissemination_promotion_marketing-name', object_api_name: 'dissemination_promotion_marketing', api_name: 'name', label: 'Campaign name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-dissemination_promotion_marketing-status', object_api_name: 'dissemination_promotion_marketing', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-dissemination_promotion_marketing-description', object_api_name: 'dissemination_promotion_marketing', api_name: 'description', label: 'Content', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-dissemination_promotion_marketing-images', object_api_name: 'dissemination_promotion_marketing', api_name: 'images', label: 'Images', data_type: 'image_gallery', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 35, active: true },
  { id: 'fld-dissemination_promotion_marketing-notes', object_api_name: 'dissemination_promotion_marketing', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-treasury_transaction-name', object_api_name: 'treasury_transaction', api_name: 'name', label: 'Transaction', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-document_kind', object_api_name: 'treasury_transaction', api_name: 'document_kind', label: 'Document kind', data_type: 'picklist', is_system: true, is_required: false, default_value: 'transaction', value_set_api_name: 'document_kind', lookup_object_api_name: null, sort_order: 12, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-document_number', object_api_name: 'treasury_transaction', api_name: 'document_number', label: 'Document number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 13, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-classification', object_api_name: 'treasury_transaction', api_name: 'classification', label: 'Classification', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'treasury_transaction_classification', lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-transaction_date', object_api_name: 'treasury_transaction', api_name: 'transaction_date', label: 'Date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 15, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-due_date', object_api_name: 'treasury_transaction', api_name: 'due_date', label: 'Due date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 16, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-paid_date', object_api_name: 'treasury_transaction', api_name: 'paid_date', label: 'Paid date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 17, active: true, zone_role: 'header' },
  // 1.0.47 (B2): how a payment was made and the time it pays for.
  { id: 'fld-treasury_transaction-payment_reference', object_api_name: 'treasury_transaction', api_name: 'payment_reference', label: 'Payment reference', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 17, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-period_from', object_api_name: 'treasury_transaction', api_name: 'period_from', label: 'Period from', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 19, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-period_to', object_api_name: 'treasury_transaction', api_name: 'period_to', label: 'Period to', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 19, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-expiry_date', object_api_name: 'treasury_transaction', api_name: 'expiry_date', label: 'Expiry date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 18, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-amount', object_api_name: 'treasury_transaction', api_name: 'amount', label: 'Amount', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true, zone_role: 'header', default_formula: 'subtotal + tax_total' },
  // 1.0.15: Subtotal is the total of the lines (Summary); Amount follows Subtotal + Tax until typed (a bill without lines).
  { id: 'fld-treasury_transaction-subtotal', object_api_name: 'treasury_transaction', api_name: 'subtotal', label: 'Subtotal', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 31, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'line_total' } },
  { id: 'fld-treasury_transaction-tax_total', object_api_name: 'treasury_transaction', api_name: 'tax_total', label: 'Tax', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-currency', object_api_name: 'treasury_transaction', api_name: 'currency', label: 'Currency', data_type: 'text', is_system: true, is_required: false, default_value: 'USD', value_set_api_name: null, lookup_object_api_name: null, sort_order: 35, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-category', object_api_name: 'treasury_transaction', api_name: 'category', label: 'Category', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 25, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-status', object_api_name: 'treasury_transaction', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'document_status', lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-issuer_organization_id', object_api_name: 'treasury_transaction', api_name: 'issuer_organization_id', label: 'Issuer', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 44, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-counterparty_organization_id', object_api_name: 'treasury_transaction', api_name: 'counterparty_organization_id', label: 'Counterparty', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 45, active: true, zone_role: 'header', organization_list: { by_field: 'document_kind', lists: { bill: 'vendor', estimate: 'customer', invoice: 'customer', quote: 'customer' } } },
  { id: 'fld-treasury_transaction-converted_from_id', object_api_name: 'treasury_transaction', api_name: 'converted_from_id', label: 'Converted from', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'treasury_transaction', sort_order: 55, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-notes', object_api_name: 'treasury_transaction', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-external_id', object_api_name: 'treasury_transaction', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-line_description', object_api_name: 'treasury_transaction', api_name: 'line_description', label: 'Line description', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-treasury_transaction-line_quantity', object_api_name: 'treasury_transaction', api_name: 'line_quantity', label: 'Quantity', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 71, active: true, zone_role: 'list', show_in_column: true },
  // 1.0.32 (open item OI-12): a line's quantity can be in any of its product's units; VBA keeps it in the stock unit too.
  { id: 'fld-treasury_transaction-line_uom', object_api_name: 'treasury_transaction', api_name: 'line_uom', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 71, active: true, zone_role: 'list', show_in_column: true, unit_of: { product_field: 'line_product_id', quantity_field: 'line_quantity', stock_qty_field: 'line_stock_qty' } },
  { id: 'fld-treasury_transaction-line_stock_qty', object_api_name: 'treasury_transaction', api_name: 'line_stock_qty', label: 'Quantity (stock unit)', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 83, active: true, zone_role: 'list', read_only: true },
  { id: 'fld-treasury_transaction-line_unit_price', object_api_name: 'treasury_transaction', api_name: 'line_unit_price', label: 'Unit price', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 72, active: true, zone_role: 'list', show_in_column: true, default_formula: 'line_unit_cost * (1 + line_markup_pct / 100)' },
  { id: 'fld-treasury_transaction-line_total', object_api_name: 'treasury_transaction', api_name: 'line_total', label: 'Line total', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 73, active: true, zone_role: 'list', show_in_column: true, default_formula: 'line_quantity * line_unit_price' },
  { id: 'fld-treasury_transaction-line_product_id', object_api_name: 'treasury_transaction', api_name: 'line_product_id', label: 'Product', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 74, active: true, zone_role: 'list', show_in_column: true },
  // 1.0.15: project link, BOM costing and vendor-bill matching (state_records_pipeline.md).
  { id: 'fld-treasury_transaction-project_id', object_api_name: 'treasury_transaction', api_name: 'project_id', label: 'Project', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'executive_project', sort_order: 46, active: true, zone_role: 'header' },
  // 1.0.46: the shipment a bill was for (boxes, postage). The shipment lists its bills under Linked from; the bill still names the project.
  { id: 'fld-treasury_transaction-shipment_id', object_api_name: 'treasury_transaction', api_name: 'shipment_id', label: 'Cost of shipment', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_shipment', sort_order: 47, active: true, zone_role: 'header' },
  { id: 'fld-treasury_transaction-cost_total', object_api_name: 'treasury_transaction', api_name: 'cost_total', label: 'Cost total', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 33, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'line_cost' } },
  { id: 'fld-treasury_transaction-margin', object_api_name: 'treasury_transaction', api_name: 'margin', label: 'Margin', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 34, active: true, zone_role: 'header', is_money: true, formula: 'subtotal - cost_total' },
  { id: 'fld-treasury_transaction-margin_pct', object_api_name: 'treasury_transaction', api_name: 'margin_pct', label: 'Margin %', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 35, active: true, zone_role: 'header', formula: 'IF(subtotal > 0, ROUND(margin / subtotal * 100, 1), 0)' },
  { id: 'fld-treasury_transaction-allocated_total', object_api_name: 'treasury_transaction', api_name: 'allocated_total', label: 'Allocated', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 36, active: true, zone_role: 'header', read_only: true },
  { id: 'fld-treasury_transaction-allocated_remaining', object_api_name: 'treasury_transaction', api_name: 'allocated_remaining', label: 'Remaining', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 37, active: true, zone_role: 'header', read_only: true },
  // 1.0.47 (B6): withholding, by what the install enters. Withhold % comes from the payee when a
  // bill is saved; Withheld follows it until typed; Paid out is what the payee receives.
  { id: 'fld-treasury_transaction-withhold_pct', object_api_name: 'treasury_transaction', api_name: 'withhold_pct', label: 'Withhold %', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 38, active: true, zone_role: 'header', taken_from: { lookup_field: 'counterparty_organization_id', field: 'withhold_pct', when: { field: 'document_kind', value: 'bill' } } },
  { id: 'fld-treasury_transaction-withheld', object_api_name: 'treasury_transaction', api_name: 'withheld', label: 'Withheld', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 38, active: true, zone_role: 'header', default_formula: 'IF(withhold_pct > 0, ROUND(amount * withhold_pct / 100, 2))' },
  { id: 'fld-treasury_transaction-paid_out', object_api_name: 'treasury_transaction', api_name: 'paid_out', label: 'Paid out', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 39, active: true, zone_role: 'header', is_money: true, formula: 'IF(withheld > 0, amount - withheld)' },
  { id: 'fld-treasury_transaction-line_vendor_org_id', object_api_name: 'treasury_transaction', api_name: 'line_vendor_org_id', label: 'Vendor', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 75, active: true, zone_role: 'list', show_in_column: true, organization_list: 'vendor' },
  { id: 'fld-treasury_transaction-line_unit_cost', object_api_name: 'treasury_transaction', api_name: 'line_unit_cost', label: 'Unit cost', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 76, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-treasury_transaction-line_markup_pct', object_api_name: 'treasury_transaction', api_name: 'line_markup_pct', label: 'Markup %', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 77, active: true, zone_role: 'list' },
  { id: 'fld-treasury_transaction-line_cost', object_api_name: 'treasury_transaction', api_name: 'line_cost', label: 'Line cost', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 78, active: true, zone_role: 'list', is_money: true, formula: 'line_quantity * line_unit_cost' },
  { id: 'fld-treasury_transaction-line_vendor_bill_id', object_api_name: 'treasury_transaction', api_name: 'line_vendor_bill_id', label: 'Vendor bill', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'treasury_transaction', sort_order: 79, active: true, zone_role: 'list', lookup_filter: { field: 'document_kind', value: 'bill' }, allocation: { amount_field: 'line_actual_cost', target_total_field: 'amount', target_allocated_field: 'allocated_total', target_remaining_field: 'allocated_remaining' } },
  { id: 'fld-treasury_transaction-line_actual_cost', object_api_name: 'treasury_transaction', api_name: 'line_actual_cost', label: 'Actual cost', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 80, active: true, zone_role: 'list', default_formula: 'line_cost' },
  { id: 'fld-treasury_transaction-line_variance', object_api_name: 'treasury_transaction', api_name: 'line_variance', label: 'Variance', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 81, active: true, zone_role: 'list', is_money: true, formula: 'line_actual_cost - line_cost' },
  // 1.0.30: a line that prints on the document but is never shipped (e.g. the parts of an assembled product listed at no charge).
  { id: 'fld-treasury_transaction-line_info_only', object_api_name: 'treasury_transaction', api_name: 'line_info_only', label: 'Information only (not shipped)', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 82, active: true, zone_role: 'list' },
  { id: 'fld-treasury_records_assets_materiel-name', object_api_name: 'treasury_records_assets_materiel', api_name: 'name', label: 'Item', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-treasury_records_assets_materiel-status', object_api_name: 'treasury_records_assets_materiel', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-treasury_records_assets_materiel-description', object_api_name: 'treasury_records_assets_materiel', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-treasury_records_assets_materiel-notes', object_api_name: 'treasury_records_assets_materiel', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-treasury_records_assets_materiel-file', object_api_name: 'treasury_records_assets_materiel', api_name: 'file', label: 'File', data_type: 'file', is_system: true, is_required: false, default_value: null, value_set_api_name: 'file_mime', lookup_object_api_name: null, sort_order: 50, active: true },
  // 1.0.14: asset fields (vehicles, equipment, computers...) and paperwork.
  { id: 'fld-treasury_records_assets_materiel-asset_category', object_api_name: 'treasury_records_assets_materiel', api_name: 'asset_category', label: 'Asset category', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'asset_category', lookup_object_api_name: null, sort_order: 22, active: true },
  { id: 'fld-treasury_records_assets_materiel-serial_number', object_api_name: 'treasury_records_assets_materiel', api_name: 'serial_number', label: 'VIN / Serial number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 24, active: true },
  { id: 'fld-treasury_records_assets_materiel-purchase_date', object_api_name: 'treasury_records_assets_materiel', api_name: 'purchase_date', label: 'Purchase date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true },
  { id: 'fld-treasury_records_assets_materiel-purchase_price', object_api_name: 'treasury_records_assets_materiel', api_name: 'purchase_price', label: 'Purchase price', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 62, active: true },
  { id: 'fld-treasury_records_assets_materiel-business_use_pct', object_api_name: 'treasury_records_assets_materiel', api_name: 'business_use_pct', label: 'Business use %', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 64, active: true },
  { id: 'fld-treasury_records_assets_materiel-current_odometer', object_api_name: 'treasury_records_assets_materiel', api_name: 'current_odometer', label: 'Current odometer', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 66, active: true },
  { id: 'fld-treasury_records_assets_materiel-next_service_due', object_api_name: 'treasury_records_assets_materiel', api_name: 'next_service_due', label: 'Next service due', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 68, active: true },
  { id: 'fld-treasury_records_assets_materiel-documents', object_api_name: 'treasury_records_assets_materiel', api_name: 'documents', label: 'Documents & Photos', data_type: 'attachments', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 45, active: true },
  // 1.0.14: Vehicle Mileage Log (header + one line per trip or day). Summary fields total the lines.
  { id: 'fld-treasury_vehicle_mileage_log-name', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'name', label: 'Log name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-treasury_vehicle_mileage_log-status', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header' },
  { id: 'fld-treasury_vehicle_mileage_log-vehicle_id', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'vehicle_id', label: 'Vehicle', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'treasury_records_assets_materiel', sort_order: 30, active: true, zone_role: 'header' },
  { id: 'fld-treasury_vehicle_mileage_log-tax_year', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'tax_year', label: 'Tax year', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-treasury_vehicle_mileage_log-starting_odometer', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'starting_odometer', label: 'Starting odometer', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-treasury_vehicle_mileage_log-total_miles', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'total_miles', label: 'Total miles', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'trip_miles' } },
  { id: 'fld-treasury_vehicle_mileage_log-business_miles', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'business_miles', label: 'Business miles', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 62, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'trip_miles', filter_field: 'trip_business', filter_value: 'true' } },
  { id: 'fld-treasury_vehicle_mileage_log-business_use_pct', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'business_use_pct', label: 'Business use %', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 64, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'trip_miles', filter_field: 'trip_business', filter_value: 'true', percent_of: 'total_miles' } },
  { id: 'fld-treasury_vehicle_mileage_log-notes', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'header' },
  { id: 'fld-treasury_vehicle_mileage_log-trip_date', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_date', label: 'Date', data_type: 'date', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 100, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-treasury_vehicle_mileage_log-trip_start_odometer', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_start_odometer', label: 'Start odometer', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list' },
  { id: 'fld-treasury_vehicle_mileage_log-trip_end_odometer', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_end_odometer', label: 'End odometer', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 120, active: true, zone_role: 'list' },
  { id: 'fld-treasury_vehicle_mileage_log-trip_miles', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_miles', label: 'Miles', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 130, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-treasury_vehicle_mileage_log-trip_business', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_business', label: 'Business use', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 140, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-treasury_vehicle_mileage_log-trip_business_org_id', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_business_org_id', label: 'Business', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 150, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-treasury_vehicle_mileage_log-trip_purpose', object_api_name: 'treasury_vehicle_mileage_log', api_name: 'trip_purpose', label: 'Purpose / destination', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 160, active: true, zone_role: 'list', show_in_column: true },
  // 1.0.26: Shipments (Production, state_shipments.md). One shipment per box run of an
  // invoice: Ordered / Shipped before / Shipped / Backordered per line; Ship to offers only
  // the Customer's Locations; Shipment number SH-0001 is given on create (auto_number).
  { id: 'fld-production_shipment-name', object_api_name: 'production_shipment', api_name: 'name', label: 'Shipment', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_shipment-shipment_number', object_api_name: 'production_shipment', api_name: 'shipment_number', label: 'Shipment number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 12, active: true, zone_role: 'header', auto_number: { prefix: 'SH-', digits: 4 }, show_in_column: true },
  { id: 'fld-production_shipment-status', object_api_name: 'production_shipment', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'draft', value_set_api_name: 'shipment_status', lookup_object_api_name: null, sort_order: 14, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_shipment-customer_org_id', object_api_name: 'production_shipment', api_name: 'customer_org_id', label: 'Customer', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 20, active: true, zone_role: 'header', show_in_column: true, organization_list: 'customer' },
  { id: 'fld-production_shipment-ship_to_location_id', object_api_name: 'production_shipment', api_name: 'ship_to_location_id', label: 'Ship to', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 22, active: true, zone_role: 'header', lookup_filter: { field: '', value: '', from_field: 'customer_org_id', bridge: 'location_organization' }, show_in_column: true },
  { id: 'fld-production_shipment-ship_from_location_id', object_api_name: 'production_shipment', api_name: 'ship_from_location_id', label: 'Ship from', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 24, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-source_invoice_id', object_api_name: 'production_shipment', api_name: 'source_invoice_id', label: 'Invoice', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'treasury_transaction', sort_order: 26, active: true, zone_role: 'header', lookup_filter: { field: 'document_kind', value: 'invoice' } },
  { id: 'fld-production_shipment-project_id', object_api_name: 'production_shipment', api_name: 'project_id', label: 'Project', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'executive_project', sort_order: 28, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-ship_date', object_api_name: 'production_shipment', api_name: 'ship_date', label: 'Ship date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_shipment-delivered_date', object_api_name: 'production_shipment', api_name: 'delivered_date', label: 'Delivered date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-carrier', object_api_name: 'production_shipment', api_name: 'carrier', label: 'Carrier', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-tracking_number', object_api_name: 'production_shipment', api_name: 'tracking_number', label: 'Tracking number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 42, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_shipment-box_count', object_api_name: 'production_shipment', api_name: 'box_count', label: 'Boxes', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 44, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-received_by', object_api_name: 'production_shipment', api_name: 'received_by', label: 'Received by', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 46, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-units_shipped', object_api_name: 'production_shipment', api_name: 'units_shipped', label: 'Units shipped', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 48, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'line_stock_qty' }, show_in_column: true },
  { id: 'fld-production_shipment-packing_notes', object_api_name: 'production_shipment', api_name: 'packing_notes', label: 'Packing notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-notes', object_api_name: 'production_shipment', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 52, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-external_id', object_api_name: 'production_shipment', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header' },
  { id: 'fld-production_shipment-line_product_id', object_api_name: 'production_shipment', api_name: 'line_product_id', label: 'Product', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 100, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_shipment-line_sku', object_api_name: 'production_shipment', api_name: 'line_sku', label: 'SKU / variant', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 105, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_shipment-line_description', object_api_name: 'production_shipment', api_name: 'line_description', label: 'Description', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_shipment-line_qty_ordered', object_api_name: 'production_shipment', api_name: 'line_qty_ordered', label: 'Ordered', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 120, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_shipment-line_qty_previous', object_api_name: 'production_shipment', api_name: 'line_qty_previous', label: 'Shipped before', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 125, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_shipment-line_qty_shipped', object_api_name: 'production_shipment', api_name: 'line_qty_shipped', label: 'Shipped', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 130, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_shipment-line_uom', object_api_name: 'production_shipment', api_name: 'line_uom', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 131, active: true, zone_role: 'list', show_in_column: true, unit_of: { product_field: 'line_product_id', quantity_field: 'line_qty_shipped', stock_qty_field: 'line_stock_qty' } },
  { id: 'fld-production_shipment-line_stock_qty', object_api_name: 'production_shipment', api_name: 'line_stock_qty', label: 'Shipped (stock unit)', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 132, active: true, zone_role: 'list', read_only: true },
  { id: 'fld-production_shipment-line_qty_backordered', object_api_name: 'production_shipment', api_name: 'line_qty_backordered', label: 'Backordered', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 135, active: true, zone_role: 'list', show_in_column: true, formula: 'MAX(0, line_qty_ordered - line_qty_previous - line_qty_shipped)' },
  { id: 'fld-production_shipment-line_box', object_api_name: 'production_shipment', api_name: 'line_box', label: 'Box', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 140, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_shipment-line_source_line_id', object_api_name: 'production_shipment', api_name: 'line_source_line_id', label: 'Invoice line', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 150, active: true, zone_role: 'list', read_only: true },
  // 1.0.29: Stock Receipts (state_stock.md §6.1).
  { id: 'fld-production_stock_receipt-name', object_api_name: 'production_stock_receipt', api_name: 'name', label: 'Receipt', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_receipt-receipt_number', object_api_name: 'production_stock_receipt', api_name: 'receipt_number', label: 'Receipt number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 12, active: true, zone_role: 'header', auto_number: { prefix: 'SR-', digits: 4 }, show_in_column: true },
  { id: 'fld-production_stock_receipt-status', object_api_name: 'production_stock_receipt', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'draft', value_set_api_name: 'receipt_status', lookup_object_api_name: null, sort_order: 14, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_receipt-received_date', object_api_name: 'production_stock_receipt', api_name: 'received_date', label: 'Received date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 16, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_receipt-location_id', object_api_name: 'production_stock_receipt', api_name: 'location_id', label: 'Location', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 18, active: true, zone_role: 'header', show_in_column: true, lookup_filter: { field: 'holds_stock', value: 'true' } },
  { id: 'fld-production_stock_receipt-vendor_org_id', object_api_name: 'production_stock_receipt', api_name: 'vendor_org_id', label: 'Vendor', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 20, active: true, zone_role: 'header', show_in_column: true, organization_list: 'vendor' },
  { id: 'fld-production_stock_receipt-vendor_bill_id', object_api_name: 'production_stock_receipt', api_name: 'vendor_bill_id', label: 'Vendor bill', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'treasury_transaction', sort_order: 22, active: true, zone_role: 'header', lookup_filter: { field: 'document_kind', value: 'bill' } },
  { id: 'fld-production_stock_receipt-total_cost', object_api_name: 'production_stock_receipt', api_name: 'total_cost', label: 'Total cost', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'line_cost' }, show_in_column: true },
  { id: 'fld-production_stock_receipt-notes', object_api_name: 'production_stock_receipt', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-production_stock_receipt-external_id', object_api_name: 'production_stock_receipt', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-production_stock_receipt-line_product_id', object_api_name: 'production_stock_receipt', api_name: 'line_product_id', label: 'Product', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 100, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_receipt-line_qty', object_api_name: 'production_stock_receipt', api_name: 'line_qty', label: 'Quantity', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 102, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_receipt-line_unit', object_api_name: 'production_stock_receipt', api_name: 'line_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 104, active: true, zone_role: 'list', show_in_column: true, unit_of: { product_field: 'line_product_id', quantity_field: 'line_qty', stock_qty_field: 'line_stock_qty' } },
  { id: 'fld-production_stock_receipt-line_unit_cost', object_api_name: 'production_stock_receipt', api_name: 'line_unit_cost', label: 'Unit cost', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 106, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_receipt-line_cost', object_api_name: 'production_stock_receipt', api_name: 'line_cost', label: 'Line cost', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 108, active: true, zone_role: 'list', show_in_column: true, is_money: true, formula: 'line_qty * line_unit_cost' },
  { id: 'fld-production_stock_receipt-line_stock_qty', object_api_name: 'production_stock_receipt', api_name: 'line_stock_qty', label: 'In stock unit', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_stock_receipt-line_source_line_id', object_api_name: 'production_stock_receipt', api_name: 'line_source_line_id', label: 'Bill line', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 112, active: true, zone_role: 'list', read_only: true },
  // 1.0.29: Stock Counts (state_stock.md §6.4).
  { id: 'fld-production_stock_count-name', object_api_name: 'production_stock_count', api_name: 'name', label: 'Count', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_count-count_number', object_api_name: 'production_stock_count', api_name: 'count_number', label: 'Count number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 12, active: true, zone_role: 'header', auto_number: { prefix: 'SC-', digits: 4 }, show_in_column: true },
  { id: 'fld-production_stock_count-status', object_api_name: 'production_stock_count', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'counting', value_set_api_name: 'count_status', lookup_object_api_name: null, sort_order: 14, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_count-count_date', object_api_name: 'production_stock_count', api_name: 'count_date', label: 'Count date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 16, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_count-location_id', object_api_name: 'production_stock_count', api_name: 'location_id', label: 'Location', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 18, active: true, zone_role: 'header', show_in_column: true, lookup_filter: { field: 'holds_stock', value: 'true' } },
  { id: 'fld-production_stock_count-notes', object_api_name: 'production_stock_count', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-production_stock_count-external_id', object_api_name: 'production_stock_count', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-production_stock_count-line_product_id', object_api_name: 'production_stock_count', api_name: 'line_product_id', label: 'Product', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 100, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_count-line_counted', object_api_name: 'production_stock_count', api_name: 'line_counted', label: 'Counted', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 102, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_count-line_unit', object_api_name: 'production_stock_count', api_name: 'line_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 104, active: true, zone_role: 'list', show_in_column: true, unit_of: { product_field: 'line_product_id', quantity_field: 'line_counted', stock_qty_field: 'line_stock_qty' } },
  { id: 'fld-production_stock_count-line_stock_qty', object_api_name: 'production_stock_count', api_name: 'line_stock_qty', label: 'Counted (stock unit)', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 106, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_stock_count-line_on_hand', object_api_name: 'production_stock_count', api_name: 'line_on_hand', label: 'On hand', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 108, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_stock_count-line_difference', object_api_name: 'production_stock_count', api_name: 'line_difference', label: 'Difference', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list', show_in_column: true, formula: 'line_stock_qty - line_on_hand' },
  { id: 'fld-production_stock_count-line_unit_cost', object_api_name: 'production_stock_count', api_name: 'line_unit_cost', label: 'Cost per stock unit (new stock)', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 112, active: true, zone_role: 'list', show_in_column: true },
  // 1.0.31: Production Runs (state_stock.md §6.2).
  { id: 'fld-production_run-name', object_api_name: 'production_run', api_name: 'name', label: 'Run', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_run-run_number', object_api_name: 'production_run', api_name: 'run_number', label: 'Run number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 12, active: true, zone_role: 'header', auto_number: { prefix: 'PR-', digits: 4 }, show_in_column: true },
  { id: 'fld-production_run-status', object_api_name: 'production_run', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'planned', value_set_api_name: 'run_status', lookup_object_api_name: null, sort_order: 14, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_run-product_id', object_api_name: 'production_run', api_name: 'product_id', label: 'Product', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 16, active: true, zone_role: 'header', show_in_column: true, lookup_filter: { field: 'is_made', value: 'true' } },
  { id: 'fld-production_run-quantity_made', object_api_name: 'production_run', api_name: 'quantity_made', label: 'Quantity made', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 18, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_run-unit', object_api_name: 'production_run', api_name: 'unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header', unit_of: { product_field: 'product_id', quantity_field: 'quantity_made', stock_qty_field: 'quantity_stock' } },
  { id: 'fld-production_run-quantity_stock', object_api_name: 'production_run', api_name: 'quantity_stock', label: 'Made (stock unit)', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 22, active: true, zone_role: 'header', read_only: true },
  { id: 'fld-production_run-location_id', object_api_name: 'production_run', api_name: 'location_id', label: 'Location', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 24, active: true, zone_role: 'header', show_in_column: true, lookup_filter: { field: 'holds_stock', value: 'true' } },
  // 1.0.46: the project the goods were made for. Its Money counts the run's Total cost as Made.
  { id: 'fld-production_run-project_id', object_api_name: 'production_run', api_name: 'project_id', label: 'Project', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'executive_project', sort_order: 25, active: true, zone_role: 'header' },
  { id: 'fld-production_run-started_date', object_api_name: 'production_run', api_name: 'started_date', label: 'Started', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 26, active: true, zone_role: 'header' },
  { id: 'fld-production_run-finished_date', object_api_name: 'production_run', api_name: 'finished_date', label: 'Finished', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 28, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_run-materials_cost', object_api_name: 'production_run', api_name: 'materials_cost', label: 'Materials cost', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true, zone_role: 'header', read_only: true },
  { id: 'fld-production_run-extra_costs', object_api_name: 'production_run', api_name: 'extra_costs', label: 'Extra costs', data_type: 'summary', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: true, zone_role: 'header', summary: { aggregate: 'sum', source_field: 'cost_amount' } },
  { id: 'fld-production_run-total_cost', object_api_name: 'production_run', api_name: 'total_cost', label: 'Total cost', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 34, active: true, zone_role: 'header', read_only: true, show_in_column: true },
  { id: 'fld-production_run-unit_cost', object_api_name: 'production_run', api_name: 'unit_cost', label: 'Cost per stock unit', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 36, active: true, zone_role: 'header', read_only: true },
  { id: 'fld-production_run-notes', object_api_name: 'production_run', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-production_run-external_id', object_api_name: 'production_run', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-production_run-material_product_id', object_api_name: 'production_run', api_name: 'material_product_id', label: 'Material', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 100, active: true, zone_role: 'list', show_in_column: true, lookup_filter: { field: 'is_used', value: 'true' } },
  { id: 'fld-production_run-material_planned_qty', object_api_name: 'production_run', api_name: 'material_planned_qty', label: 'Planned', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 102, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_run-material_used_qty', object_api_name: 'production_run', api_name: 'material_used_qty', label: 'Used', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 104, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_run-material_unit', object_api_name: 'production_run', api_name: 'material_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 106, active: true, zone_role: 'list', show_in_column: true, unit_of: { product_field: 'material_product_id', quantity_field: 'material_used_qty', stock_qty_field: 'material_stock_qty' } },
  { id: 'fld-production_run-material_stock_qty', object_api_name: 'production_run', api_name: 'material_stock_qty', label: 'Used (stock unit)', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 108, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_run-material_cost', object_api_name: 'production_run', api_name: 'material_cost', label: 'Cost', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  { id: 'fld-production_run-cost_description', object_api_name: 'production_run', api_name: 'cost_description', label: 'Description', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 200, active: true, zone_role: 'list', show_in_column: true, line_group: 'costs' },
  { id: 'fld-production_run-cost_qty', object_api_name: 'production_run', api_name: 'cost_qty', label: 'Quantity', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 202, active: true, zone_role: 'list', show_in_column: true, line_group: 'costs' },
  { id: 'fld-production_run-cost_unit', object_api_name: 'production_run', api_name: 'cost_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 204, active: true, zone_role: 'list', show_in_column: true, line_group: 'costs' },
  { id: 'fld-production_run-cost_rate', object_api_name: 'production_run', api_name: 'cost_rate', label: 'Rate', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 206, active: true, zone_role: 'list', show_in_column: true, line_group: 'costs' },
  { id: 'fld-production_run-cost_amount', object_api_name: 'production_run', api_name: 'cost_amount', label: 'Amount', data_type: 'formula', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 208, active: true, zone_role: 'list', show_in_column: true, line_group: 'costs', is_money: true, formula: 'cost_qty * cost_rate' },
  // 1.0.30: Stock Moves (state_stock.md §6.3).
  { id: 'fld-production_stock_move-name', object_api_name: 'production_stock_move', api_name: 'name', label: 'Move', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_move-move_number', object_api_name: 'production_stock_move', api_name: 'move_number', label: 'Move number', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 12, active: true, zone_role: 'header', auto_number: { prefix: 'SM-', digits: 4 }, show_in_column: true },
  { id: 'fld-production_stock_move-status', object_api_name: 'production_stock_move', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'draft', value_set_api_name: 'move_status', lookup_object_api_name: null, sort_order: 14, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_move-move_date', object_api_name: 'production_stock_move', api_name: 'move_date', label: 'Move date', data_type: 'date', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 16, active: true, zone_role: 'header', show_in_column: true },
  { id: 'fld-production_stock_move-from_location_id', object_api_name: 'production_stock_move', api_name: 'from_location_id', label: 'From', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 18, active: true, zone_role: 'header', show_in_column: true, lookup_filter: { field: 'holds_stock', value: 'true' } },
  { id: 'fld-production_stock_move-to_location_id', object_api_name: 'production_stock_move', api_name: 'to_location_id', label: 'To', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'location', sort_order: 20, active: true, zone_role: 'header', show_in_column: true, lookup_filter: { field: 'holds_stock', value: 'true' } },
  { id: 'fld-production_stock_move-notes', object_api_name: 'production_stock_move', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-production_stock_move-external_id', object_api_name: 'production_stock_move', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-production_stock_move-line_product_id', object_api_name: 'production_stock_move', api_name: 'line_product_id', label: 'Product', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'production_product', sort_order: 100, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_move-line_qty', object_api_name: 'production_stock_move', api_name: 'line_qty', label: 'Quantity', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 102, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-production_stock_move-line_unit', object_api_name: 'production_stock_move', api_name: 'line_unit', label: 'Unit', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'unit_of_measure', lookup_object_api_name: null, sort_order: 104, active: true, zone_role: 'list', show_in_column: true, unit_of: { product_field: 'line_product_id', quantity_field: 'line_qty', stock_qty_field: 'line_stock_qty' } },
  { id: 'fld-production_stock_move-line_stock_qty', object_api_name: 'production_stock_move', api_name: 'line_stock_qty', label: 'In stock unit', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 106, active: true, zone_role: 'list', show_in_column: true, read_only: true },
  // 1.0.27: Print templates (Custom Records, state_printing.md): what a record type prints with.
  { id: 'fld-print_template-name', object_api_name: 'print_template', api_name: 'name', label: 'Template', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-print_template-status', object_api_name: 'print_template', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 12, active: true },
  { id: 'fld-print_template-target_record_type', object_api_name: 'print_template', api_name: 'target_record_type', label: 'Prints', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'record_type', sort_order: 14, active: true },
  { id: 'fld-print_template-sort_order', object_api_name: 'print_template', api_name: 'sort_order', label: 'Order', data_type: 'number', is_system: true, is_required: false, default_value: '10', value_set_api_name: null, lookup_object_api_name: null, sort_order: 16, active: true },
  { id: 'fld-print_template-use_when_field', object_api_name: 'print_template', api_name: 'use_when_field', label: 'Use when field', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 18, active: true },
  { id: 'fld-print_template-use_when_value', object_api_name: 'print_template', api_name: 'use_when_value', label: 'equals', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-print_template-page_size', object_api_name: 'print_template', api_name: 'page_size', label: 'Paper', data_type: 'picklist', is_system: true, is_required: false, default_value: 'letter', value_set_api_name: 'print_page_size', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-print_template-orientation', object_api_name: 'print_template', api_name: 'orientation', label: 'Orientation', data_type: 'picklist', is_system: true, is_required: false, default_value: 'portrait', value_set_api_name: 'print_orientation', lookup_object_api_name: null, sort_order: 32, active: true },
  { id: 'fld-print_template-margin_mm', object_api_name: 'print_template', api_name: 'margin_mm', label: 'Margins (mm)', data_type: 'number', is_system: true, is_required: false, default_value: '15', value_set_api_name: null, lookup_object_api_name: null, sort_order: 34, active: true },
  { id: 'fld-print_template-font', object_api_name: 'print_template', api_name: 'font', label: 'Font', data_type: 'picklist', is_system: true, is_required: false, default_value: 'helvetica', value_set_api_name: 'print_font', lookup_object_api_name: null, sort_order: 36, active: true },
  { id: 'fld-print_template-layout', object_api_name: 'print_template', api_name: 'layout', label: 'Layout (JSON)', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-print_template-notes', object_api_name: 'print_template', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-print_template-shipped_key', object_api_name: 'print_template', api_name: 'shipped_key', label: 'Shipped as', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, read_only: true },
  { id: 'fld-print_template-shipped_hash', object_api_name: 'print_template', api_name: 'shipped_hash', label: 'Shipped content', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 62, active: false, read_only: true, internal: 'How VBA tells a template still as shipped from one edited on the install (print/pack.ts).' },
  { id: 'fld-qualification_examination-name', object_api_name: 'qualification_examination', api_name: 'name', label: 'Examination', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-qualification_examination-status', object_api_name: 'qualification_examination', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-qualification_examination-notes', object_api_name: 'qualification_examination', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-qualification_review-name', object_api_name: 'qualification_review', api_name: 'name', label: 'Review', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-qualification_review-status', object_api_name: 'qualification_review', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-qualification_review-notes', object_api_name: 'qualification_review', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-qualification_certifications_awards-name', object_api_name: 'qualification_certifications_awards', api_name: 'name', label: 'Certification or award', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-qualification_certifications_awards-status', object_api_name: 'qualification_certifications_awards', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-qualification_certifications_awards-notes', object_api_name: 'qualification_certifications_awards', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-contact-name', object_api_name: 'contact', api_name: 'name', label: 'Contact name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-contact-status', object_api_name: 'contact', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 15, active: true },
  { id: 'fld-contact-contact_kind', object_api_name: 'contact', api_name: 'contact_kind', label: 'Contact kind', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'contact_kind', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-contact-email', object_api_name: 'contact', api_name: 'email', label: 'Email', data_type: 'email', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-contact-phone', object_api_name: 'contact', api_name: 'phone', label: 'Phone', data_type: 'phone', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-contact-organization', object_api_name: 'contact', api_name: 'organization', label: 'Organization name', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-contact-organization_id', object_api_name: 'contact', api_name: 'organization_id', label: 'Organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 55, active: true },
  { id: 'fld-contact-external_id', object_api_name: 'contact', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true },
  { id: 'fld-contact-vv_connection_uid', object_api_name: 'contact', api_name: 'vv_connection_uid', label: 'VersaVoice connection uid', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 80, active: true },
  { id: 'fld-contact-email_label', object_api_name: 'contact', api_name: 'email_label', label: 'Email label', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: true },
  { id: 'fld-contact-is_primary', object_api_name: 'contact', api_name: 'is_primary', label: 'Primary', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 33, active: true },
  { id: 'fld-organization-name', object_api_name: 'organization', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-organization-org_type', object_api_name: 'organization', api_name: 'org_type', label: 'Organization type', data_type: 'picklist', is_system: true, is_required: false, default_value: 'internal', value_set_api_name: 'org_type', lookup_object_api_name: null, sort_order: 20, active: false, retired: { in: '1.0.53', use: 'Tick the lists the organization is in: Branch, Customer, Partner, Vendor (is_branch, is_customer, is_partner, is_vendor). One organization can be in several.' } },
  // 1.0.53 (state_zone_erd.md statements 3 to 5): the four Collaboration lists an organization is in. Alphabetical.
  { id: 'fld-organization-is_branch', object_api_name: 'organization', api_name: 'is_branch', label: 'Branch', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 21, active: true },
  { id: 'fld-organization-is_customer', object_api_name: 'organization', api_name: 'is_customer', label: 'Customer', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 22, active: true },
  { id: 'fld-organization-is_partner', object_api_name: 'organization', api_name: 'is_partner', label: 'Partner', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 23, active: true },
  { id: 'fld-organization-is_vendor', object_api_name: 'organization', api_name: 'is_vendor', label: 'Vendor', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 24, active: true },
  { id: 'fld-organization-is_person', object_api_name: 'organization', api_name: 'is_person', label: 'Person organization', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-organization-parent_organization_id', object_api_name: 'organization', api_name: 'parent_organization_id', label: 'Parent organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 40, active: true },
  { id: 'fld-organization-slug', object_api_name: 'organization', api_name: 'slug', label: 'Slug', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-organization-is_active', object_api_name: 'organization', api_name: 'is_active', label: 'Active', data_type: 'boolean', is_system: true, is_required: false, default_value: 'true', value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true },
  { id: 'fld-organization-logo_url', object_api_name: 'organization', api_name: 'logo_url', label: 'Logo', data_type: 'url', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true },
  { id: 'fld-organization-notes', object_api_name: 'organization', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 80, active: true },
  { id: 'fld-organization-phone', object_api_name: 'organization', api_name: 'phone', label: 'Phone', data_type: 'phone', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 82, active: true },
  { id: 'fld-organization-email', object_api_name: 'organization', api_name: 'email', label: 'Email', data_type: 'email', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 84, active: true },
  { id: 'fld-organization-external_id', object_api_name: 'organization', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 90, active: true },
  // 1.0.47 (state_payee_payments_project_costs.md §4.2, B1 and B6): what is kept about a person or
  // organization paid for work. The signed tax form goes in Documents & Photos.
  { id: 'fld-organization-payee_kind', object_api_name: 'organization', api_name: 'payee_kind', label: 'Payee kind', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'payee_kind', lookup_object_api_name: null, sort_order: 100, active: true },
  { id: 'fld-organization-tax_form', object_api_name: 'organization', api_name: 'tax_form', label: 'Tax form', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 102, active: true },
  { id: 'fld-organization-tax_form_status', object_api_name: 'organization', api_name: 'tax_form_status', label: 'Tax form status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'tax_form_status', lookup_object_api_name: null, sort_order: 104, active: true },
  { id: 'fld-organization-pay_rate', object_api_name: 'organization', api_name: 'pay_rate', label: 'Rate', data_type: 'currency', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 106, active: true },
  { id: 'fld-organization-pay_rate_per', object_api_name: 'organization', api_name: 'pay_rate_per', label: 'Rate per', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'pay_rate_per', lookup_object_api_name: null, sort_order: 108, active: true },
  { id: 'fld-organization-paid_by', object_api_name: 'organization', api_name: 'paid_by', label: 'Paid by', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'paid_by', lookup_object_api_name: null, sort_order: 110, active: true },
  { id: 'fld-organization-withhold_pct', object_api_name: 'organization', api_name: 'withhold_pct', label: 'Withhold %', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 112, active: true },
  { id: 'fld-contact-notes', object_api_name: 'contact', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true },
  { id: 'fld-location-name', object_api_name: 'location', api_name: 'name', label: 'Label', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-location-address', object_api_name: 'location', api_name: 'address', label: 'Address', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-location-country', object_api_name: 'location', api_name: 'country', label: 'Country', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-location-status', object_api_name: 'location', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-location-notes', object_api_name: 'location', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-location-line_1', object_api_name: 'location', api_name: 'line_1', label: 'Address line 1', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 22, active: true },
  { id: 'fld-location-line_2', object_api_name: 'location', api_name: 'line_2', label: 'Address line 2', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 24, active: true },
  { id: 'fld-location-city', object_api_name: 'location', api_name: 'city', label: 'City', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 26, active: true },
  { id: 'fld-location-state', object_api_name: 'location', api_name: 'state', label: 'State', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 28, active: true },
  { id: 'fld-location-postal_code', object_api_name: 'location', api_name: 'postal_code', label: 'Postal code', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 29, active: true },
  { id: 'fld-location-phone', object_api_name: 'location', api_name: 'phone', label: 'Phone', data_type: 'phone', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 31, active: true },
  { id: 'fld-location-email', object_api_name: 'location', api_name: 'email', label: 'Email', data_type: 'email', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 33, active: true },
  // 1.0.51: a Location is bridged to each organization that uses it (relations/kinds.ts, location_organization), and the bridge says whether it is that organization's Primary address. The two fields below are retired; the upgrade step location-organizations-1-0-51 made the bridges from what they held.
  { id: 'fld-location-is_primary', object_api_name: 'location', api_name: 'is_primary', label: 'Primary address', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: false, retired: { in: '1.0.51', use: 'The Primary address tick on the organization in the Location\'s Related box (Organizations here): one per organization. Over the API: the bridge\'s data { "primary": true }, kind location_organization.' } },
  { id: 'fld-location-organization_id', object_api_name: 'location', api_name: 'organization_id', label: 'Organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 35, active: false, retired: { in: '1.0.51', use: 'Organizations here in the Location\'s Related box: a Location is joined to each organization that uses it. Over the API: "relations": [{ "organization_id", "relation_kind": "location_organization", "data": { "primary": true } }] on the Location, or POST /api/records/{id}/relations.' } },
  { id: 'fld-location-external_id', object_api_name: 'location', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true },
  // 1.0.29: a Location stock is kept at (state_stock.md §3).
  { id: 'fld-location-holds_stock', object_api_name: 'location', api_name: 'holds_stock', label: 'Holds stock', data_type: 'boolean', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 34, active: true },
  { id: 'fld-event-name', object_api_name: 'event', api_name: 'name', label: 'Title', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-event-kind', object_api_name: 'event', api_name: 'kind', label: 'Kind', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'event_kind', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-event-status', object_api_name: 'event', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-event-description', object_api_name: 'event', api_name: 'description', label: 'Description', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-event-occurs_at', object_api_name: 'event', api_name: 'occurs_at', label: 'Occurs at', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 35, active: true },
  { id: 'fld-knowledge-name', object_api_name: 'knowledge', api_name: 'name', label: 'Title', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-knowledge-kind', object_api_name: 'knowledge', api_name: 'kind', label: 'Asset type', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'knowledge_kind', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-knowledge-status', object_api_name: 'knowledge', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-knowledge-summary', object_api_name: 'knowledge', api_name: 'summary', label: 'Summary', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-knowledge-file', object_api_name: 'knowledge', api_name: 'file', label: 'File', data_type: 'file', is_system: true, is_required: false, default_value: null, value_set_api_name: 'file_mime', lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-schedule-name', object_api_name: 'schedule', api_name: 'name', label: 'Label', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-schedule-kind', object_api_name: 'schedule', api_name: 'kind', label: 'Kind', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'schedule_kind', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-schedule-status', object_api_name: 'schedule', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-schedule-notes', object_api_name: 'schedule', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true },
  { id: 'fld-schedule-interval_count', object_api_name: 'schedule', api_name: 'interval_count', label: 'Interval count', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true },
  { id: 'fld-schedule-interval_unit', object_api_name: 'schedule', api_name: 'interval_unit', label: 'Interval unit', data_type: 'picklist', is_system: true, is_required: false, default_value: 'week', value_set_api_name: 'interval_unit', lookup_object_api_name: null, sort_order: 60, active: true },
  { id: 'fld-schedule-interval_iso', object_api_name: 'schedule', api_name: 'interval_iso', label: 'Interval (ISO 8601)', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true },
  // 1.0.35: where a Recurring schedule counts from (schedules/occurrences.ts). A wall clock in the install's time zone.
  { id: 'fld-schedule-starts_at', object_api_name: 'schedule', api_name: 'starts_at', label: 'Starts at', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 71, active: true },
  { id: 'fld-schedule-occurs_at', object_api_name: 'schedule', api_name: 'occurs_at', label: 'Occurs at', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 72, active: true },
  { id: 'fld-schedule-custom_slots', object_api_name: 'schedule', api_name: 'custom_slots', label: 'Custom times', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 74, active: true },
  // I5.6.35 S-4 (2026-09-12): Statistics -> Environment header + lines model.
  // Header config fields (zone_role header) define the graph: scale axis
  // (start/end/step), frequency window (type/start/qty), series behavior.
  // Line fields (zone_role list) describe captured stat_line rows. Validation
  // lives in src/lib/statistics/model.ts - the ONE layer shared by the UI
  // capture form and the capture API (locked contract
  // state_statistics_environment.md). The old flat fields (value/unit/category/
  // scale/series) were removed in 1.0.39 (catalog/removed.ts).
  { id: 'fld-environment_stat-name', object_api_name: 'statistics', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-scale_name', object_api_name: 'statistics', api_name: 'scale_name', label: 'Scale Name', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 15, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-scale_start', object_api_name: 'statistics', api_name: 'scale_start', label: 'Scale Low', data_type: 'number', is_system: true, is_required: true, default_value: '0', value_set_api_name: null, lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-scale_end', object_api_name: 'statistics', api_name: 'scale_end', label: 'Scale High', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 30, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-scale_step', object_api_name: 'statistics', api_name: 'scale_step', label: 'Scale Division', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-frequency_type', object_api_name: 'statistics', api_name: 'frequency_type', label: 'Frequency type', data_type: 'picklist', is_system: true, is_required: true, default_value: 'day', value_set_api_name: 'stat_frequency_type', lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-frequency_start', object_api_name: 'statistics', api_name: 'frequency_start', label: 'Frequency start', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-frequency_qty', object_api_name: 'statistics', api_name: 'frequency_qty', label: 'Frequency quantity', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-start_datetime', object_api_name: 'statistics', api_name: 'start_datetime', label: 'Start datetime', data_type: 'datetime', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 75, active: true, zone_role: 'header' },
  // 1.0.21: the zone Start datetime and the steps are read in (IANA). New statistics take the install's.
  { id: 'fld-environment_stat-time_zone', object_api_name: 'statistics', api_name: 'time_zone', label: 'Time zone', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 75, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-period_target', object_api_name: 'statistics', api_name: 'period_target', label: 'Period target', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 76, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-slot_target', object_api_name: 'statistics', api_name: 'slot_target', label: 'Target per step', data_type: 'number', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 77, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-series_mode', object_api_name: 'statistics', api_name: 'series_mode', label: 'Series mode', data_type: 'picklist', is_system: true, is_required: true, default_value: 'dynamic', value_set_api_name: 'stat_series_mode', lookup_object_api_name: null, sort_order: 80, active: true, zone_role: 'header' },
  // 1.0.14: statistics fed from records (source-values.ts). Optional; empty = values are entered.
  { id: 'fld-environment_stat-source_record_type', object_api_name: 'statistics', api_name: 'source_record_type', label: 'Source record type', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'record_type', sort_order: 82, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_read_from', object_api_name: 'statistics', api_name: 'source_read_from', label: 'Read from', data_type: 'picklist', is_system: true, is_required: false, default_value: 'lines', value_set_api_name: 'stat_source_read', lookup_object_api_name: null, sort_order: 82, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_record_id', object_api_name: 'statistics', api_name: 'source_record_id', label: 'Source record', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'record', sort_order: 83, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_date_field', object_api_name: 'statistics', api_name: 'source_date_field', label: 'Date field', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 84, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_value_field', object_api_name: 'statistics', api_name: 'source_value_field', label: 'Value field', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 85, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_filter_field', object_api_name: 'statistics', api_name: 'source_filter_field', label: 'Only lines where', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 86, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_filter_value', object_api_name: 'statistics', api_name: 'source_filter_value', label: 'equals', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 87, active: true, zone_role: 'header' },
  // 1.0.32: a second filter (both must hold).
  { id: 'fld-environment_stat-source_filter_field_2', object_api_name: 'statistics', api_name: 'source_filter_field_2', label: 'And only where', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 88, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-source_filter_value_2', object_api_name: 'statistics', api_name: 'source_filter_value_2', label: 'also equals', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 89, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-status', object_api_name: 'statistics', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: 'active', value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 90, active: false, zone_role: 'header', internal: 'The record\'s own Status is stored under this name.' },
  { id: 'fld-environment_stat-line_value', object_api_name: 'statistics', api_name: 'line_value', label: 'Line value', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 100, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-environment_stat-line_slot', object_api_name: 'statistics', api_name: 'line_slot', label: 'Line slot', data_type: 'number', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-environment_stat-line_stamp', object_api_name: 'statistics', api_name: 'line_stamp', label: 'Stamp', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 115, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-environment_stat-created_by', object_api_name: 'statistics', api_name: 'created_by', label: 'Created by', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'user', sort_order: 200, active: true, zone_role: 'header' },
  { id: 'fld-environment_stat-last_modified_by', object_api_name: 'statistics', api_name: 'last_modified_by', label: 'Last modified by', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'user', sort_order: 210, active: true, zone_role: 'header' },

  // Collaboration / Vendor / {Credentials | Integrations | Exchange}
  { id: 'fld-vendor_credential-name', object_api_name: 'vendor_credential', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-status', object_api_name: 'vendor_credential', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 25, active: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-auth_type', object_api_name: 'vendor_credential', api_name: 'auth_type', label: 'Auth type', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'credential_auth_type', lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-organization_id', object_api_name: 'vendor_credential', api_name: 'organization_id', label: 'Vendor', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 30, active: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-configuration', object_api_name: 'vendor_credential', api_name: 'configuration', label: 'Configuration', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 40, active: true, is_secret: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-notes', object_api_name: 'vendor_credential', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-last_used_at', object_api_name: 'vendor_credential', api_name: 'last_used_at', label: 'Last used', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 45, active: true, read_only: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-system_user_id', object_api_name: 'vendor_credential', api_name: 'system_user_id', label: 'Acts as (system user)', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 47, active: true, read_only: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-external_id', object_api_name: 'vendor_credential', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header' },
  { id: 'fld-vendor_credential-user_id', object_api_name: 'vendor_credential', api_name: 'user_id', label: 'User', data_type: 'lookup', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: 'user', sort_order: 110, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_credential-user_last_used_at', object_api_name: 'vendor_credential', api_name: 'user_last_used_at', label: 'Last used', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 120, active: true, read_only: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_integration-name', object_api_name: 'vendor_integration', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-kind', object_api_name: 'vendor_integration', api_name: 'kind', label: 'Kind', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'integration_kind', lookup_object_api_name: null, sort_order: 20, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-status', object_api_name: 'vendor_integration', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'integration_status', lookup_object_api_name: null, sort_order: 30, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-organization_id', object_api_name: 'vendor_integration', api_name: 'organization_id', label: 'Vendor', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 40, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-credential_id', object_api_name: 'vendor_integration', api_name: 'credential_id', label: 'Credential', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'vendor_credential', sort_order: 50, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-notes', object_api_name: 'vendor_integration', api_name: 'notes', label: 'Notes', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 60, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-direction', object_api_name: 'vendor_integration', api_name: 'direction', label: 'Direction', data_type: 'picklist', is_system: true, is_required: false, default_value: 'send', value_set_api_name: 'integration_direction', lookup_object_api_name: null, sort_order: 22, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-mode', object_api_name: 'vendor_integration', api_name: 'mode', label: 'Mode', data_type: 'picklist', is_system: true, is_required: false, default_value: 'push', value_set_api_name: 'integration_mode', lookup_object_api_name: null, sort_order: 24, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-endpoint_url', object_api_name: 'vendor_integration', api_name: 'endpoint_url', label: 'Partner address', data_type: 'url', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 26, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-interval_seconds', object_api_name: 'vendor_integration', api_name: 'interval_seconds', label: 'Every (seconds)', data_type: 'number', is_system: true, is_required: false, default_value: '60', value_set_api_name: null, lookup_object_api_name: null, sort_order: 28, active: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-last_run_at', object_api_name: 'vendor_integration', api_name: 'last_run_at', label: 'Last run', data_type: 'datetime', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 32, active: true, read_only: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-last_result', object_api_name: 'vendor_integration', api_name: 'last_result', label: 'Last result', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 33, active: true, zone_role: 'header', read_only: true },
  { id: 'fld-vendor_integration-last_error', object_api_name: 'vendor_integration', api_name: 'last_error', label: 'Last error', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 34, active: true, read_only: true, zone_role: 'header' },
  { id: 'fld-vendor_integration-flow_record_type', object_api_name: 'vendor_integration', api_name: 'flow_record_type', label: 'Record type', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_integration-flow_enabled', object_api_name: 'vendor_integration', api_name: 'flow_enabled', label: 'On', data_type: 'boolean', is_system: true, is_required: false, default_value: 'true', value_set_api_name: null, lookup_object_api_name: null, sort_order: 120, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_integration-flow_filter', object_api_name: 'vendor_integration', api_name: 'flow_filter', label: 'Filter', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 130, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_integration-flow_include_lines', object_api_name: 'vendor_integration', api_name: 'flow_include_lines', label: 'With lines', data_type: 'boolean', is_system: true, is_required: false, default_value: 'true', value_set_api_name: null, lookup_object_api_name: null, sort_order: 140, active: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_integration-flow_pull_marker', object_api_name: 'vendor_integration', api_name: 'flow_pull_marker', label: 'Pulled up to', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 150, active: true, read_only: true, zone_role: 'list', show_in_column: true },
  { id: 'fld-vendor_integration-external_id', object_api_name: 'vendor_integration', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true, zone_role: 'header' },
  { id: 'fld-vendor_exchange-name', object_api_name: 'vendor_exchange', api_name: 'name', label: 'Name', data_type: 'text', is_system: true, is_required: true, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 10, active: true },
  { id: 'fld-vendor_exchange-origin', object_api_name: 'vendor_exchange', api_name: 'origin', label: 'Origin', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'exchange_origin', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-vendor_exchange-status', object_api_name: 'vendor_exchange', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'exchange_status', lookup_object_api_name: null, sort_order: 30, active: true },
  { id: 'fld-vendor_exchange-integration_id', object_api_name: 'vendor_exchange', api_name: 'integration_id', label: 'Integration', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'vendor_integration', sort_order: 40, active: true },
  { id: 'fld-vendor_exchange-source_organization_id', object_api_name: 'vendor_exchange', api_name: 'source_organization_id', label: 'Source organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 50, active: false, retired: { in: '1.0.49', use: 'Nothing: the integration engine never read or wrote it. An Exchange row says what went across in Integration, Source table and Source id.' } },
  { id: 'fld-vendor_exchange-target_organization_id', object_api_name: 'vendor_exchange', api_name: 'target_organization_id', label: 'Target organization', data_type: 'lookup', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: 'organization', sort_order: 60, active: false, retired: { in: '1.0.49', use: 'Nothing: the integration engine never read or wrote it. An Exchange row says what went across in Integration, Source table and Source id.' } },
  { id: 'fld-vendor_exchange-source_table', object_api_name: 'vendor_exchange', api_name: 'source_table', label: 'Source table', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 70, active: true },
  { id: 'fld-vendor_exchange-source_id', object_api_name: 'vendor_exchange', api_name: 'source_id', label: 'Source id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 80, active: true },
  { id: 'fld-vendor_exchange-payload', object_api_name: 'vendor_exchange', api_name: 'payload', label: 'Payload', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 90, active: true },
  { id: 'fld-vendor_exchange-replicate', object_api_name: 'vendor_exchange', api_name: 'replicate', label: 'Replicate', data_type: 'boolean', is_system: true, is_required: false, default_value: 'false', value_set_api_name: null, lookup_object_api_name: null, sort_order: 100, active: false, retired: { in: '1.0.49', use: 'Nothing: the integration engine never read or wrote it. An Exchange row says what went across in Integration, Source table and Source id.' } },
  { id: 'fld-vendor_exchange-error_message', object_api_name: 'vendor_exchange', api_name: 'error_message', label: 'Error message', data_type: 'long_text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 110, active: true },
  { id: 'fld-vendor_exchange-action', object_api_name: 'vendor_exchange', api_name: 'action', label: 'Action', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'exchange_action', lookup_object_api_name: null, sort_order: 35, active: true },
  { id: 'fld-vendor_exchange-attempts', object_api_name: 'vendor_exchange', api_name: 'attempts', label: 'Attempts', data_type: 'number', is_system: true, is_required: false, default_value: '0', value_set_api_name: null, lookup_object_api_name: null, sort_order: 115, active: true },
  { id: 'fld-vendor_exchange-external_id', object_api_name: 'vendor_exchange', api_name: 'external_id', label: 'External id', data_type: 'text', is_system: true, is_required: false, default_value: null, value_set_api_name: null, lookup_object_api_name: null, sort_order: 120, active: true },

  // Status is a picklist. These objects used to receive a free-text Status
  // from ensureObjectForRecordType. Seed pack 1.0.6-r1 replaces that field.
  { id: 'fld-public-status', object_api_name: 'public', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-executive-status', object_api_name: 'executive', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-communications-status', object_api_name: 'communications', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-dissemination-status', object_api_name: 'dissemination', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-production-status', object_api_name: 'production', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-qualification-status', object_api_name: 'qualification', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-treasury-status', object_api_name: 'treasury', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'faculty_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-vendor-status', object_api_name: 'vendor', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'vendor_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-customer-status', object_api_name: 'customer', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-partner-status', object_api_name: 'partner', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-branch-status', object_api_name: 'branch', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 20, active: true },
  { id: 'fld-organization-status', object_api_name: 'organization', api_name: 'status', label: 'Status', data_type: 'picklist', is_system: true, is_required: false, default_value: null, value_set_api_name: 'record_status', lookup_object_api_name: null, sort_order: 15, active: true },
];

/** Platform defaults on every seeded faculty/collaboration/environment object. */
function withPlatformAudit(fields: FieldDefinition[]): FieldDefinition[] {
  const labelByApi = new Map(PLATFORM_DEFAULT_FIELDS.map((s) => [s.api_name, s.label]));
  const normalized = fields.map((f) => {
    const locked = labelByApi.get(f.api_name);
    if (!locked || f.label === locked) return f;
    return { ...f, label: locked };
  });
  const objects = [...new Set(normalized.map((f) => f.object_api_name))];
  const have = new Set(normalized.map((f) => `${f.object_api_name}::${f.api_name}`));
  const extra: FieldDefinition[] = [];
  for (const object_api_name of objects) {
    for (const seed of PLATFORM_DEFAULT_FIELDS) {
      if (have.has(`${object_api_name}::${seed.api_name}`)) continue;
      extra.push({
        id: `fld-${object_api_name}-${seed.api_name}`,
        object_api_name,
        api_name: seed.api_name,
        label: seed.label,
        data_type: seed.data_type,
        is_system: true,
        is_required: seed.is_required,
        default_value: null,
        value_set_api_name: null,
        lookup_object_api_name: seed.lookup_object_api_name,
        sort_order: seed.sort_order,
        active: true,
        zone_role: "header",
      });
      have.add(`${object_api_name}::${seed.api_name}`);
    }
  }
  return [...normalized, ...extra];
}


/** 1.0.23: Documents & Photos on every business record type (documents-objects.ts). */
const documentsFieldSeed: FieldDefinition[] = DOCUMENTS_OBJECTS.map((object_api_name) => ({
  id: `fld-${object_api_name}-documents`,
  object_api_name,
  api_name: 'documents',
  label: 'Documents & Photos',
  data_type: 'attachments',
  is_system: true,
  is_required: false,
  default_value: null,
  value_set_api_name: null,
  lookup_object_api_name: null,
  sort_order: 8000,
  active: true,
  zone_role: 'header',
}));

const facultyRecordFieldSeed: FieldDefinition[] = withPlatformAudit([...facultyRecordFieldSeedBase, ...documentsFieldSeed]);

// ---------------------------------------------------------------------------
// Object registry (typed cores + faculty record types) — I5.6.32b
// ---------------------------------------------------------------------------

export type ObjectCoreKind = 'typed_table' | 'faculty_record' | 'catalog_only';

export interface ObjectDefinition {
  api_name: string;
  label: string;
  description: string;
  core_kind: ObjectCoreKind;
  /** REST collection for instance data when typed_table; null for definition-only. */
  instance_collection: string | null;
  extensible: boolean;
  faculty?: string;
}

/** Baseline objects agents can discover. Faculty record types seeded for 32c path. */
export const objectDefinitions: ObjectDefinition[] = [
  {
    api_name: 'user',
    label: 'User',
    description: 'Human or agent identity (agents ARE users with type=agent).',
    core_kind: 'typed_table',
    instance_collection: '/api/users',
    extensible: true,
  },
  {
    api_name: 'project',
    label: 'Project',
    description: 'Strategic/delivery project (first-class table; not generic EAV).',
    core_kind: 'typed_table',
    instance_collection: '/api/projects',
    extensible: true,
  },
  {
    api_name: 'task',
    label: 'Task',
    description: 'Work item under a project (first-class FK to project).',
    core_kind: 'typed_table',
    instance_collection: '/api/tasks',
    extensible: true,
  },
  {
    api_name: 'product',
    label: 'Product',
    description: 'Product offering owned by Production faculty.',
    core_kind: 'typed_table',
    instance_collection: '/api/public/products',
    extensible: true,
  },
  {
    api_name: 'organization',
    label: 'Organization',
    description: 'Typed core organization table (Executive Orgs + Collaboration parties).',
    core_kind: 'typed_table',
    instance_collection: '/api/organizations',
    extensible: true,
    faculty: 'executive',
  },
                    ];

type CatalogLive = {
  fields: FieldDefinition[];
  valueSets: ValueSet[];
  valueSetItems: ValueSetItem[];
  layouts: LayoutDefinition[];
  objects: ObjectDefinition[];
};

const CATALOG_LIVE_KEY = "__versaCatalogLive__";

function catalogLive(): CatalogLive {
  const g = globalThis as Record<string, unknown>;
  const existing = g[CATALOG_LIVE_KEY] as CatalogLive | undefined;
  if (existing) return existing;
  const seeded: CatalogLive = {
    fields: [...fieldDefinitions, ...facultyRecordFieldSeed],
    valueSets: [...valueSets],
    valueSetItems: [...valueSetItems],
    layouts: [...layoutDefinitions],
    objects: [...objectDefinitions],
  };
  g[CATALOG_LIVE_KEY] = seeded;
  return seeded;
}

type CatalogHook = () => void;
type CatalogHooks = { hydrate: CatalogHook; persist: CatalogHook };
const CATALOG_HOOKS_KEY = "__versaCatalogDurableHooks__";

export function installCatalogDurableHooks(hooks: CatalogHooks): void {
  (globalThis as Record<string, unknown>)[CATALOG_HOOKS_KEY] = hooks;
}

function catalogHooks(): CatalogHooks | null {
  return (
    ((globalThis as Record<string, unknown>)[CATALOG_HOOKS_KEY] as CatalogHooks | null) ??
    null
  );
}

function ensureCatalogHydrated(): void {
  catalogHooks()?.hydrate();
}

function persistCatalog(): void {
  catalogHooks()?.persist();
}

export function exportCatalogLive(): {
  fields: FieldDefinition[];
  valueSets: ValueSet[];
  valueSetItems: ValueSetItem[];
  layouts: LayoutDefinition[];
  objects: ObjectDefinition[];
} {
  return {
    fields: catalogLive().fields,
    valueSets: catalogLive().valueSets,
    valueSetItems: catalogLive().valueSetItems,
    layouts: catalogLive().layouts,
    objects: catalogLive().objects,
  };
}

/**
 * What an install may change on a shipped field and keep through a new release (1.0.55, OI-30):
 * how the field reads and shows. Its rules (formula, summary, filters, numbering) follow the release.
 */
const KEPT_FIELD_ATTRIBUTES = ['label', 'is_required', 'default_value', 'sort_order', 'active', 'show_in_column'] as const;

type KeptFieldAttribute = (typeof KEPT_FIELD_ATTRIBUTES)[number];
const sameKept = (a: FieldDefinition, b: FieldDefinition, key: KeptFieldAttribute) => (a[key] ?? null) === (b[key] ?? null);

export function applyCatalogOverlay(overlay: {
  fields?: FieldDefinition[];
  valueSets?: ValueSet[];
  valueSetItems?: ValueSetItem[];
  layouts?: LayoutDefinition[];
  objects?: ObjectDefinition[];
  systemSeedWins?: boolean;
}): void {
  const fieldKey = (f: FieldDefinition) => `${f.object_api_name}::${f.api_name}`;
  const vsKey = (v: ValueSet) => v.api_name;
  const itemKey = (i: ValueSetItem) => `${i.value_set_id}::${i.api_value}`;
  const layoutKey = (l: LayoutDefinition) => `${l.object_api_name}::${l.api_name}::${l.layout_type}::${l.version}`;
  const objectKey = (o: ObjectDefinition) => o.api_name;

  const merge = <T,>(
    seed: T[],
    over: T[] | undefined,
    keyOf: (row: T) => string,
    seedWins?: (row: T) => boolean,
  ): T[] => {
    if (!over?.length) return [...seed];
    const map = new Map(over.map((row) => [keyOf(row), row]));
    const seen = new Set<string>();
    const out: T[] = [];
    for (const row of seed) {
      const key = keyOf(row);
      const patch = map.get(key);
      out.push(patch && !seedWins?.(row) ? { ...row, ...patch } : row);
      seen.add(key);
    }
    for (const row of over) {
      const key = keyOf(row);
      if (!seen.has(key)) out.push(row);
    }
    return out;
  };

  const seedFields = [...fieldDefinitions, ...facultyRecordFieldSeed];
  const systemSeedWins = Boolean(overlay.systemSeedWins);
  // 1.0.36: what a release removed (catalog/removed.ts) does not come back out of the stored copy.
  const storedFields = (overlay.fields ?? []).filter((row) => !isRemovedField(row.object_api_name, row.api_name));
  const storedByKey = new Map(storedFields.map((row) => [fieldKey(row), row]));
  catalogLive().fields = merge(
    seedFields,
    storedFields,
    fieldKey,
    (row) => systemSeedWins && row.is_system,
  ).map((row) => {
    const seed = seedFields.find((s) => fieldKey(s) === fieldKey(row));
    if (!seed) return row;
    // 1.0.55 (OI-30): on a new release the field is the release's, except the attributes this
    // install changed. A field the release retires is hidden whatever the install chose.
    const stored = systemSeedWins && seed.is_system ? storedByKey.get(fieldKey(row)) : undefined;
    const kept = stored ? KEPT_FIELD_ATTRIBUTES.filter((key) => stored.edited?.includes(key) && !sameKept(stored, seed, key) && !(key === 'active' && seed.retired)) : [];
    const mine = Object.fromEntries(kept.map((key) => [key, (stored as FieldDefinition)[key]]));
    const next = kept.length ? { ...row, ...mine, edited: [...kept] } : row;
    // Whether a shipped field is retired or internal is the release's to say, never the stored copy's.
    return { ...next, is_system: seed.is_system, id: seed.id, retired: seed.retired ?? null, internal: seed.internal ?? null };
  });
  // A removed picklist goes with its values, unless a field made on this install still uses it.
  const setsInUse = new Set(catalogLive().fields.map((f) => f.value_set_api_name).filter(Boolean));
  const droppedSets = new Set((overlay.valueSets ?? []).filter((v) => isRemovedValueSet(v.api_name) && !setsInUse.has(v.api_name)).map((v) => v.id));
  catalogLive().valueSets = merge(valueSets, overlay.valueSets?.filter((v) => !droppedSets.has(v.id)), vsKey, () => systemSeedWins);
  const setName = new Map(catalogLive().valueSets.map((v) => [v.id, v.api_name]));
  // A stored value whose picklist is no longer there (removed with the release, 1.0.39) goes with it.
  const storedItems = overlay.valueSetItems?.filter((i) => setName.has(i.value_set_id) && !isRemovedValue(setName.get(i.value_set_id) ?? "", i.api_value));
  // 1.0.34: a new release puts shipped values back, except the label and Offered of a value this
  // install changed (`edited`): a renamed "Draft" stays renamed, a hidden unit stays hidden.
  const mine = new Map((storedItems ?? []).filter((i) => i.edited).map((i) => [itemKey(i), i]));
  const seedItems = new Map(valueSetItems.map((i) => [itemKey(i), i]));
  catalogLive().valueSetItems = merge(
    valueSetItems,
    storedItems,
    itemKey,
    () => systemSeedWins,
  ).map((row) => {
    const kept = systemSeedWins ? mine.get(itemKey(row)) : undefined;
    const next = kept ? { ...row, label: kept.label, active: kept.active, edited: true } : row;
    const seed = seedItems.get(itemKey(row));
    return seed ? { ...next, retired: seed.retired ?? null } : next;
  });
  catalogLive().layouts = merge(
    layoutDefinitions,
    (overlay.layouts ?? []).filter((row) => !isRemovedRecordType(row.object_api_name)),
    layoutKey,
    () => systemSeedWins,
  );
  catalogLive().objects = merge(objectDefinitions, overlay.objects?.filter((row) => !isRemovedRecordType(row.api_name)), objectKey, () => systemSeedWins);
}

/** 1.0.36: the release's own field definitions, before the install's overlay (catalog/lifecycle.ts). */
export function listSeedFieldDefinitions(): FieldDefinition[] {
  return [...fieldDefinitions, ...facultyRecordFieldSeed];
}

/** 1.0.36: the release's own picklist values. */
export function listSeedValueSetItems(): ValueSetItem[] {
  return [...valueSetItems];
}

export function resetCatalog(): void {
  catalogLive().fields = [...fieldDefinitions, ...facultyRecordFieldSeed];
  catalogLive().valueSets = [...valueSets];
  catalogLive().valueSetItems = [...valueSetItems];
  catalogLive().layouts = [...layoutDefinitions];
  catalogLive().objects = [...objectDefinitions];
}

export function listObjects(): ObjectDefinition[] {
  ensureCatalogHydrated();
  return [...catalogLive().objects].sort((a, b) => a.api_name.localeCompare(b.api_name));
}

export function getObject(apiName: string): ObjectDefinition | undefined {
  ensureCatalogHydrated();
  return catalogLive().objects.find((o) => o.api_name === apiName);
}

export function getValueSetByApiName(apiName: string): ValueSet | undefined {
  ensureCatalogHydrated();
  return catalogLive().valueSets.find((v) => v.api_name === apiName);
}

export function listValueSetItems(valueSetId: string): ValueSetItem[] {
  ensureCatalogHydrated();
  return catalogLive().valueSetItems
    .filter((i) => i.value_set_id === valueSetId && i.active)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** 1.0.32: every value, hidden ones too (`active: false`): records may still hold them. */
export function listValueSetItemsAll(valueSetId: string): ValueSetItem[] {
  ensureCatalogHydrated();
  return catalogLive().valueSetItems
    .filter((i) => i.value_set_id === valueSetId)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function listFieldDefinitions(objectApiName: string): FieldDefinition[] {
  ensureCatalogHydrated();
  return catalogLive().fields
    .filter((f) => f.object_api_name === objectApiName && f.active)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Every field name the object has, hidden ones included (1.0.24). A hidden field (`active: false`)
 * still holds values that screens write, such as a Driver Pairing's Record mode.
 */
/** 1.0.35: the object's retired fields (hidden; waiting to be removed). */
export function retiredFields(objectApiName: string): FieldDefinition[] {
  ensureCatalogHydrated();
  return catalogLive().fields.filter((f) => f.object_api_name === objectApiName && !!f.retired);
}

/**
 * 1.0.36: the retired fields nothing reads or writes any more. A save may not set a new value on
 * them, and a copy of a record leaves their values behind. A retired field that code still reads
 * or writes is accepted until that code is gone.
 */
export function unusedRetiredFields(objectApiName: string): FieldDefinition[] {
  return retiredFields(objectApiName).filter((f) => !f.retired?.read_by && !f.retired?.written_by);
}

export function fieldApiNamesWithHidden(objectApiName: string): Set<string> {
  ensureCatalogHydrated();
  return new Set(catalogLive().fields.filter((f) => f.object_api_name === objectApiName).map((f) => f.api_name));
}

export function getDefaultLayout(
  objectApiName: string,
  layoutType: LayoutDefinition['layout_type'],
): LayoutDefinition | undefined {
  ensureCatalogHydrated();
  return catalogLive().layouts.find(
    (l) =>
      l.object_api_name === objectApiName &&
      l.layout_type === layoutType &&
      l.is_default,
  );
}

export function listAllFieldDefinitions(objectApiName?: string): FieldDefinition[] {
  ensureCatalogHydrated();
  let rows = catalogLive().fields.filter((f) => f.active);
  if (objectApiName) rows = rows.filter((f) => f.object_api_name === objectApiName);
  return rows.sort((a, b) => a.sort_order - b.sort_order || a.api_name.localeCompare(b.api_name));
}


/** 1.0.32: every field of every object, hidden ones too (records may hold values in them). */
export function listAllFieldDefinitionsEverywhere(): FieldDefinition[] {
  ensureCatalogHydrated();
  return [...catalogLive().fields];
}

/** L2: normalize zone_role so every field on a header_lines object is exactly header or list (never null/both). */
export function normalizeZoneRoles(objectApiName: string): void {
  for (let i = 0; i < catalogLive().fields.length; i++) {
    const f = catalogLive().fields[i];
    if (f.object_api_name !== objectApiName) continue;
    if (f.zone_role !== "header" && f.zone_role !== "list") {
      catalogLive().fields[i] = { ...f, zone_role: "header" };
    }
  }
}
export function listAllLayouts(
  objectApiName?: string,
  layoutType?: LayoutDefinition['layout_type'],
): LayoutDefinition[] {
  ensureCatalogHydrated();
  let rows = [...catalogLive().layouts];
  if (objectApiName) rows = rows.filter((l) => l.object_api_name === objectApiName);
  if (layoutType) rows = rows.filter((l) => l.layout_type === layoutType);
  return rows;
}

export function listAllValueSets(): ValueSet[] {
  ensureCatalogHydrated();
  return [...catalogLive().valueSets].sort((a, b) => a.api_name.localeCompare(b.api_name));
}

/** 1.0.31: does this picklist ship with VBA (the catalog seed)? */
export function isSeedValueSet(apiName: string): boolean {
  return valueSets.some((v) => v.api_name === apiName);
}

export function getValueSetByApiNameLive(apiName: string): ValueSet | undefined {
  return getValueSetByApiName(apiName);
}

export function listValueSetItemsLive(valueSetId: string): ValueSetItem[] {
  return listValueSetItems(valueSetId);
}

export function getObjectSchema(objectApiName: string) {
  const object = getObject(objectApiName);
  if (!object) return null;
  const fields = listAllFieldDefinitions(objectApiName);
  const layouts = listAllLayouts(objectApiName);
  const valueSetNames = [
    ...new Set(fields.map((f) => f.value_set_api_name).filter(Boolean) as string[]),
  ];
  const value_sets = valueSetNames.map((name) => {
    const vs = getValueSetByApiName(name);
    if (!vs) return { api_name: name, items: [] as ValueSetItem[] };
    // 1.0.32: hidden values come too (active: false), so forms can label records that hold them.
    return { ...vs, items: listValueSetItemsAll(vs.id) };
  });
  return { object, fields, layouts, value_sets };
}

const ALLOWED_DATA_TYPES: CatalogDataType[] = [
  'text',
  'long_text',
  'number',
  'boolean',
  'date',
  'datetime',
  'picklist',
  'multipicklist',
  'lookup',
  'email',
  'url',
  'phone',
  'currency',
  'file',
  'image_gallery',
  'text_list',
  'multi_lookup',
  'attachments',
  'summary',
  'formula',
];

export interface ExtendFieldInput {
  object_api_name: string;
  api_name: string;
  label: string;
  data_type: CatalogDataType;
  is_required?: boolean;
  default_value?: string | null;
  value_set_api_name?: string | null;
  lookup_object_api_name?: string | null;
  /** Slice F (C2): lookup delete rule - cascade or orphan (default orphan). */
  lookup_delete_rule?: 'cascade' | 'orphan' | null;
  zone_role?: "header" | "list" | null;
  /** O1: explicit lines-table column flag for list-zone fields. */
  show_in_column?: boolean;
  /** 1.0.14: data_type 'summary' only. */
  summary?: SummaryConfig | null;
  /** 1.0.15 */
  formula?: string | null;
  default_formula?: string | null;
  lookup_filter?: LookupFilter | null;
  /** 1.0.53: lookups to an organization only. */
  organization_list?: OrganizationListUse | null;
  /** 1.0.26: text fields only. */
  auto_number?: AutoNumber | null;
  /** 1.0.29: lines fields - the lines group (line-groups.ts). */
  line_group?: string | null;
  /** 1.0.29: a Unit field tied to a product and a quantity. */
  unit_of?: UnitOf | null;
  /** 1.0.32: a Formula field that is an amount of money. */
  is_money?: boolean;
  /** 1.0.47: the field takes its value from the record a lookup names. */
  taken_from?: TakenFrom | null;
}

export type ExtendFieldResult =
  | { ok: true; field: FieldDefinition }
  | { ok: false; code: string; message: string };

/** Agent/admin extension: add a non-system field definition (durable catalog overlay). */
export function extendFieldDefinition(input: ExtendFieldInput): ExtendFieldResult {
  ensureCatalogHydrated();
  const object = getObject(input.object_api_name);
  if (!object) {
    return {
      ok: false,
      code: 'UNKNOWN_OBJECT',
      message: `Unknown object_api_name '${input.object_api_name}'. GET /api/catalog/objects for the registry.`,
    };
  }
  if (!object.extensible) {
    return {
      ok: false,
      code: 'NOT_EXTENSIBLE',
      message: `Object '${input.object_api_name}' is not extensible.`,
    };
  }
  const apiName = (input.api_name || '').trim();
  const named = validateTenantApiName(apiName);
  if (!named.ok) {
    return { ok: false, code: named.code, message: named.message };
  }
  if (!ALLOWED_DATA_TYPES.includes(input.data_type)) {
    return {
      ok: false,
      code: 'INVALID_DATA_TYPE',
      message: `data_type must be one of: ${ALLOWED_DATA_TYPES.join(', ')}`,
    };
  }
  if (
    (input.data_type === 'picklist' || input.data_type === 'multipicklist') &&
    !input.value_set_api_name
  ) {
    return {
      ok: false,
      code: 'VALUE_SET_REQUIRED',
      message: 'picklist/multipicklist fields require value_set_api_name.',
    };
  }
  if (input.value_set_api_name && !getValueSetByApiName(input.value_set_api_name)) {
    return {
      ok: false,
      code: 'UNKNOWN_VALUE_SET',
      message: `Unknown value_set_api_name '${input.value_set_api_name}'.`,
    };
  }
  if ((input.data_type === 'lookup' || input.data_type === 'multi_lookup') && !input.lookup_object_api_name) {
    return {
      ok: false,
      code: 'LOOKUP_REQUIRED',
      message: 'lookup and multi_lookup fields require lookup_object_api_name.',
    };
  }
  // Slice F (C2): lookup_delete_rule only applies to lookup fields and must be
  // cascade or orphan. NULL/undefined reads as the locked default 'orphan'.
  if (input.lookup_delete_rule != null) {
    if (input.data_type !== 'lookup') {
      return {
        ok: false,
        code: 'DELETE_RULE_NOT_LOOKUP',
        message: 'lookup_delete_rule applies only to lookup fields.',
      };
    }
    if (input.lookup_delete_rule !== 'cascade' && input.lookup_delete_rule !== 'orphan') {
      return {
        ok: false,
        code: 'INVALID_DELETE_RULE',
        message: 'lookup_delete_rule must be cascade or orphan.',
      };
    }
  }
  // 1.0.32: a record type's catalog object is made the first time the type is opened, so a lookup
  // to a type nobody had opened yet (Locations, Products on a new install) was refused as unknown.
  if (input.lookup_object_api_name && !getObject(input.lookup_object_api_name)) {
    const target = getRecordType(input.lookup_object_api_name);
    if (target && (target.object_api_name || target.api_name) === input.lookup_object_api_name) {
      ensureObjectForRecordType({
        api_name: input.lookup_object_api_name,
        label: target.label,
        description: target.description,
        faculty: target.parent_kind === 'faculty' ? target.parent_api_name : undefined,
      });
    }
  }
  if (input.lookup_object_api_name && !getObject(input.lookup_object_api_name)) {
    return {
      ok: false,
      code: 'UNKNOWN_LOOKUP_OBJECT',
      message: `Unknown lookup_object_api_name '${input.lookup_object_api_name}'.`,
    };
  }
  const exists = catalogLive().fields.some(
    (f) => f.object_api_name === input.object_api_name && f.api_name === apiName,
  );
  if (exists) {
    return {
      ok: false,
      code: 'FIELD_EXISTS',
      message: `Field '${apiName}' already exists on '${input.object_api_name}'.`,
    };
  }
  const siblings = catalogLive().fields.filter((f) => f.object_api_name === input.object_api_name);
  let summary: SummaryConfig | null = null;
  if (input.data_type === 'summary') {
    const checked = checkSummaryField(input.object_api_name, apiName, input.summary);
    if (!checked.ok) return checked;
    summary = checked.summary;
  }
  const placement = input.data_type === 'summary' ? 'header' : (input.zone_role ?? null);
  if (input.data_type === 'formula' || input.default_formula) {
    const problem = formulaFieldProblem(input.object_api_name, apiName, placement, {
      formula: input.data_type === 'formula' ? input.formula ?? '' : null,
      default_formula: input.default_formula ?? null,
    });
    if (problem) return { ok: false, code: 'INVALID_FORMULA', message: problem };
  }
  const filterProblem = lookupFilterFieldProblem(input.object_api_name, cleanLookupFilter(input.lookup_filter), input.lookup_object_api_name);
  if (filterProblem) return { ok: false, code: 'INVALID_LOOKUP_FILTER', message: filterProblem };
  const listProblem = organizationListFieldProblem(input.object_api_name, input.organization_list, input.lookup_object_api_name);
  if (listProblem) return { ok: false, code: 'INVALID_ORGANIZATION_LIST', message: listProblem };
  const autoNumber = cleanAutoNumber(input.auto_number);
  const autoProblem = autoNumberFieldProblem(input.data_type, placement, autoNumber);
  if (autoProblem) return { ok: false, code: 'INVALID_AUTO_NUMBER', message: autoProblem };
  const groupProblem = lineGroupFieldProblem(input.line_group, placement);
  if (groupProblem) return { ok: false, code: 'INVALID_LINE_GROUP', message: groupProblem };
  const unitOf = cleanUnitOf(input.unit_of);
  const unitProblem = unitOfFieldProblem(input.object_api_name, input.data_type, placement, unitOf);
  if (unitProblem) return { ok: false, code: 'INVALID_UNIT_OF', message: unitProblem };
  const takenFrom = cleanTakenFrom(input.taken_from);
  const takenProblem = takenFromFieldProblem(input.object_api_name, input.data_type, placement, takenFrom, !!input.default_formula?.trim());
  if (takenProblem) return { ok: false, code: 'INVALID_TAKEN_FROM', message: takenProblem };
  const labelProblem = labelTakenProblem(input.object_api_name, {
    api_name: apiName,
    label: (input.label || apiName).trim(),
    zone_role: placement,
    line_group: input.line_group?.trim() || null,
  });
  if (labelProblem) return { ok: false, code: 'LABEL_TAKEN', message: labelProblem };
  const nextOrder = siblings.reduce((m, f) => Math.max(m, f.sort_order), 0) + 10;
  const field: FieldDefinition = {
    id: `fld-ext-${input.object_api_name}-${apiName}`,
    object_api_name: input.object_api_name,
    api_name: apiName,
    label: (input.label || apiName).trim(),
    data_type: input.data_type,
    is_system: false,
    is_required: Boolean(input.is_required),
    default_value: input.default_value ?? null,
    value_set_api_name: input.value_set_api_name ?? null,
    lookup_object_api_name: input.lookup_object_api_name ?? null,
    lookup_delete_rule: input.lookup_delete_rule ?? null,
    sort_order: nextOrder,
    // A summary lives on the header and totals the lines.
    zone_role: input.data_type === 'summary' ? 'header' : (input.zone_role ?? null),
    show_in_column: input.show_in_column,
    ...(summary ? { summary } : {}),
    ...(input.data_type === 'formula' ? { formula: (input.formula ?? '').trim() } : {}),
    ...(input.default_formula?.trim() ? { default_formula: input.default_formula.trim() } : {}),
    ...(cleanLookupFilter(input.lookup_filter) ? { lookup_filter: cleanLookupFilter(input.lookup_filter)! } : {}),
    ...(cleanOrganizationListUse(input.organization_list) ? { organization_list: cleanOrganizationListUse(input.organization_list)! } : {}),
    ...(autoNumber ? { auto_number: autoNumber } : {}),
    ...(input.line_group?.trim() ? { line_group: input.line_group.trim() } : {}),
    ...(unitOf ? { unit_of: unitOf } : {}),
    ...(input.data_type === 'formula' && input.is_money === true ? { is_money: true } : {}),
    ...(takenFrom ? { taken_from: takenFrom } : {}),
    active: true,
  };
  catalogLive().fields.push(field);
  persistCatalog();
  return { ok: true, field };
}

/**
 * 1.0.15: a Formula (or calculated default) may only use fields in the same
 * place - header fields (and summaries) for a header field, that line's
 * fields for a lines field - and formulas may not use each other in a loop.
 */
function formulaFieldProblem(
  objectApiName: string,
  apiName: string,
  placement: 'header' | 'list' | null,
  text: { formula: string | null; default_formula: string | null },
): string | null {
  const fields = catalogLive().fields.filter((f) => f.object_api_name === objectApiName && f.active !== false);
  const samePlace = (f: FieldDefinition) =>
    placement === 'list' ? f.zone_role === 'list' : f.zone_role !== 'list';
  const usable = new Set(fields.filter(samePlace).map((f) => f.api_name));
  usable.add(apiName);
  for (const [label, expr] of [['Formula', text.formula], ['Calculated default', text.default_formula]] as const) {
    if (expr === null) continue;
    if (label === 'Calculated default' && !expr.trim()) continue;
    const compiled = compileFormula(expr);
    if (!compiled.ok) return `${label}: ${compiled.error}`;
    const unknown = compiled.refs.filter((r) => !usable.has(r));
    if (unknown.length) {
      const where = placement === 'list' ? 'this line' : 'the header';
      return `${label} uses ${unknown.join(', ')}, which ${unknown.length === 1 ? 'is not a field' : 'are not fields'} of ${where}.`;
    }
  }
  if (text.formula !== null) {
    const formulas = fields
      .filter((f) => f.data_type === 'formula' && f.formula && samePlace(f) && f.api_name !== apiName)
      .map((f) => ({ api_name: f.api_name, formula: f.formula as string }));
    formulas.push({ api_name: apiName, formula: text.formula });
    const ordered = orderFormulas(formulas);
    if (!ordered.ok) return ordered.error;
  }
  return null;
}

/** 1.0.14: a Summary field needs a header_lines type and a usable config. */
function checkSummaryField(
  objectApiName: string,
  apiName: string,
  raw: unknown,
): { ok: true; summary: SummaryConfig } | { ok: false; code: string; message: string } {
  const type = getRecordType(objectApiName);
  if (!type || type.structure !== 'header_lines') {
    return {
      ok: false,
      code: 'SUMMARY_NEEDS_LINES',
      message: 'Summary fields total the lines of a record, so the record type must be "Header and lines".',
    };
  }
  const fields = catalogLive().fields.filter((f) => f.object_api_name === objectApiName && f.active !== false);
  const summary = normalizeSummaryConfig(raw);
  const problem = summaryConfigProblem(
    summary,
    fields.filter((f) => f.zone_role === 'list'),
    fields.filter((f) => f.data_type === 'summary' && f.api_name !== apiName).map((f) => f.api_name),
  );
  if (problem || !summary) return { ok: false, code: 'INVALID_SUMMARY', message: problem ?? 'Invalid summary.' };
  return { ok: true, summary };
}

// ---------------------------------------------------------------------------
// Field lifecycle mutations (nested Record Type ownership) — I5.6.32c
// ---------------------------------------------------------------------------

/**
 * 1.0.25: a filter that reads another field of this record must name a field the record has.
 * 1.0.51: a filter by bridge names a kind there is, whose source type is the type the lookup offers
 * (only that end carries the bridge on its records).
 */
function lookupFilterFieldProblem(objectApiName: string, filter: LookupFilter | null, lookupType?: string | null): string | null {
  if (!filter) return null;
  if (filter.bridge) {
    const kind = getRelationKind(filter.bridge);
    if (!kind) return `Lookup filter: there is no bridge kind "${filter.bridge}". The kinds: ${RELATION_KINDS.map((k) => k.api_name).join(", ")}.`;
    if (kind.source_type !== (lookupType ?? "")) {
      return `Lookup filter: the bridge kind "${filter.bridge}" joins ${kind.source_type} records to ${kind.target_type}; this lookup offers ${lookupType || "no record type"}. A filter by bridge needs a lookup to ${kind.source_type}.`;
    }
    if (!filter.from_field && !filter.value.trim()) return 'Lookup filter: a filter by bridge names "from_field" (a field of this record) or "value" (the id at the other end).';
  }
  if (!filter.from_field) return null;
  const has = catalogLive().fields.some((f) => f.object_api_name === objectApiName && f.api_name === filter.from_field);
  return has ? null : `Lookup filter: this record type has no field "${filter.from_field}" to compare with.`;
}

/**
 * 1.0.53: `organization_list` belongs on a lookup to an organization, names one of the four lists
 * (or one per value of another field of this record type), and nothing else.
 */
function organizationListFieldProblem(objectApiName: string, raw: unknown, lookupType?: string | null): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const use = cleanOrganizationListUse(raw);
  const lists = ORG_LISTS.map((l) => l.key).join(', ');
  if (!use) return `organization_list: send one of the four lists (${lists}), or { "by_field": "<a field of this record type>", "lists": { "<its value>": "<a list>" } }.`;
  if ((lookupType ?? '') !== 'organization') return 'organization_list applies only to a lookup to an organization: it says which list the field uses the organization in.';
  if (typeof use === 'string') return null;
  const has = catalogLive().fields.some((f) => f.object_api_name === objectApiName && f.api_name === use.by_field);
  return has ? null : `organization_list: this record type has no field "${use.by_field}" to choose the list by.`;
}

/** 1.0.29: a lines group name: lines fields only, lower-case letters, digits and _. */
function lineGroupFieldProblem(group: string | null | undefined, placement: string | null | undefined): string | null {
  const g = (group ?? '').trim();
  if (!g) return null;
  if (placement !== 'list') return 'Line group applies only to lines fields.';
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(g)) return 'Line group must be lower-case letters, digits and _ (e.g. "units").';
  return null;
}

/** 1.0.29: a Unit of rule names a product lookup and number fields of the same object and placement. */
function cleanUnitOf(raw: unknown): UnitOf | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const product = String(r.product_field ?? '').trim();
  const quantity = String(r.quantity_field ?? '').trim();
  if (!product || !quantity) return null;
  const stock = String(r.stock_qty_field ?? '').trim();
  return { product_field: product, quantity_field: quantity, ...(stock ? { stock_qty_field: stock } : {}) };
}

function unitOfFieldProblem(objectApiName: string, dataType: string, placement: string | null | undefined, rule: UnitOf | null): string | null {
  if (!rule) return null;
  if (dataType !== 'picklist') return 'Unit of applies only to Picklist fields (the units).';
  const fields = catalogLive().fields.filter((f) => f.object_api_name === objectApiName && f.active !== false);
  const same = (f: FieldDefinition) => (f.zone_role === 'list') === (placement === 'list');
  const product = fields.find((f) => f.api_name === rule.product_field);
  if (!product || !same(product) || product.data_type !== 'lookup' || product.lookup_object_api_name !== 'production_product') {
    return `Unit of: "${rule.product_field}" must be a lookup to Products in the same place (header or lines).`;
  }
  for (const name of [rule.quantity_field, rule.stock_qty_field].filter(Boolean) as string[]) {
    const f = fields.find((x) => x.api_name === name);
    if (!f || !same(f) || f.data_type !== 'number') return `Unit of: "${name}" must be a Number field in the same place.`;
  }
  return null;
}

/** The data types a field must have to take its value from a linked record: typed, single values. */
/**
 * 1.0.47: a Taken from rule names a lookup in the same place (header or lines), a field the
 * linked record type has, and optionally a field of this row for its condition.
 */
function takenFromFieldProblem(
  objectApiName: string,
  dataType: string,
  placement: string | null | undefined,
  rule: TakenFrom | null,
  hasDefaultFormula: boolean,
): string | null {
  if (!rule) return null;
  if (!TAKING_TYPES.includes(dataType)) return 'Taken from applies only to fields that hold one typed value (text, number, currency, date, picklist, tick).';
  if (hasDefaultFormula) return 'Taken from: the field already has a calculated default. A field follows one or the other.';
  const fields = catalogLive().fields.filter((f) => f.object_api_name === objectApiName && f.active !== false);
  const same = (f: FieldDefinition) => (f.zone_role === 'list') === (placement === 'list');
  const lookup = fields.find((f) => f.api_name === rule.lookup_field);
  if (!lookup || !same(lookup) || lookup.data_type !== 'lookup' || !lookup.lookup_object_api_name) {
    return `Taken from: "${rule.lookup_field}" must be a lookup field in the same place (header or lines).`;
  }
  if (!canTakeFromLookup(lookup)) return `Taken from: "${lookup.label}" does not point at a record or an organization, so no field can be taken from it.`;
  const targetObject = getRecordType(lookup.lookup_object_api_name)?.object_api_name || lookup.lookup_object_api_name;
  const source = catalogLive().fields.find((f) => f.object_api_name === targetObject && f.api_name === rule.field && f.active !== false && f.zone_role !== 'list');
  if (!source) return `Taken from: ${getObject(targetObject)?.label ?? targetObject} has no header field "${rule.field}".`;
  if (rule.when) {
    const when = fields.find((f) => f.api_name === rule.when!.field);
    if (!when || !same(when)) return `Taken from: "${rule.when.field}" (only when) must be a field in the same place.`;
  }
  return null;
}

/**
 * 1.0.44 (OI-60): a label another active field has in the same list of the type (its header, or
 * one table of its lines) is refused: `src/lib/catalog/field-labels.ts`.
 */
function labelTakenProblem(objectApiName: string, field: LabelledField): string | null {
  const other = fieldWithSameLabel(field, catalogLive().fields.filter((f) => f.object_api_name === objectApiName));
  if (!other) return null;
  const type = getObject(objectApiName)?.label ?? objectApiName;
  const where = field.zone_role === 'list' ? ' in the same table of lines' : '';
  return `${type} already has a field labelled "${other.label}" (${other.api_name})${where}. Two fields with one label cannot be told apart in a list, in Columns or in the Filter. Give this field another label.`;
}

function autoNumberFieldProblem(dataType: string, placement: string | null | undefined, rule: AutoNumber | null): string | null {
  if (!rule) return null;
  if (dataType !== 'text') return 'Number automatically applies only to Text fields.';
  if (placement === 'list') return 'Number automatically applies only to header fields, not lines.';
  return null;
}

export type UpdateFieldInput = Partial<Pick<FieldDefinition,
  'label' | 'is_required' | 'default_value' | 'value_set_api_name' |
  'lookup_object_api_name' | 'lookup_delete_rule' | 'sort_order' | 'active' | 'zone_role' |
  'show_in_column' | 'summary' | 'formula' | 'default_formula' | 'lookup_filter' | 'organization_list' | 'auto_number' |
  'line_group' | 'unit_of' | 'is_money' | 'taken_from'
>>;

export type FieldMutationResult =
  | { ok: true; field: FieldDefinition; references: number }
  | { ok: false; code: string; message: string; references?: number };

function fieldReferenceCount(objectApiName: string, apiName: string): number {
  return listInstances({ type_api_name: objectApiName }).filter((instance) =>
    Object.prototype.hasOwnProperty.call(instance.data, apiName),
  ).length;
}

export function updateFieldDefinition(
  objectApiName: string,
  apiName: string,
  input: UpdateFieldInput,
): FieldMutationResult {
  ensureCatalogHydrated();
  const index = catalogLive().fields.findIndex(
    (field) => field.object_api_name === objectApiName && field.api_name === apiName,
  );
  if (index < 0) return { ok: false, code: 'NOT_FOUND', message: `Unknown field '${apiName}'.` };
  const current = catalogLive().fields[index];
  if (input.label !== undefined && !input.label.trim()) {
    return { ok: false, code: 'LABEL_REQUIRED', message: 'Field label is required.' };
  }
  if (input.value_set_api_name && !getValueSetByApiName(input.value_set_api_name)) {
    return { ok: false, code: 'UNKNOWN_VALUE_SET', message: `Unknown value_set_api_name '${input.value_set_api_name}'.` };
  }
  let summaryPatch: { summary?: SummaryConfig | null } = {};
  if (input.summary !== undefined) {
    if (current.data_type !== 'summary') {
      return { ok: false, code: 'NOT_SUMMARY', message: 'summary applies only to Summary fields.' };
    }
    const checked = checkSummaryField(objectApiName, apiName, input.summary);
    if (!checked.ok) return checked;
    summaryPatch = { summary: checked.summary };
  }
  if (input.formula !== undefined || input.default_formula !== undefined) {
    if (input.formula !== undefined && current.data_type !== 'formula') {
      return { ok: false, code: 'NOT_FORMULA', message: 'formula applies only to Formula fields.' };
    }
    const problem = formulaFieldProblem(objectApiName, apiName, input.zone_role ?? current.zone_role ?? null, {
      formula: current.data_type === 'formula' ? (input.formula ?? current.formula ?? '') : null,
      default_formula: input.default_formula !== undefined ? input.default_formula : current.default_formula ?? null,
    });
    if (problem) return { ok: false, code: 'INVALID_FORMULA', message: problem };
  }
  let filterPatch: { lookup_filter?: LookupFilter | null } = {};
  if (input.lookup_filter !== undefined) {
    const filter = cleanLookupFilter(input.lookup_filter);
    const filterProblem = lookupFilterFieldProblem(objectApiName, filter, current.lookup_object_api_name);
    if (filterProblem) return { ok: false, code: 'INVALID_LOOKUP_FILTER', message: filterProblem };
    filterPatch = { lookup_filter: filter };
  }
  let listPatch: { organization_list?: OrganizationListUse | null } = {};
  if (input.organization_list !== undefined) {
    const problem = organizationListFieldProblem(objectApiName, input.organization_list, input.lookup_object_api_name ?? current.lookup_object_api_name);
    if (problem) return { ok: false, code: 'INVALID_ORGANIZATION_LIST', message: problem };
    listPatch = { organization_list: cleanOrganizationListUse(input.organization_list) };
  }
  let autoPatch: { auto_number?: AutoNumber | null } = {};
  if (input.auto_number !== undefined) {
    const rule = cleanAutoNumber(input.auto_number);
    const problem = autoNumberFieldProblem(current.data_type, input.zone_role ?? current.zone_role ?? null, rule);
    if (problem) return { ok: false, code: 'INVALID_AUTO_NUMBER', message: problem };
    autoPatch = { auto_number: rule };
  }
  if (input.line_group !== undefined) {
    const problem = lineGroupFieldProblem(input.line_group, input.zone_role ?? current.zone_role ?? null);
    if (problem) return { ok: false, code: 'INVALID_LINE_GROUP', message: problem };
  }
  let unitPatch: { unit_of?: UnitOf | null } = {};
  if (input.unit_of !== undefined) {
    const rule = cleanUnitOf(input.unit_of);
    const problem = unitOfFieldProblem(objectApiName, current.data_type, input.zone_role ?? current.zone_role ?? null, rule);
    if (problem) return { ok: false, code: 'INVALID_UNIT_OF', message: problem };
    unitPatch = { unit_of: rule };
  }
  let takenPatch: { taken_from?: TakenFrom | null } = {};
  if (input.taken_from !== undefined) {
    const rule = cleanTakenFrom(input.taken_from);
    const formulaNow = input.default_formula !== undefined ? input.default_formula : current.default_formula;
    const problem = takenFromFieldProblem(objectApiName, current.data_type, input.zone_role ?? current.zone_role ?? null, rule, !!formulaNow?.trim());
    if (problem) return { ok: false, code: 'INVALID_TAKEN_FROM', message: problem };
    takenPatch = { taken_from: rule };
  }
  const next: FieldDefinition = {
    ...current,
    ...input,
    ...summaryPatch,
    ...filterPatch,
    ...listPatch,
    ...autoPatch,
    ...unitPatch,
    ...takenPatch,
    ...(input.line_group !== undefined ? { line_group: input.line_group?.trim() || null } : {}),
    ...(input.is_money !== undefined ? { is_money: current.data_type === 'formula' && input.is_money === true } : {}),
    label: input.label !== undefined ? input.label.trim() : current.label,
  };
  // 1.0.44 (OI-60): only a change of label or place, or bringing a hidden field back, is checked,
  // so a field that already shares a label can still be edited until it is renamed.
  if (next.active !== false) {
    const typeFields = catalogLive().fields.filter((f) => f.object_api_name === objectApiName);
    if (labelPlaceChanged(current, next, typeFields)) {
      const labelProblem = labelTakenProblem(objectApiName, next);
      if (labelProblem) return { ok: false, code: 'LABEL_TAKEN', message: labelProblem };
    }
  }
  if (current.is_system) {
    // 1.0.55 (OI-30): what this install changed away from the release's outlasts a new release.
    const shipped = listSeedFieldDefinitions().find((f) => f.object_api_name === objectApiName && f.api_name === apiName);
    const edited = shipped ? KEPT_FIELD_ATTRIBUTES.filter((key) => !sameKept(next, shipped, key)) : [];
    if (edited.length) next.edited = edited;
    else delete next.edited;
  }
  catalogLive().fields[index] = next;
  persistCatalog();
  return { ok: true, field: next, references: fieldReferenceCount(objectApiName, apiName) };
}

export function retireFieldDefinition(objectApiName: string, apiName: string): FieldMutationResult {
  return updateFieldDefinition(objectApiName, apiName, { active: false });
}

export function deleteFieldDefinition(objectApiName: string, apiName: string): FieldMutationResult {
  const index = catalogLive().fields.findIndex(
    (field) => field.object_api_name === objectApiName && field.api_name === apiName,
  );
  if (index < 0) return { ok: false, code: 'NOT_FOUND', message: `Unknown field '${apiName}'.` };
  const field = catalogLive().fields[index];
  const references = fieldReferenceCount(objectApiName, apiName);
  if (field.is_system) {
    return { ok: false, code: 'SYSTEM_FIELD', message: 'System/reference fields cannot be hard-deleted.', references };
  }
  if (references > 0) {
    return { ok: false, code: 'FIELD_REFERENCED', message: 'Referenced fields must be retired instead of hard-deleted.', references };
  }
  catalogLive().fields.splice(index, 1);
  persistCatalog();
  return { ok: true, field, references: 0 };
}

// ---------------------------------------------------------------------------
// Value set mutations (Records Editor picklist options) — I5.6.32c
// ---------------------------------------------------------------------------

export interface CreateValueSetInput {
  api_name: string;
  label: string;
  description?: string;
  /** 1.0.31: the values follow a process or sequence: keep their order in lists. */
  keeps_order?: boolean;
  items?: Array<{ api_value: string; label: string; sort_order?: number }>;
}

export type ValueSetMutResult =
  | { ok: true; value_set: ValueSet; items: ValueSetItem[] }
  | { ok: false; code: string; message: string };

export function createValueSet(input: CreateValueSetInput): ValueSetMutResult {
  ensureCatalogHydrated();
  const apiName = (input.api_name || '').trim();
  if (!/^[a-z][a-z0-9_]*$/.test(apiName)) {
    return {
      ok: false,
      code: 'INVALID_API_NAME',
      message: 'api_name must be snake_case starting with a letter.',
    };
  }
  if (catalogLive().valueSets.some((v) => v.api_name === apiName)) {
    return { ok: false, code: 'EXISTS', message: `Value set '${apiName}' already exists.` };
  }
  const vs: ValueSet = {
    id: `vs-${apiName}`,
    api_name: apiName,
    label: (input.label || apiName).trim(),
    description: (input.description || '').trim(),
    ...(input.keeps_order === true ? { keeps_order: true } : {}),
  };
  catalogLive().valueSets.push(vs);
  const items: ValueSetItem[] = [];
  for (const [i, it] of (input.items || []).entries()) {
    const api_value = (it.api_value || '').trim();
    if (!api_value) continue;
    const item: ValueSetItem = {
      id: `vsi-${apiName}-${api_value}`,
      value_set_id: vs.id,
      api_value,
      label: (it.label || api_value).trim(),
      sort_order: it.sort_order ?? (i + 1) * 10,
      active: true,
    };
    catalogLive().valueSetItems.push(item);
    items.push(item);
  }
  persistCatalog();
  return { ok: true, value_set: vs, items };
}

/** 1.0.32: does this value ship with VBA (the catalog seed)? A new seed pack puts shipped values back. */
export function isSeedValueSetItem(valueSetApiName: string, apiValue: string): boolean {
  return !!seedValueSetItem(valueSetApiName, apiValue);
}

/** 1.0.34: the value as the release ships it (its shipped label and whether it ships offered). */
export function seedValueSetItem(valueSetApiName: string, apiValue: string): ValueSetItem | undefined {
  const vs = valueSets.find((v) => v.api_name === valueSetApiName);
  return vs ? valueSetItems.find((i) => i.value_set_id === vs.id && i.api_value === apiValue) : undefined;
}

/**
 * Change a picklist: how it is listed (1.0.31: its own order, or alphabetical), and its label and
 * description (1.0.32). One that ships with VBA takes all three from the release.
 */
export function updateValueSet(apiName: string, input: { keeps_order?: boolean; label?: string; description?: string }): ValueSetMutResult {
  ensureCatalogHydrated();
  const vs = catalogLive().valueSets.find((v) => v.api_name === apiName);
  if (!vs) return { ok: false, code: 'NOT_FOUND', message: `Unknown value set '${apiName}'.` };
  const sent = (['keeps_order', 'label', 'description'] as const).filter((k) => input[k] !== undefined);
  // A picklist that ships with VBA takes these from the release (a new seed pack puts them back).
  if (sent.length && valueSets.some((v) => v.api_name === apiName)) {
    return { ok: false, code: 'SYSTEM_VALUE_SET', message: `${vs.label} comes with VBA: its name and how it is listed are set by the release. Make your own picklist to choose.` };
  }
  if (input.label !== undefined) {
    const label = input.label.trim();
    if (!label) return { ok: false, code: 'VALIDATION', message: 'A picklist needs a label.' };
    vs.label = label;
  }
  if (input.description !== undefined) vs.description = input.description.trim();
  if (input.keeps_order !== undefined) {
    if (input.keeps_order) vs.keeps_order = true;
    else delete vs.keeps_order;
  }
  persistCatalog();
  return { ok: true, value_set: vs, items: listValueSetItems(vs.id) };
}

/**
 * 1.0.32: change one value of a picklist: its label, its place in the order, whether it is offered
 * (`active`), or its developer value (`new_api_value`). Renaming rewrites the fields that default to
 * it here; the caller rewrites the records (src/lib/catalog/value-usage.ts).
 * 1.0.34: a value that ships with VBA takes a label and `active` too, and keeps them through a new
 * release (`edited`). Its developer value and its place in the order stay the release's
 * (SYSTEM_VALUE): shipped buttons, posting rules and code name the developer value.
 */
export function updateValueSetItem(
  valueSetApiName: string,
  apiValue: string,
  input: { label?: string; sort_order?: number; active?: boolean; new_api_value?: string },
): ValueSetMutResult & { renamed_to?: string } {
  ensureCatalogHydrated();
  const vs = catalogLive().valueSets.find((v) => v.api_name === valueSetApiName);
  if (!vs) return { ok: false, code: 'NOT_FOUND', message: `Unknown value set '${valueSetApiName}'.` };
  const item = catalogLive().valueSetItems.find((i) => i.value_set_id === vs.id && i.api_value === apiValue);
  if (!item) return { ok: false, code: 'ITEM_NOT_FOUND', message: `Option '${apiValue}' not found on ${vs.label}.` };
  const shipped = seedValueSetItem(valueSetApiName, apiValue);
  if (shipped) {
    if (input.new_api_value !== undefined && input.new_api_value.trim() !== apiValue) {
      return { ok: false, code: 'SYSTEM_VALUE', message: `"${item.label}" comes with VBA: its developer value stays "${apiValue}", because shipped buttons and rules name it. Its label, and whether it is offered, can be changed.` };
    }
    if (input.sort_order !== undefined && input.sort_order !== item.sort_order) {
      return { ok: false, code: 'SYSTEM_VALUE', message: `"${item.label}" comes with VBA: its place in the order is set by the release. Its label, and whether it is offered, can be changed.` };
    }
  }
  // A copy, put in place of the row: the row may be the release's own (shipped values are shared).
  const next: ValueSetItem = { ...item };
  let renamedTo: string | undefined;
  if (input.new_api_value !== undefined && input.new_api_value.trim() !== apiValue) {
    const to = input.new_api_value.trim();
    if (!/^[a-z0-9][a-z0-9_]{0,63}$/.test(to)) {
      return { ok: false, code: 'INVALID_API_VALUE', message: 'A developer value is lower-case letters, digits and _ (e.g. in_review).' };
    }
    if (catalogLive().valueSetItems.some((i) => i.value_set_id === vs.id && i.api_value === to)) {
      return { ok: false, code: 'EXISTS', message: `${vs.label} already has a value "${to}". To merge the two, delete this one with that as its replacement.` };
    }
    remapValueSetItemReferences(valueSetApiName, apiValue, to);
    next.api_value = to;
    renamedTo = to;
  }
  if (input.label !== undefined) {
    const label = input.label.trim();
    if (!label) return { ok: false, code: 'VALIDATION', message: 'A value needs a label.' };
    next.label = label;
  }
  if (input.sort_order !== undefined && Number.isFinite(input.sort_order)) next.sort_order = input.sort_order;
  if (input.active !== undefined) next.active = input.active;
  if (shipped) {
    if (next.label !== shipped.label || next.active !== shipped.active) next.edited = true;
    else delete next.edited;
  }
  const rows = catalogLive().valueSetItems;
  rows[rows.indexOf(item)] = next;
  persistCatalog();
  return { ok: true, value_set: vs, items: listValueSetItemsAll(vs.id), ...(renamedTo ? { renamed_to: renamedTo } : {}) };
}

export function addValueSetItem(
  valueSetApiName: string,
  input: { api_value: string; label: string; sort_order?: number },
): ValueSetMutResult {
  const vs = getValueSetByApiName(valueSetApiName);
  if (!vs) {
    return { ok: false, code: 'NOT_FOUND', message: `Unknown value set '${valueSetApiName}'.` };
  }
  const api_value = (input.api_value || '').trim();
  if (!api_value) {
    return { ok: false, code: 'INVALID', message: 'api_value is required.' };
  }
  if (catalogLive().valueSetItems.some((i) => i.value_set_id === vs.id && i.api_value === api_value)) {
    return { ok: false, code: 'EXISTS', message: `Option '${api_value}' already exists.` };
  }
  const siblings = catalogLive().valueSetItems.filter((i) => i.value_set_id === vs.id);
  const item: ValueSetItem = {
    id: `vsi-${vs.api_name}-${api_value}`,
    value_set_id: vs.id,
    api_value,
    label: (input.label || api_value).trim(),
    sort_order: input.sort_order ?? siblings.reduce((m, i) => Math.max(m, i.sort_order), 0) + 10,
    active: true,
  };
  catalogLive().valueSetItems.push(item);
  persistCatalog();
  return { ok: true, value_set: vs, items: listValueSetItems(vs.id) };
}


export type DeleteValueSetItemResult =
  | { ok: true; value_set: ValueSet; items: ValueSetItem[]; remapped: number }
  | { ok: false; code: string; message: string; reference_count?: number };

/** Count fixture references to a picklist api_value (field defaults + record instance data). */
export function countValueSetItemReferences(
  valueSetApiName: string,
  apiValue: string,
): number {
  const vs = getValueSetByApiName(valueSetApiName);
  if (!vs) return 0;
  let count = 0;
  for (const f of catalogLive().fields) {
    if (f.value_set_api_name !== valueSetApiName) continue;
    if (f.default_value === apiValue) {
      count += 1;
      continue;
    }
    if (
      f.default_value &&
      f.data_type === 'multipicklist' &&
      f.default_value
        .split(',')
        .map((s) => s.trim())
        .includes(apiValue)
    ) {
      count += 1;
    }
  }
  const fieldsForVs = catalogLive().fields.filter(
    (f) => f.value_set_api_name === valueSetApiName,
  );
  const fieldNames = new Set(fieldsForVs.map((f) => f.api_name));
  for (const inst of listInstances({})) {
    if (inst.status === apiValue && fieldNames.has('status')) count += 1;
    for (const [k, v] of Object.entries(inst.data || {})) {
      if (!fieldNames.has(k)) continue;
      if (v === apiValue) count += 1;
      else if (
        typeof v === 'string' &&
        v
          .split(',')
          .map((s) => s.trim())
          .includes(apiValue)
      ) {
        count += 1;
      }
    }
  }
  return count;
}

function remapValueSetItemReferences(
  valueSetApiName: string,
  fromValue: string,
  toValue: string,
): number {
  let remapped = 0;
  for (const f of catalogLive().fields) {
    if (f.value_set_api_name !== valueSetApiName) continue;
    if (f.default_value === fromValue) {
      f.default_value = toValue;
      remapped += 1;
    } else if (f.default_value && f.data_type === 'multipicklist') {
      const parts = f.default_value.split(',').map((s) => s.trim());
      if (parts.includes(fromValue)) {
        f.default_value = parts.map((p) => (p === fromValue ? toValue : p)).join(',');
        remapped += 1;
      }
    }
  }
  const fieldsForVs = catalogLive().fields.filter(
    (f) => f.value_set_api_name === valueSetApiName,
  );
  const fieldNames = new Set(fieldsForVs.map((f) => f.api_name));
  for (const inst of listInstances({})) {
    if (fieldNames.has('status') && inst.status === fromValue) {
      (inst as { status: string }).status = toValue;
      remapped += 1;
    }
    for (const k of Object.keys(inst.data || {})) {
      if (!fieldNames.has(k)) continue;
      const v = inst.data[k];
      if (v === fromValue) {
        inst.data[k] = toValue;
        remapped += 1;
      } else if (typeof v === 'string' && v.includes(',')) {
        const parts = v.split(',').map((s) => s.trim());
        if (parts.includes(fromValue)) {
          inst.data[k] = parts.map((p) => (p === fromValue ? toValue : p)).join(',');
          remapped += 1;
        }
      }
    }
  }
  return remapped;
}

/**
 * 1.0.33 (OI-22): field rules that name a picklist value follow a rename or a replacement. A lookup
 * field's filter names a value of a field on the records it lists; a summary field's filter names a
 * value of a lines field of its own type. `to: null` only counts them.
 */
export function renameValueInFieldRules(valueSetApiName: string, from: string, to: string | null): number {
  ensureCatalogHydrated();
  const fields = catalogLive().fields;
  const usesSet = (objectApiName: string | null | undefined, fieldApiName: string | null | undefined) =>
    !!objectApiName && !!fieldApiName &&
    fields.some((f) => f.object_api_name === objectApiName && f.api_name === fieldApiName && f.value_set_api_name === valueSetApiName);
  let hits = 0;
  for (const f of fields) {
    const filter = f.lookup_filter;
    if (filter && !filter.from_field && usesSet(f.lookup_object_api_name, filter.field)) {
      hits += renameInSlot(filter.value, (next) => { f.lookup_filter = { ...filter, value: next }; }, from, to);
    }
    const summary = f.summary;
    if (summary?.filter_field && usesSet(f.object_api_name, summary.filter_field)) {
      hits += renameInSlot(summary.filter_value, (next) => { f.summary = { ...summary, filter_value: next }; }, from, to);
    }
  }
  if (hits && to !== null) persistCatalog();
  return hits;
}

/** 1.0.33: does this object's field take its values from this picklist? */
export function fieldUsesValueSet(objectApiName: string, fieldApiName: string, valueSetApiName: string): boolean {
  ensureCatalogHydrated();
  return catalogLive().fields.some(
    (f) => f.object_api_name === objectApiName && f.api_name === fieldApiName && f.value_set_api_name === valueSetApiName,
  );
}

/**
 * Delete a picklist option. When existing references are found, replacement_api_value
 * is required and all fixture references are remapped to it (I5.6.32 Slice 2.1 #220).
 */
export function deleteValueSetItem(
  valueSetApiName: string,
  apiValue: string,
  replacementApiValue?: string | null,
): DeleteValueSetItemResult {
  const vs = getValueSetByApiName(valueSetApiName);
  if (!vs) {
    return { ok: false, code: 'NOT_FOUND', message: `Unknown value set '${valueSetApiName}'.` };
  }
  const itemIdx = catalogLive().valueSetItems.findIndex(
    (i) => i.value_set_id === vs.id && i.api_value === apiValue && i.active,
  );
  if (itemIdx < 0) {
    return {
      ok: false,
      code: 'ITEM_NOT_FOUND',
      message: `Option '${apiValue}' not found on value set '${valueSetApiName}'.`,
    };
  }
  // 1.0.34: a shipped value came back at the next start (the release lists it). Hide it instead.
  if (isSeedValueSetItem(valueSetApiName, apiValue)) {
    return { ok: false, code: 'SYSTEM_VALUE', message: `"${catalogLive().valueSetItems[itemIdx].label}" comes with VBA and cannot be deleted. Hide it: Edit, then turn Offered in lists off.` };
  }
  const remaining = catalogLive().valueSetItems.filter(
    (i) => i.value_set_id === vs.id && i.active && i.api_value !== apiValue,
  );
  const refs = countValueSetItemReferences(valueSetApiName, apiValue);
  if (refs > 0) {
    const replacement = (replacementApiValue || '').trim();
    if (!replacement) {
      return {
        ok: false,
        code: 'REPLACEMENT_REQUIRED',
        message: `Option '${apiValue}' is used by ${refs} reference(s). Pick a replacement from the remaining options.`,
        reference_count: refs,
      };
    }
    if (replacement === apiValue) {
      return {
        ok: false,
        code: 'INVALID_REPLACEMENT',
        message: 'Replacement must be a different option.',
        reference_count: refs,
      };
    }
    if (!remaining.some((i) => i.api_value === replacement)) {
      return {
        ok: false,
        code: 'INVALID_REPLACEMENT',
        message: `Replacement '${replacement}' is not an active option on this picklist.`,
        reference_count: refs,
      };
    }
    const remapped = remapValueSetItemReferences(valueSetApiName, apiValue, replacement);
    catalogLive().valueSetItems.splice(itemIdx, 1);
    persistCatalog();
    return { ok: true, value_set: vs, items: listValueSetItems(vs.id), remapped };
  }
  catalogLive().valueSetItems.splice(itemIdx, 1);
  persistCatalog();
  return { ok: true, value_set: vs, items: listValueSetItems(vs.id), remapped: 0 };
}

/** Remove catalog object + its field/layout definitions (custom type cascade). */
export function cascadeDeleteObjectForRecordType(objectApiName: string): {
  fields_removed: number;
  layouts_removed: number;
  object_removed: boolean;
} {
  const beforeFields = catalogLive().fields.length;
  catalogLive().fields = catalogLive().fields.filter(
    (f) => f.object_api_name !== objectApiName,
  );
  const fields_removed = beforeFields - catalogLive().fields.length;

  const beforeLayouts = catalogLive().layouts.length;
  catalogLive().layouts = catalogLive().layouts.filter(
    (l) => l.object_api_name !== objectApiName,
  );
  const layouts_removed = beforeLayouts - catalogLive().layouts.length;

  const objIdx = catalogLive().objects.findIndex((o) => o.api_name === objectApiName);
  let object_removed = false;
  if (objIdx >= 0) {
    // Only remove non-core objects that were registered for custom record types
    const obj = catalogLive().objects[objIdx];
    if (obj.core_kind === 'faculty_record' || obj.instance_collection == null) {
      catalogLive().objects.splice(objIdx, 1);
      object_removed = true;
    }
  }
  persistCatalog();
  return { fields_removed, layouts_removed, object_removed };
}

export function ensureObjectForRecordType(input: {
  api_name: string;
  label: string;
  description?: string;
  faculty?: string;
}): ObjectDefinition {
  const existing = getObject(input.api_name);
  let changed = false;
  const obj =
    existing ??
    ({
      api_name: input.api_name,
      label: input.label,
      description: input.description || `Record type ${input.api_name}`,
      core_kind: 'faculty_record',
      instance_collection: null,
      extensible: true,
      faculty: input.faculty,
    } as ObjectDefinition);
  if (!existing) {
    catalogLive().objects.push(obj);
    changed = true;
  }

  // Seed locked platform defaults + status so zone subtabs render real catalog fields.
  const ensureField = (
    apiName: string,
    label: string,
    sortOrder: number,
    opts?: {
      data_type?: FieldDefinition["data_type"];
      required?: boolean;
      lookup?: string | null;
      value_set?: string | null;
    },
  ) => {
    const has = catalogLive().fields.some(
      (f) => f.object_api_name === input.api_name && f.api_name === apiName,
    );
    if (has) return;
    catalogLive().fields.push({
      id: `fld-${input.api_name}-${apiName}`,
      object_api_name: input.api_name,
      api_name: apiName,
      label,
      data_type: opts?.data_type ?? "text",
      is_system: true,
      is_required: opts?.required ?? apiName === "name",
      default_value: null,
      value_set_api_name: opts?.value_set ?? null,
      lookup_object_api_name: opts?.lookup ?? null,
      sort_order: sortOrder,
      active: true,
      zone_role: "header",
    });
    changed = true;
  };
  for (const seed of PLATFORM_DEFAULT_FIELDS) {
    ensureField(seed.api_name, seed.label, seed.sort_order, {
      data_type: seed.data_type,
      required: seed.is_required,
      lookup: seed.lookup_object_api_name,
    });
  }
  ensureField("status", "Status", 20, { data_type: "picklist", value_set: "record_status" });
  if (changed) persistCatalog();
  return obj;
}

/** Repair path: register catalog objects for every known record type (existing custom types). */
export function ensureObjectsForAllRecordTypes(
  types: Array<{
    api_name: string;
    label: string;
    description?: string;
    parent_kind?: string;
    parent_api_name?: string;
    object_api_name?: string;
  }>,
): { ensured: string[] } {
  const ensured: string[] = [];
  for (const t of types) {
    const api = (t.object_api_name || t.api_name || '').trim();
    if (!api) continue;
    ensureObjectForRecordType({
      api_name: api,
      label: t.label || api,
      description: t.description,
      faculty: t.parent_kind === 'faculty' ? t.parent_api_name : undefined,
    });
    ensured.push(api);
  }
  return { ensured: [...new Set(ensured)] };
}
