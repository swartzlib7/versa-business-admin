-- 1.0.40: two logs, each trimmed by its limit in Settings → Data retention (state_data_retention.md).
-- mail_log: one row per message VBA sent or failed to send. No message text: a reset or
-- confirmation message carries a sign-in link.
CREATE TABLE IF NOT EXISTS "mail_log" (
  "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "recipient" text NOT NULL,
  "subject" text NOT NULL,
  "status" text NOT NULL,
  "error" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mail_log_created_idx" ON "mail_log" ("created_at");
--> statement-breakpoint
-- request_log: one row per call to an /api address (not /api/health). The address without its
-- query, who called, and from where. No request or answer body.
CREATE TABLE IF NOT EXISTS "request_log" (
  "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "method" text NOT NULL,
  "path" text NOT NULL,
  "caller_kind" text NOT NULL,
  "caller_id" text DEFAULT '' NOT NULL,
  "address" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "request_log_created_idx" ON "request_log" ("created_at");
