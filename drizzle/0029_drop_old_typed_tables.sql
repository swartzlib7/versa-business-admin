-- 1.0.37 (state_upgradability.md §11.8): the tables projects, products and parties go.
--
-- Projects and products have been records (executive_project, production_product) since 0.7.
-- Until 1.0.36 the server copied any row of the old tables that was not a record yet, with the
-- same id, the first time projects or products were read after every start. This migration makes
-- that copy one last time, for an install where it never ran, and then drops the tables.
-- parties was never read or written by any release.
--
-- One transaction. A project or product that is already a record is left as it is.

--> statement-breakpoint
DO $$
DECLARE
  project_type text;
  product_type text;
BEGIN
  SELECT rt.id INTO project_type FROM record_type rt WHERE rt.api_name = 'executive_project' LIMIT 1;
  SELECT rt.id INTO product_type FROM record_type rt WHERE rt.api_name = 'production_product' LIMIT 1;

  IF to_regclass('public.projects') IS NOT NULL THEN
    IF project_type IS NULL AND EXISTS (SELECT 1 FROM projects p WHERE NOT EXISTS (SELECT 1 FROM record r WHERE r.id = p.id)) THEN
      RAISE EXCEPTION 'The old projects table holds rows that are not records, and the Projects record type is not registered yet. Start the release this install is on once, then run this migration again.';
    END IF;
    IF project_type IS NOT NULL THEN
      INSERT INTO record (id, org_id, record_type_id, header)
      SELECT
        p.id,
        p.organization_id,
        project_type,
        jsonb_build_object(
          'name', p.name,
          'status', p.status,
          'description', COALESCE(p.description, ''),
          'priority', p.priority,
          'owner_id', COALESCE(p.owner_user_id, ''),
          'owner_name', COALESCE(u.name, ''),
          'start_date', COALESCE(p.start_date::text, ''),
          'target_date', COALESCE(p.target_date::text, '')
        )
      FROM projects p
      LEFT JOIN users u ON u.id = p.owner_user_id
      WHERE NOT EXISTS (SELECT 1 FROM record r WHERE r.id = p.id);
    END IF;
  END IF;

  IF to_regclass('public.products') IS NOT NULL THEN
    IF product_type IS NULL AND EXISTS (SELECT 1 FROM products p WHERE NOT EXISTS (SELECT 1 FROM record r WHERE r.id = p.id)) THEN
      RAISE EXCEPTION 'The old products table holds rows that are not records, and the Products record type is not registered yet. Start the release this install is on once, then run this migration again.';
    END IF;
    IF product_type IS NOT NULL THEN
      INSERT INTO record (id, org_id, record_type_id, header)
      SELECT
        p.id,
        p.organization_id,
        product_type,
        jsonb_build_object(
          'name', p.name,
          'status', p.status,
          'tagline', COALESCE(p.tagline, ''),
          'description', COALESCE(p.description, ''),
          'category', COALESCE(p.category, ''),
          'features', CASE WHEN jsonb_typeof(p.data -> 'features') = 'array' THEN (p.data -> 'features')::text ELSE '[]' END
        )
      FROM products p
      WHERE NOT EXISTS (SELECT 1 FROM record r WHERE r.id = p.id);
    END IF;
  END IF;
END $$;
--> statement-breakpoint
DROP TABLE IF EXISTS "projects";
--> statement-breakpoint
DROP TABLE IF EXISTS "products";
--> statement-breakpoint
DROP TABLE IF EXISTS "parties";
