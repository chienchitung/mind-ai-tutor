-- Drop unused legacy `feedback` table and Systeme.io integration tables.
-- Deployment order: deploy the updated application code FIRST (which removes
-- all reads/writes to these tables), then run this migration in Supabase SQL Editor.

DROP TABLE IF EXISTS public.systeme_course_events CASCADE;
DROP TABLE IF EXISTS public.systeme_integrations CASCADE;
DROP TABLE IF EXISTS public.feedback CASCADE;
