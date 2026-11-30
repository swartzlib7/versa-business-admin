-- 1.0.36 (state_upgradability.md §11): four tables from an early catalog design that no code reads.
-- The catalog is the release's seed plus the install's overlay (catalog_overlay). value_set and
-- value_set_item held only what scripts/seed.mjs wrote into them; field_definition and
-- layout_definition were never filled.
DROP TABLE IF EXISTS "value_set_item";
DROP TABLE IF EXISTS "value_set";
DROP TABLE IF EXISTS "field_definition";
DROP TABLE IF EXISTS "layout_definition";
