-- 1.0.49 (OI-50): the request log says how each call was answered.
-- The HTTP status of the answer; 0 when the caller went away before an answer was sent.
-- Rows written before 1.0.49 keep no status (NULL): it was not known when they were written.
ALTER TABLE "request_log" ADD COLUMN IF NOT EXISTS "status" integer;
