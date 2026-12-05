begin;

create function public.live_survey_questions_valid(questions jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  question jsonb;
  option_value jsonb;
begin
  if jsonb_typeof(questions) is distinct from 'array' then return false; end if;
  if jsonb_array_length(questions) not between 1 and 12 then return false; end if;
  for question in select value from jsonb_array_elements(questions) loop
    if jsonb_typeof(question) <> 'object' then return false; end if;
    if question - array['prompt', 'kind', 'options', 'required'] <> '{}'::jsonb
       or jsonb_typeof(question->'prompt') is distinct from 'string'
       or char_length(btrim(question->>'prompt')) not between 1 and 200
       or jsonb_typeof(question->'required') is distinct from 'boolean'
       or coalesce(question->>'kind', '') not in ('single', 'multiple', 'scale', 'text')
       or jsonb_typeof(question->'options') is distinct from 'array' then return false; end if;
    if question->>'kind' in ('single', 'multiple') then
      if jsonb_array_length(question->'options') not between 2 and 8 then return false; end if;
      for option_value in select value from jsonb_array_elements(question->'options') loop
        if jsonb_typeof(option_value) <> 'string'
           or char_length(btrim(option_value #>> '{}')) not between 1 and 100 then return false; end if;
      end loop;
      if (select count(distinct btrim(value)) from jsonb_array_elements_text(question->'options')) <> jsonb_array_length(question->'options') then
        return false;
      end if;
    elsif question->'options' <> '[]'::jsonb then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.live_survey_questions_valid(jsonb) from public, anon;
grant execute on function public.live_survey_questions_valid(jsonb) to authenticated;

create table public.live_class_surveys (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null check (kind in ('before', 'after', 'custom')),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  questions jsonb not null check (public.live_survey_questions_valid(questions)),
  created_at timestamptz not null default now()
);

create table public.live_class_survey_responses (
  id bigint generated always as identity primary key,
  survey_id uuid not null references public.live_class_surveys(id) on delete cascade,
  participant_id uuid not null,
  answers jsonb not null,
  created_at timestamptz not null default now(),
  unique (survey_id, participant_id)
);

create index live_class_surveys_session_idx on public.live_class_surveys (session_id, created_at desc);
create index live_class_survey_responses_survey_idx on public.live_class_survey_responses (survey_id, id);

alter table public.live_class_surveys enable row level security;
alter table public.live_class_survey_responses enable row level security;
revoke all on public.live_class_surveys, public.live_class_survey_responses from public, anon, authenticated;
grant select on public.live_class_surveys to authenticated;
grant insert (session_id, title, kind, questions), update (title, questions, status) on public.live_class_surveys to authenticated;
grant select (id, survey_id, answers, created_at) on public.live_class_survey_responses to authenticated;

create policy "Read own class surveys" on public.live_class_surveys for select to authenticated
using (exists (select 1 from public.live_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "Insert own class surveys" on public.live_class_surveys for insert to authenticated
with check (exists (select 1 from public.live_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "Update own class surveys" on public.live_class_surveys for update to authenticated
using (exists (select 1 from public.live_sessions s where s.id = session_id and s.user_id = (select auth.uid())))
with check (exists (select 1 from public.live_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "Read own class survey responses" on public.live_class_survey_responses for select to authenticated
using (exists (
  select 1 from public.live_class_surveys q join public.live_sessions s on s.id = q.session_id
  where q.id = survey_id and s.user_id = (select auth.uid())
));

-- Keep the question order and choices stable after a link has been shared.
create function public.lock_published_live_survey_questions()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (new.questions is distinct from old.questions or new.status = 'draft') then
    raise exception 'SURVEY_ALREADY_PUBLISHED' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.lock_published_live_survey_questions() from public, anon, authenticated;
create trigger lock_published_live_survey_questions before update on public.live_class_surveys
for each row execute function public.lock_published_live_survey_questions();

create function public.get_open_live_class_surveys(p_code text)
returns table(id uuid, title text)
language sql stable security definer set search_path = '' as $$
  select q.id, q.title from public.live_class_surveys q join public.live_sessions s on s.id = q.session_id
  where s.join_code = p_code and q.status = 'open' order by q.created_at desc
$$;

create function public.get_public_live_class_survey(p_code text, p_survey_id uuid)
returns table(id uuid, title text, questions jsonb)
language sql stable security definer set search_path = '' as $$
  select q.id, q.title, q.questions from public.live_class_surveys q join public.live_sessions s on s.id = q.session_id
  where q.id = p_survey_id and s.join_code = p_code and q.status = 'open'
$$;

create function public.submit_live_class_survey(p_code text, p_survey_id uuid, p_participant_id uuid, p_answers jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  survey public.live_class_surveys%rowtype;
  question jsonb;
  answer jsonb;
  item jsonb;
  allowed integer;
  idx integer := 0;
  has_answer boolean := false;
begin
  select q.* into survey from public.live_class_surveys q join public.live_sessions s on s.id = q.session_id
  where q.id = p_survey_id and s.join_code = p_code for share of q;
  if not found or survey.status = 'draft' then return 'NOT_FOUND'; end if;
  if exists (select 1 from public.live_class_survey_responses where survey_id = p_survey_id and participant_id = p_participant_id) then
    return 'OK';
  end if;
  if survey.status <> 'open' then return 'CLOSED'; end if;

  if p_participant_id is null or jsonb_typeof(p_answers) is distinct from 'array' or octet_length(p_answers::text) > 80000 then
    return 'INVALID_ANSWERS';
  end if;
  if jsonb_array_length(p_answers) <> jsonb_array_length(survey.questions) then return 'INVALID_ANSWERS'; end if;

  for question in select value from jsonb_array_elements(survey.questions) loop
    answer := p_answers->idx;
    idx := idx + 1;
    if answer = 'null'::jsonb then
      if (question->>'required')::boolean then return 'INVALID_ANSWERS'; end if;
      continue;
    end if;
    has_answer := true;
    if question->>'kind' = 'text' then
      if jsonb_typeof(answer) <> 'string' or char_length(btrim(answer #>> '{}')) not between 1 and 1000 then
        return 'INVALID_ANSWERS';
      end if;
      continue;
    end if;

    allowed := case when question->>'kind' = 'scale' then 5 else jsonb_array_length(question->'options') end;
    if question->>'kind' = 'multiple' then
      if jsonb_typeof(answer) <> 'array' then return 'INVALID_ANSWERS'; end if;
      if jsonb_array_length(answer) not between 1 and allowed then return 'INVALID_ANSWERS'; end if;
      if (select count(distinct value) from jsonb_array_elements(answer)) <> jsonb_array_length(answer) then return 'INVALID_ANSWERS'; end if;
    else
      answer := jsonb_build_array(answer);
    end if;
    for item in select value from jsonb_array_elements(answer) loop
      if jsonb_typeof(item) <> 'number' or item::text !~ '^[0-7]$' then return 'INVALID_ANSWERS'; end if;
      if item::text::integer >= allowed then return 'INVALID_ANSWERS'; end if;
    end loop;
  end loop;

  if not has_answer then return 'INVALID_ANSWERS'; end if;

  insert into public.live_class_survey_responses(survey_id, participant_id, answers)
  values (p_survey_id, p_participant_id, p_answers) on conflict (survey_id, participant_id) do nothing;
  return 'OK';
end;
$$;

revoke all on function public.get_open_live_class_surveys(text),
  public.get_public_live_class_survey(text, uuid), public.submit_live_class_survey(text, uuid, uuid, jsonb) from public;
grant execute on function public.get_open_live_class_surveys(text),
  public.get_public_live_class_survey(text, uuid), public.submit_live_class_survey(text, uuid, uuid, jsonb) to anon, authenticated;

commit;
