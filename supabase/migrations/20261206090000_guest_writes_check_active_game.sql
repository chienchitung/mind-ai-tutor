-- Guest play stats and guest AI-tutor transcripts were never saved.
--
-- Both insert policies (supabase/scripts/add_guest_play_stats.sql and
-- add_guest_chat_messages.sql) check "the game is active" with a subquery on
-- public.digital_games. That subquery runs with the guest's own rights, and
-- digital_games no longer has a policy that lets anon read it (games reach
-- students only through get_public_game_manifest), so the subquery always
-- finds nothing and every guest insert fails with "new row violates
-- row-level security policy". The client logs the error and carries on, so
-- nothing looked broken; both tables were empty in production.
--
-- Same rule, checked through a SECURITY DEFINER function that answers only
-- "is this game id active" - which get_public_game_manifest already reveals
-- to anyone - so anon still cannot read digital_games itself.
--
-- Safe to apply before or after deploying: no application code changes.

begin;

create or replace function public.is_active_game(p_game_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.digital_games
    where id = p_game_id and is_active = true
  );
$$;
revoke all on function public.is_active_game(uuid) from public;
grant execute on function public.is_active_game(uuid) to anon, authenticated;

drop policy if exists guest_play_stats_insert_active_game on public.guest_play_stats;
create policy guest_play_stats_insert_active_game
on public.guest_play_stats for insert to anon, authenticated
with check (public.is_active_game(game_id));

drop policy if exists guest_chat_messages_insert_active_game on public.guest_chat_messages;
create policy guest_chat_messages_insert_active_game
on public.guest_chat_messages for insert to anon, authenticated
with check (public.is_active_game(game_id));

commit;
