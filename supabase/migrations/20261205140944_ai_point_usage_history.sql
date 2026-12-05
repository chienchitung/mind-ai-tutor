begin;

create table public.ai_point_usage_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  points integer not null check (points >= 0),
  balance_after integer check (balance_after >= 0),
  created_at timestamptz not null default now()
);

create index ai_point_usage_history_user_id_id_idx
  on public.ai_point_usage_history (user_id, id desc);

alter table public.ai_point_usage_history enable row level security;
revoke all on table public.ai_point_usage_history from public, anon, authenticated;
grant select on table public.ai_point_usage_history to authenticated;

create policy "Read own AI point usage"
  on public.ai_point_usage_history for select to authenticated
  using (user_id = (select auth.uid()));

-- Record the charge in the same transaction as the existing deduction and
-- quota claim. A null result means the charge was rejected.
create function public.charge_ai_points_with_history(p_user uuid, p_cost integer, p_feature text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_balance integer := public.deduct_ai_points(p_user, p_cost);
begin
  if v_balance is null then return false; end if;

  if v_balance = 2147483647 then
    -- The existing points function uses this sentinel for unlimited accounts.
    insert into public.ai_point_usage_history(user_id, feature, points)
    values (p_user, p_feature, 0);
  else
    insert into public.ai_point_usage_history(user_id, feature, points, balance_after)
    values (p_user, p_feature, p_cost, v_balance);
  end if;
  return true;
end;
$$;
revoke all on function public.charge_ai_points_with_history(uuid, integer, text) from public, anon, authenticated;

create or replace function public.claim_teacher_ai_generation(p_kind text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.teacher_ai_usage%rowtype;
  v_day date := (now() at time zone 'utc')::date;
  v_cost integer;
begin
  if v_user is null then return 'UNAUTHORIZED'; end if;
  v_cost := case p_kind
    when 'quiz' then 20
    when 'practice' then 6
    when 'learning_analysis' then 12
    when 'transcription' then 5
    when 'lesson_notes' then 20
    when 'lesson_draft' then 20
    when 'lesson_draft_pdf' then 20
    else null
  end;
  if v_cost is null then return 'INVALID_KIND'; end if;

  insert into public.teacher_ai_usage(user_id, usage_day, last_attempt_at)
  values (v_user, v_day, '-infinity')
  on conflict (user_id, usage_day) do nothing;

  select * into v_row from public.teacher_ai_usage
  where user_id = v_user and usage_day = v_day
  for update;

  if v_row.last_attempt_at > now() - interval '3 seconds' then return 'COOLDOWN'; end if;
  if v_row.request_count >= 100 then return 'DAILY_LIMIT'; end if;

  if not public.charge_ai_points_with_history(v_user, v_cost, p_kind) then
    return 'INSUFFICIENT_POINTS';
  end if;

  update public.teacher_ai_usage
    set request_count = request_count + 1, last_attempt_at = now()
    where user_id = v_user and usage_day = v_day;
  return 'OK';
end;
$$;
revoke all on function public.claim_teacher_ai_generation(text) from public, anon;
grant execute on function public.claim_teacher_ai_generation(text) to authenticated;

create or replace function public.claim_game_cover_generation(p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := now();
  v_day date := (now() at time zone 'Asia/Taipei')::date;
  v_row public.game_cover_ai_usage%rowtype;
begin
  if v_user is null or p_request_id is null then raise exception 'UNAUTHORIZED'; end if;
  insert into public.game_cover_ai_usage(user_id, usage_day) values (v_user, v_day)
  on conflict (user_id) do nothing;
  select * into v_row from public.game_cover_ai_usage where user_id = v_user for update;
  if p_request_id = any(v_row.request_ids) then return 'DUPLICATE'; end if;
  if v_row.last_attempt > v_now - interval '60 seconds' then return 'COOLDOWN'; end if;
  if v_row.usage_day = v_day and v_row.attempts >= 5 then return 'DAILY_LIMIT'; end if;

  if not public.charge_ai_points_with_history(v_user, 100, 'game_cover') then
    return 'INSUFFICIENT_POINTS';
  end if;

  update public.game_cover_ai_usage set
    usage_day = v_day,
    attempts = case when usage_day = v_day then attempts + 1 else 1 end,
    request_ids = case when usage_day = v_day then array_append(request_ids, p_request_id) else array[p_request_id] end,
    last_attempt = v_now
  where user_id = v_user;
  return 'OK';
end;
$$;
revoke all on function public.claim_game_cover_generation(uuid) from public, anon;
grant execute on function public.claim_game_cover_generation(uuid) to authenticated;

commit;
