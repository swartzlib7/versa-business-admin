-- 1.0.45 (state_upgradability.md §11.8): the marker row of a deleted upgrade step goes.
--
-- The step `shipments-before-stock` (1.0.30) left one row in stock_posting_skip whose record_id is
-- no record: it only said the step had run. The step is deleted with the oldest version 1.0.43,
-- so nothing reads the row. The shipments the step listed stay on the never-post list.
DELETE FROM "stock_posting_skip" WHERE "record_id" = '__shipments_before_stock_1_0_30__';
