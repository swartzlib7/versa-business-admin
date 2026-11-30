-- 1.0.39 (OI-46): the waiting rows of an Integration's queue, found without reading the whole log.
--
-- Exchange rows are kept for good (state_integrations.md I15), and every save on an install with a
-- push Integration asks "is a row for this item already waiting?" (exchange-store.ts findOpenRow,
-- listOpenRows). That read every Exchange row there has ever been: 49 ms a look-up at 200,000 rows.
-- The index holds only the outbound rows still new or pending, so it stays small.
CREATE INDEX IF NOT EXISTS "record_open_outbound_idx" ON "record" (("header"->>'integration_id'), ("header"->>'source_id')) WHERE "header"->>'origin' = 'outbound' AND "header"->>'status' IN ('new', 'pending');
