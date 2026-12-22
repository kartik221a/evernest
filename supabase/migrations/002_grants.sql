-- ============================================================================
-- Evernest — permissions fix (run once in the Supabase SQL Editor)
--
-- Needed when the tables already exist but the game still says "One-time
-- database setup": the anon/authenticated roles never received table
-- privileges. This happens when tables are created from the SQL Editor on
-- newer Supabase projects. Symptom: REST API returns 42501
-- "permission denied for table ..." instead of table data.
--
-- Safe to re-run. RLS policies still restrict what each role can do.
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

-- Make sure tables created in the future get privileges too.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

-- Refresh the PostgREST schema cache.
notify pgrst, 'reload schema';

-- Done. Press "Retry connection" in the game.
