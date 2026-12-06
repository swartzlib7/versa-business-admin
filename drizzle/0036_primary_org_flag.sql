-- 1.0.53 (state_zone_erd.md statement 3, OI-26): the Primary Org is the organization that carries
-- the flag, and only that.
--
-- Until 1.0.52 an install whose Primary Org never carried the flag (`data.is_primary`) took its
-- first organization of type "internal" as the Primary Org: every install made by
-- `npm run db:seed` before 1.0.53 is one. From 1.0.53 nothing reads the type, so that organization
-- gets the flag here, before the first start: the stored catalog is kept under the Primary Org's
-- id, so the start itself has to find it. An install that has a flagged organization is left alone.
UPDATE "organizations"
SET "data" = "data" || '{"is_primary": true}'::jsonb
WHERE "id" = (SELECT "id" FROM "organizations" WHERE "org_type" = 'internal' ORDER BY "created_at", "id" LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM "organizations" WHERE "data"->'is_primary' = 'true'::jsonb);
