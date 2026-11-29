-- Performance follow-ups from the Supabase advisors (2026-11-29). Nothing here changes who can
-- see or change what, except dropping the four old digital_games policies (see below).

-- 1. Row-level security: call auth.uid() once per query, not once per row.
--    Each policy keeps its exact condition; only auth.uid() becomes (select auth.uid()).
alter policy assignments_delete_own on public.assignments using (((select auth.uid()) = user_id));
alter policy assignments_insert_own on public.assignments with check (((select auth.uid()) = user_id));
alter policy assignments_select_own on public.assignments using (((select auth.uid()) = user_id));
alter policy assignments_update_own on public.assignments using (((select auth.uid()) = user_id)) with check (((select auth.uid()) = user_id));
alter policy attendance_delete_own on public.attendance using (((select auth.uid()) = user_id));
alter policy attendance_insert_own on public.attendance with check (((select auth.uid()) = user_id));
alter policy attendance_select_own on public.attendance using (((select auth.uid()) = user_id));
alter policy attendance_update_own on public.attendance using (((select auth.uid()) = user_id)) with check (((select auth.uid()) = user_id));
alter policy digital_games_delete_own on public.digital_games using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy digital_games_insert_own on public.digital_games with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy digital_games_select_own on public.digital_games using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy digital_games_update_own on public.digital_games using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id)))) with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy events_delete_policy on public.events using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy events_insert_policy on public.events with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy events_select_policy on public.events using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy events_update_policy on public.events using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id)))) with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy feedback_delete_own on public.feedback using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy feedback_insert_own on public.feedback with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy feedback_select_own on public.feedback using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy feedback_update_own on public.feedback using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id)))) with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy guest_chat_messages_select_owner on public.guest_chat_messages using ((EXISTS ( SELECT 1
   FROM digital_games dg
  WHERE ((dg.id = guest_chat_messages.game_id) AND (dg.user_id = (select auth.uid()))))));
alter policy guest_play_stats_select_owner on public.guest_play_stats using ((EXISTS ( SELECT 1
   FROM digital_games dg
  WHERE ((dg.id = guest_play_stats.game_id) AND (dg.user_id = (select auth.uid()))))));
alter policy lesson_order_mappings_delete_policy on public.lesson_order_mappings using (((select auth.uid()) = user_id));
alter policy lesson_order_mappings_insert_policy on public.lesson_order_mappings with check (((select auth.uid()) = user_id));
alter policy lesson_order_mappings_select_policy on public.lesson_order_mappings using (((select auth.uid()) = user_id));
alter policy lesson_order_mappings_update_policy on public.lesson_order_mappings using (((select auth.uid()) = user_id));
alter policy lessons_delete_own on public.lessons using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy lessons_insert_own on public.lessons with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy lessons_select_own on public.lessons using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy lessons_update_own on public.lessons using ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id)))) with check ((((team_id IS NOT NULL) AND is_team_member(team_id)) OR ((team_id IS NULL) AND ((select auth.uid()) = user_id))));
alter policy profiles_select_own on public.profiles using (((select auth.uid()) = user_id));
alter policy profiles_update_own on public.profiles using (((select auth.uid()) = user_id)) with check (((select auth.uid()) = user_id));
alter policy progress_delete_own on public.progress using (((select auth.uid()) = user_id));
alter policy progress_insert_own on public.progress with check (((select auth.uid()) = user_id));
alter policy progress_select_own on public.progress using (((select auth.uid()) = user_id));
alter policy progress_update_own on public.progress using (((select auth.uid()) = user_id)) with check (((select auth.uid()) = user_id));
alter policy students_delete_own on public.students using (((select auth.uid()) = user_id));
alter policy students_insert_own on public.students with check (((select auth.uid()) = user_id));
alter policy students_select_own on public.students using (((select auth.uid()) = user_id));
alter policy students_update_own on public.students using (((select auth.uid()) = user_id)) with check (((select auth.uid()) = user_id));
alter policy systeme_course_events_select_own on public.systeme_course_events using (((select auth.uid()) = user_id));
alter policy systeme_integrations_delete_own on public.systeme_integrations using (((select auth.uid()) = user_id));
alter policy systeme_integrations_insert_own on public.systeme_integrations with check (((select auth.uid()) = user_id));
alter policy systeme_integrations_select_own on public.systeme_integrations using (((select auth.uid()) = user_id));
alter policy systeme_integrations_update_own on public.systeme_integrations using (((select auth.uid()) = user_id)) with check (((select auth.uid()) = user_id));

