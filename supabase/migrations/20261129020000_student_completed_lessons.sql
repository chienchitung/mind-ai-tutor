-- Lets the game rebuild a signed-in student's route from the lessons they have completed, so
-- progress follows the student to another computer instead of living in one browser.
--
-- Same access model as get_latest_assignment_learning_record_id: the caller must hold the
-- student's roster id (only handed out by a verified login code), and only lesson ids for that
-- student, game and assignment come back - no times, attempts, names or other students' rows.
create or replace function public.get_student_completed_lessons(
  p_student_ref_id uuid,
  p_game_id uuid,
  p_game_assignment_id uuid default null
)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct lr.lesson_id
  from public.learning_records lr
  where lr.student_ref_id = p_student_ref_id
    and lr.student_id = p_student_ref_id::text
    and lr.game_id = p_game_id
    and (
      (p_game_assignment_id is null and lr.game_assignment_id is null)
      or lr.game_assignment_id = p_game_assignment_id
    );
$$;
revoke all on function public.get_student_completed_lessons(uuid, uuid, uuid) from public;
grant execute on function public.get_student_completed_lessons(uuid, uuid, uuid) to anon, authenticated;
