-- The result page listens for new and updated rows in api_results, so a
-- drawing's result appears as soon as the analysis is saved. That needs the
-- table in the supabase_realtime publication. The hosted project had it turned
-- on in the dashboard, but no migration did, so a local database never updated
-- the page without a refresh. Adding it here is a no-op where it is already on.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'api_results'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.api_results;
  END IF;
END
$$;
