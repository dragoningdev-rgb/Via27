-- ============================================================================
-- Via27 — Grant service_role privileges on public schema & tables
-- Fixes PostgreSQL 42501 ("permission denied for table ...") when querying
-- via SUPABASE_SERVICE_ROLE_KEY (including sb_secret_* keys).
-- Preserves strict REVOKE ALL from anon & authenticated.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;
