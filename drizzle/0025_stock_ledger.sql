-- 1.0.29 (state_stock.md §4): the stock ledger. Every change to stock is a movement row; rows are
-- never changed or deleted (a correction or an un-posted document writes new rows). stock_level
-- (on hand per product per Location) and stock_cost (totals and average cost per product) are
-- kept in the same transaction as the movements, under a lock on the product's stock_cost row.
CREATE TABLE IF NOT EXISTS "stock_movement" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
  "product_id" text NOT NULL,
  "location_id" text NOT NULL,
  "qty" numeric(20, 6) NOT NULL,
  "unit_cost" numeric(20, 8) DEFAULT 0 NOT NULL,
  "value" numeric(20, 6) DEFAULT 0 NOT NULL,
  "cost_unknown" boolean DEFAULT false NOT NULL,
  "kind" text NOT NULL,
  "source_record_id" text,
  "source_type" text,
  "source_line_id" text,
  "reverses_id" text,
  "posted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "posted_by" text
);
CREATE INDEX IF NOT EXISTS "stock_movement_product_idx" ON "stock_movement" ("product_id", "posted_at");
CREATE INDEX IF NOT EXISTS "stock_movement_source_idx" ON "stock_movement" ("source_record_id");
CREATE INDEX IF NOT EXISTS "stock_movement_reverses_idx" ON "stock_movement" ("reverses_id");
CREATE TABLE IF NOT EXISTS "stock_level" (
  "product_id" text NOT NULL,
  "location_id" text NOT NULL,
  "qty" numeric(20, 6) DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "stock_level_pk" PRIMARY KEY ("product_id", "location_id")
);
CREATE TABLE IF NOT EXISTS "stock_cost" (
  "product_id" text PRIMARY KEY NOT NULL,
  "qty" numeric(20, 6) DEFAULT 0 NOT NULL,
  "avg_cost" numeric(20, 8) DEFAULT 0 NOT NULL,
  "has_cost" boolean DEFAULT false NOT NULL,
  "check_cost" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
