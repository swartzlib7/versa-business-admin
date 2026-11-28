-- 1.0.30 (state_stock.md §6.5): records that must never post to the stock ledger. Shipments take
-- stock out from 1.0.30; the ones already Shipped or Delivered left before stock was kept, so this
-- upgrade lists them here once and the ledger leaves them alone, whatever is saved on them later.
CREATE TABLE IF NOT EXISTS "stock_posting_skip" (
  "record_id" text PRIMARY KEY NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
INSERT INTO "stock_posting_skip" ("record_id", "reason")
SELECT r."id", 'Shipped before stock was kept (upgrade to 1.0.30)'
FROM "record" r JOIN "record_type" t ON t."id" = r."record_type_id"
WHERE t."api_name" = 'production_shipment'
  AND lower(coalesce(r."header"->>'status', '')) IN ('shipped', 'delivered')
ON CONFLICT ("record_id") DO NOTHING;
