-- The Genially column is the active student link. The metadata copy is the
-- teacher's draft, which is retained when interactive material is hidden.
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
            when jsonb_typeof(l.metadata) <> 'object' then l.metadata
            when l.metadata ? 'practice_exercises'
              then jsonb_set(l.metadata - 'genially_link', '{practice_exercises}', coalesce(public._public_exercises(l.metadata -> 'practice_exercises'), 'null'::jsonb))
            else l.metadata - 'genially_link'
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
    'markdown_content', l.markdown_content,
    'teaching_content', l.teaching_content,
    'learning_flow', l.metadata ->> 'learning_flow'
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
