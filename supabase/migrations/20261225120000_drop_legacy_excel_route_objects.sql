-- Objects only the original, gameless Excel route used. That route now redirects to the
-- Excel Master digital game, and lesson order lives in digital_games.lesson_ids:
--
-- - lesson_order_mappings: a second copy of each game's lesson order that the game editor
--   also wrote and the legacy route read. Nothing reads or writes it any more.
-- - get_public_lesson(text): one lesson's student content for the legacy route; game routes
--   get lessons from get_public_game_manifest.
--
-- Deployment order: deploy the application code first, then apply this migration.

drop table if exists public.lesson_order_mappings;
drop function if exists public.get_public_lesson(text);
