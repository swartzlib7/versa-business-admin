-- 1.0.39 (state_upgradability.md §11): the departments table and a user's department go.
--
-- Only the install seed before 0.7.136 wrote departments, and nothing showed one: the table was
-- only joined when users were read. `npm run db:migrate` saves any rows the table still holds,
-- and which user pointed at which, to .data/removed before this runs (scripts/db-migrate.mjs).
ALTER TABLE "users" DROP COLUMN IF EXISTS "department_id";
--> statement-breakpoint
DROP TABLE IF EXISTS "departments";