-- 2. digital_games: drop the four policies from before team sharing. They duplicate the
--    digital_games_*_own policies above (every query ran both), and being permissive they also
--    let an owner insert or move a game into a team they are not a member of (their check only
--    asked user_id = auth.uid()). The *_own policies cover personal games and team games alike.
drop policy if exists "Users can delete their own digital games" on public.digital_games;
drop policy if exists "Users can insert their own digital games" on public.digital_games;
drop policy if exists "Users can update their own digital games" on public.digital_games;
drop policy if exists "Users can view their own digital games" on public.digital_games;

-- 3. Indexes for foreign keys that had none (lookups and cascades by these columns scan the
--    table). learning_records gets (student_ref_id, game_id): restoring a student's progress and
--    the reports read it that way, and it covers the foreign key too.
create index if not exists learning_records_student_ref_id_game_id_idx on public.learning_records (student_ref_id, game_id);
create index if not exists question_counts_student_ref_id_idx on public.question_counts (student_ref_id);
create index if not exists chat_messages_student_ref_id_idx on public.chat_messages (student_ref_id);
create index if not exists leaderboard_student_ref_id_idx on public.leaderboard (student_ref_id);
create index if not exists guest_chat_messages_game_id_idx on public.guest_chat_messages (game_id);
create index if not exists classroom_students_classroom_id_user_id_idx on public.classroom_students (classroom_id, user_id);
create index if not exists classroom_students_student_id_user_id_idx on public.classroom_students (student_id, user_id);
create index if not exists classrooms_user_id_idx on public.classrooms (user_id);
create index if not exists game_assignments_classroom_id_user_id_idx on public.game_assignments (classroom_id, user_id);
create index if not exists game_assignments_game_id_user_id_idx on public.game_assignments (game_id, user_id);
create index if not exists learning_analysis_reports_student_id_user_id_idx on public.learning_analysis_reports (student_id, user_id);
create index if not exists digital_games_team_id_idx on public.digital_games (team_id);
create index if not exists lessons_team_id_idx on public.lessons (team_id);
create index if not exists lessons_user_id_idx on public.lessons (user_id);
create index if not exists events_team_id_idx on public.events (team_id);
create index if not exists events_user_id_idx on public.events (user_id);
create index if not exists feedback_team_id_idx on public.feedback (team_id);
create index if not exists feedback_user_id_idx on public.feedback (user_id);
create index if not exists assignments_student_id_idx on public.assignments (student_id);
create index if not exists assignments_user_id_idx on public.assignments (user_id);
create index if not exists attendance_student_id_idx on public.attendance (student_id);
create index if not exists attendance_user_id_idx on public.attendance (user_id);
create index if not exists progress_student_id_idx on public.progress (student_id);
create index if not exists progress_user_id_idx on public.progress (user_id);
create index if not exists live_recording_segments_user_id_idx on public.live_recording_segments (user_id);
create index if not exists live_sessions_active_poll_id_idx on public.live_sessions (active_poll_id);
create index if not exists systeme_course_events_student_id_idx on public.systeme_course_events (student_id);
create index if not exists team_members_invited_by_idx on public.team_members (invited_by);
create index if not exists teams_owner_id_idx on public.teams (owner_id);
