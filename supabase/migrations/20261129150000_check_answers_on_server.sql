-- Practice answers stay on the server.
--
-- Until now the game compared a student's answer in the browser, so every exercise's answer
-- and explanation were sent to the browser with the lesson, where anyone could read them (the
-- network tab, or calling get_public_game_manifest directly with the public key). Worse, the
-- lessons_select_anon policy let anyone with the public key read the whole lessons table: every
-- teacher's lessons, answers included.
--
-- Now:
--   * get_public_game_manifest and the new get_public_lesson return exercises with their
--     question only;
--   * check_lesson_answer compares an answer on the server and returns the explanation only when
--     it is right, or when the student asks to see it (the game offers that after a wrong attempt;
--     never for the final challenge);
--   * lessons_select_anon is dropped: lessons reach students only through these functions, and
--     only lessons of an active game.

-- An exercise list with only what a student may see before answering.
create or replace function public._public_exercises(p_exercises jsonb)
returns jsonb
language plpgsql
immutable
set search_path to ''
as $function$
declare
  v jsonb := p_exercises;
begin
  if v is null then return null; end if;
  -- Some lessons store the list as JSON text
  if jsonb_typeof(v) = 'string' then
    begin
      v := (v #>> '{}')::jsonb;
    exception when others then
      return '[]'::jsonb;
    end;
  end if;
  if jsonb_typeof(v) <> 'array' then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(case when jsonb_typeof(e) = 'object' then e - 'answer' - 'explanation' else e end order by i)
    from jsonb_array_elements(v) with ordinality as x(e, i)
  ), '[]'::jsonb);
end;
$function$;

-- The first exercise of a lesson, parsed (the game plays the first one).
create or replace function public._first_exercise(p_exercises jsonb)
returns jsonb
language plpgsql
immutable
set search_path to ''
as $function$
declare
  v jsonb := p_exercises;
begin
  if v is null then return null; end if;
  if jsonb_typeof(v) = 'string' then
    begin
      v := (v #>> '{}')::jsonb;
    exception when others then
      return null;
    end;
  end if;
  if jsonb_typeof(v) <> 'array' then return null; end if;
  return v -> 0;
end;
$function$;

create or replace function public.get_public_game_manifest(p_game_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'id', g.id,
    'title', g.title,
    'description', g.description,
    'thumbnail_url', g.thumbnail_url,
    'settings', coalesce(g.settings, '{}'::jsonb),
    'lessons', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', l.id,
          'title', l.title,
          'description', l.description,
          'duration', l.duration,
          'level', l.level,
          'teaching_content', l.teaching_content,
          'markdown_content', l.markdown_content,
          'practice_exercises', public._public_exercises(to_jsonb(l.practice_exercises)),
          'genially_link', l.genially_link,
          'metadata', case
            when l.metadata ? 'practice_exercises'
              then jsonb_set(l.metadata, '{practice_exercises}', coalesce(public._public_exercises(l.metadata -> 'practice_exercises'), 'null'::jsonb))
            else l.metadata
          end,
          'position', ordered.position
        ) order by ordered.position
      )
      from jsonb_array_elements_text(
        coalesce(to_jsonb(g.lesson_ids), '[]'::jsonb)
      ) with ordinality as ordered(lesson_id, position)
      join public.lessons l
        on l.id::text = ordered.lesson_id
       and l.user_id = g.user_id
    ), '[]'::jsonb)
  )
  from public.digital_games g
  where g.id = p_game_id
    and coalesce(g.is_active, false) = true;
$function$;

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
    'markdown_content', l.markdown_content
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

-- Trims as JavaScript's String.prototype.trim does (the game compared with it before): every
-- whitespace character, including newlines, tabs and Unicode spaces, not only ' '.
create or replace function public._js_trim(p_value text)
returns text
language sql
immutable
set search_path to ''
as $function$
  select regexp_replace(
    coalesce(p_value, ''),
    '^[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+|[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '', 'g');
$function$;

-- Whether a lesson is the final challenge of an active game, resolved as the game resolves roles:
-- the game's lessonOverrides, then the lesson's metadata.game_role, and when no lesson is final,
-- the last lesson. Null when the lesson isn't one the game plays.
create or replace function public._is_final_lesson(p_game_id uuid, p_lesson_id text)
returns boolean
language plpgsql
stable
set search_path to ''
as $function$
declare
  v_game public.digital_games%rowtype;
  v_ids text[];
  v_roles text[];
  v_index integer;
begin
  select * into v_game from public.digital_games
  where id = p_game_id and coalesce(is_active, false) = true;
  if v_game.id is null then return null; end if;

  select array_agg(l.id::text order by o.position),
         array_agg(coalesce(v_game.settings #>> array['lessonOverrides', l.id::text, 'role'], l.metadata ->> 'game_role', 'standard') order by o.position)
    into v_ids, v_roles
  from jsonb_array_elements_text(coalesce(to_jsonb(v_game.lesson_ids), '[]'::jsonb)) with ordinality as o(lesson_id, position)
  join public.lessons l on l.id::text = o.lesson_id and l.user_id = v_game.user_id;

  v_index := array_position(v_ids, p_lesson_id);
  if v_index is null then return null; end if;
  return v_roles[v_index] = 'final'
    or (not ('final' = any(v_roles)) and v_index = array_length(v_ids, 1));
end;
$function$;

-- Checks a student's answer to a lesson's exercise. p_game_id null is the original Excel route,
-- where the lesson must still be part of an active game. Returns
-- { correct, explanation }: the explanation when the answer is right, or when p_reveal asks for
-- it on a lesson that is not the final challenge; otherwise null.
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

revoke all on function public._public_exercises(jsonb) from public, anon, authenticated;
revoke all on function public._first_exercise(jsonb) from public, anon, authenticated;
revoke all on function public._js_trim(text) from public, anon, authenticated;
revoke all on function public._is_final_lesson(uuid, text) from public, anon, authenticated;
revoke all on function public.get_public_lesson(text) from public;
grant execute on function public.get_public_lesson(text) to anon, authenticated;
revoke all on function public.check_lesson_answer(uuid, text, text, boolean) from public;
grant execute on function public.check_lesson_answer(uuid, text, text, boolean) to anon, authenticated;

drop policy if exists lessons_select_anon on public.lessons;
