-- 1.0.35 (state_zone_erd.md "The model as confirmed"): a bridging record carries its own fields
-- (the Timing of an integration on a Schedule, for one). Kept as one JSON object per bridge; which
-- fields a kind of bridge has is in the catalog of relation kinds (src/lib/relations/kinds.ts).
ALTER TABLE "record_relations" ADD COLUMN IF NOT EXISTS "data" jsonb DEFAULT '{}'::jsonb NOT NULL;
CREATE INDEX IF NOT EXISTS "record_relations_kind_idx" ON "record_relations" ("relation_kind");
