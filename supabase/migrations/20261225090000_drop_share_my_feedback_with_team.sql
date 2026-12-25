-- share_my_feedback_with_team() updates public.feedback, which
-- 20261206040000_drop_unused_feedback_and_systeme.sql dropped, so every call
-- fails with "relation public.feedback does not exist". The settings page's
-- "share my existing data" button called it alongside the other
-- share_my_*_with_team() functions and showed "分享失敗" whenever nothing else
-- was left to share.
--
-- Deployment order: deploy the application code first (it no longer calls this
-- function), then apply this migration.

drop function if exists public.share_my_feedback_with_team();
