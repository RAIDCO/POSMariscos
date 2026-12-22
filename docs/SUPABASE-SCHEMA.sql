-- =============================================================================
-- MARISCOS POS — SUPABASE CLOUD REPLICA SCHEMA (IDEMPOTENT OUTBOX RECEIVER)
-- =============================================================================
-- Instructions:
-- 1. Create a new project at https://supabase.com
-- 2. Open the SQL Editor in your Supabase dashboard and paste this entire script.
-- 3. Click "Run".
-- 4. Copy your Project URL (https://<project-ref>.supabase.co) and API Key
--    (anon or service_role key) into Mariscos POS -> Caja y Administración ->
--    Nube Supabase y Respaldos.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.pos_cloud_events (
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  terminal_id TEXT NOT NULL DEFAULT 'term-caja-1',
  op TEXT NOT NULL CHECK (op IN ('UPSERT', 'VOID')),
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (table_name, record_id)
);

CREATE INDEX IF NOT EXISTS idx_pos_cloud_events_updated
  ON public.pos_cloud_events (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_pos_cloud_events_table
  ON public.pos_cloud_events (table_name);

-- Enable Row Level Security (RLS) and allow authenticated / anon POS terminal sync
ALTER TABLE public.pos_cloud_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pos_terminal_upsert_policy" ON public.pos_cloud_events;
CREATE POLICY "pos_terminal_upsert_policy"
  ON public.pos_cloud_events
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- =============================================================================
-- OWNER REMOTE REPORTING VIEWS (Query from phone or Supabase Table Editor)
-- =============================================================================

CREATE OR REPLACE VIEW public.v_remote_sales AS
SELECT
  record_id AS sale_id,
  terminal_id,
  op AS last_op,
  (payload->>'folio')::INTEGER AS folio,
  (payload->>'totalCents')::BIGINT AS total_cents,
  ROUND(((payload->>'totalCents')::NUMERIC / 100.0), 2) AS total_mxn,
  payload->>'reason' AS void_reason,
  updated_at
FROM public.pos_cloud_events
WHERE table_name = 'sales'
ORDER BY updated_at DESC;

CREATE OR REPLACE VIEW public.v_remote_purchases AS
SELECT
  record_id AS purchase_id,
  terminal_id,
  (payload->>'totalCostCents')::BIGINT AS total_cost_cents,
  ROUND(((payload->>'totalCostCents')::NUMERIC / 100.0), 2) AS total_cost_mxn,
  updated_at
FROM public.pos_cloud_events
WHERE table_name = 'purchases'
ORDER BY updated_at DESC;

CREATE OR REPLACE VIEW public.v_remote_fiado AS
SELECT
  record_id AS entry_id,
  table_name,
  payload,
  updated_at
FROM public.pos_cloud_events
WHERE table_name IN ('customers', 'fiado_ledger')
ORDER BY updated_at DESC;

