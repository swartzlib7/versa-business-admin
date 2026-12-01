-- 1.0.40: Exchange keeps one row per item and operation (a Create, an Update, a Delete). Each
-- exchange looks up its item's rows; this index answers that without reading the other rows.
CREATE INDEX IF NOT EXISTS "record_exchange_item_idx" ON "record" (("header"->>'integration_id'), ("header"->>'source_id')) WHERE "header"->>'origin' IN ('inbound', 'outbound');
