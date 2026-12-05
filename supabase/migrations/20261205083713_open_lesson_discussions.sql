-- Discussion responses belong to the same roster, game and class assignment
-- as the existing completion record. Guest completion remains aggregate-only.
alter table public.learning_records
  add column if not exists discussion_response text
  constraint learning_records_discussion_response_length
  check (char_length(discussion_response) <= 2000 and discussion_response ~ '[^[:space:]]');

create unique index if not exists learning_records_discussion_once
on public.learning_records (student_ref_id, lesson_id, game_id, game_assignment_id) nulls not distinct
where discussion_response is not null and student_ref_id is not null;

-- In addition to the existing admin access, a teacher can review submissions
-- for their roster and the class assignment or game they can already access.
drop policy if exists learning_records_select_discussion_teacher on public.learning_records;
create policy learning_records_select_discussion_teacher
on public.learning_records for select to authenticated
using (
  discussion_response is not null
  and exists (
    select 1 from public.students s
    where s.id = learning_records.student_ref_id and s.user_id = (select auth.uid())
  )
  and case
    when game_assignment_id is not null then exists (
      select 1 from public.game_assignments ga
      where ga.id = learning_records.game_assignment_id
        and ga.game_id = learning_records.game_id and ga.user_id = (select auth.uid())
    )
    when game_id is not null then exists (
      select 1 from public.digital_games g where g.id = learning_records.game_id
        and (g.user_id = (select auth.uid()) or (g.team_id is not null and public.is_team_member(g.team_id)))
    )
    else exists (
      select 1 from public.lessons l where l.id::text = learning_records.lesson_id
        and (l.user_id = (select auth.uid()) or (l.team_id is not null and public.is_team_member(l.team_id)))
    )
  end
);

-- Keep existing report columns and their ordering. The invoker's RLS continues
-- to apply to both existing activity and the new student response.
create or replace view public.learning_records_view
with (security_invoker = true)
as
select lr.id, lr.student_id, lr.student_name, lr.lesson_id,
       lr.started_at at time zone 'Asia/Taipei' as started_at_taipei,
       lr.completed_at at time zone 'Asia/Taipei' as completed_at_taipei,
       lr.time_spent_seconds, lr.answer_attempts, lr.game_id, lr.student_ref_id,
       lr.discussion_response
from public.learning_records lr;

-- For the original Excel route (/games/lessons/<id>, no game in the URL): one lesson's student-
-- facing content, if the lesson is part of an active game.
create or replace function public.get_public_lesson(p_lesson_id text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'id', l.id,
    'practice_exercises', public._public_exercises(to_jsonb(l.practice_exercises)),
    'genially_link', l.genially_link,
    'markdown_content', l.markdown_content,
    'teaching_content', l.teaching_content,
    'learning_flow', l.metadata ->> 'learning_flow',
    'challenge_type', l.metadata ->> 'challenge_type'
  )
  from public.lessons l
  where l.id::text = p_lesson_id
    and exists (
      select 1 from public.digital_games g
      where coalesce(g.is_active, false) = true
        and g.user_id = l.user_id
        and to_jsonb(g.lesson_ids) ? p_lesson_id
    );
$function$;

create or replace function public.check_lesson_answer(
  p_game_id uuid,
  p_lesson_id text,
  p_answer text,
  p_reveal boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_lesson public.lessons%rowtype;
  v_exercise jsonb;
  v_expected text;
  v_correct boolean;
  v_final boolean;
begin
  if p_lesson_id is null or char_length(p_lesson_id) > 64 then raise exception 'INVALID_LESSON'; end if;
  if p_answer is not null and char_length(p_answer) > 2000 then raise exception 'ANSWER_TOO_LONG'; end if;

  if p_game_id is null then
    -- The original Excel route: the lesson must be in an active game, and it is the final
    -- challenge if it is one in any of them
    select bool_or(public._is_final_lesson(g.id, p_lesson_id))
      into v_final
    from public.digital_games g
    join public.lessons l on l.id::text = p_lesson_id and l.user_id = g.user_id
    where coalesce(g.is_active, false) = true
      and to_jsonb(g.lesson_ids) ? p_lesson_id;
  else
    v_final := public._is_final_lesson(p_game_id, p_lesson_id);
  end if;
  if v_final is null then raise exception 'LESSON_NOT_FOUND'; end if;

  select * into v_lesson from public.lessons where id::text = p_lesson_id;
  v_exercise := public._first_exercise(to_jsonb(v_lesson.practice_exercises));
  if v_exercise is null or jsonb_typeof(v_exercise) <> 'object' then
    return jsonb_build_object('correct', false, 'explanation', null);
  end if;

  -- Discussion uses the same published exercise and limits as a standard
  -- challenge. An accepted reflection is distinct from a correct answer.
  if v_lesson.metadata ->> 'challenge_type' = 'discussion' then
    if p_reveal or coalesce(public._js_trim(p_answer), '') = ''
      or coalesce(public._js_trim(v_exercise ->> 'question'), '') = '' then
      return jsonb_build_object('correct', false, 'discussion_submitted', false, 'explanation', null);
    end if;

    return jsonb_build_object(
      'correct', false,
      'discussion_submitted', true,
      'explanation', nullif(public._js_trim(v_exercise ->> 'explanation'), '')
    );
  end if;

  -- Compared as the game compared in the browser: trimmed, case-insensitive
  v_expected := lower(public._js_trim(v_exercise ->> 'answer'));
  v_correct := p_answer is not null and v_expected <> '' and lower(public._js_trim(p_answer)) = v_expected;

  return jsonb_build_object(
    'correct', v_correct,
    'explanation', case
      when v_correct or (p_reveal and not v_final) then v_exercise ->> 'explanation'
      else null
    end
  );
end;
$function$;
