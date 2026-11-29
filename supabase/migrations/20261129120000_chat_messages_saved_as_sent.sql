-- AI tutor messages are saved as they are sent, not only when the lesson is completed.
--
-- Until now the game held a linked student's chat in memory and wrote it with the
-- learning record when the lesson was completed: a student who closed the tab, or
-- never finished the lesson, left no trace of the questions they asked - and those
-- are the students a teacher most wants to see.
--
-- Now a message is saved straight away with no learning record (learning_record_id
-- null). When the student completes the lesson, attach_lesson_chat_messages links
-- that student's unlinked messages for the lesson to the new learning record and adds
-- their questions to question_counts, as the end-of-lesson save did before.
--
-- Who may write is unchanged: chat_messages_insert_linked_student still requires a
-- roster student (student_ref_id, with student_id equal to it), and the validation
-- trigger below still ties a message that names a learning record to that student's
-- record for the same lesson. An unlinked message must name its game, so it can be
-- attached later and shown under the right game.

alter table public.chat_messages alter column learning_record_id drop not null;

create or replace function public._validate_game_child_record()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.student_ref_id is null or new.student_id <> new.student_ref_id::text then
    raise exception 'INVALID_LEARNING_RECORD';
  end if;
  if new.learning_record_id is null then
    -- Saved as sent, before the lesson is completed
    if new.game_id is null then raise exception 'INVALID_LEARNING_RECORD'; end if;
    return new;
  end if;
  if not exists (
    select 1 from public.learning_records lr where lr.id = new.learning_record_id
    and lr.student_ref_id = new.student_ref_id and lr.student_id = new.student_id and lr.lesson_id = new.lesson_id
  ) then
    raise exception 'INVALID_LEARNING_RECORD';
  end if;
  return new;
end;
$function$;

-- Finding a student's unlinked messages for one lesson
create index if not exists chat_messages_unlinked_idx
  on public.chat_messages (student_ref_id, lesson_id)
  where learning_record_id is null;

-- Called by the game when a lesson is completed, with the new learning record. Links the
-- student's messages for that lesson (same game and assignment) that have no record yet,
-- adds the questions among them to the record's question count, and returns how many
-- questions were attached. The caller must name the record's student, as for
-- increment_game_question_count.
create or replace function public.attach_lesson_chat_messages(p_learning_record_id uuid, p_student_ref_id uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_record public.learning_records%rowtype;
  v_questions integer;
begin
  select * into v_record from public.learning_records
  where id = p_learning_record_id and student_ref_id = p_student_ref_id;
  if v_record.id is null then raise exception 'FORBIDDEN'; end if;

  with attached as (
    update public.chat_messages m
      set learning_record_id = v_record.id
      where m.learning_record_id is null
        and m.student_ref_id = v_record.student_ref_id
        and m.student_id = v_record.student_id
        and m.lesson_id = v_record.lesson_id
        and m.game_id is not distinct from v_record.game_id
        and m.game_assignment_id is not distinct from v_record.game_assignment_id
      returning m.is_user
  )
  select count(*) filter (where is_user) into v_questions from attached;

  if v_questions > 0 then
    insert into public.question_counts (
      id, learning_record_id, student_id, student_ref_id, lesson_id,
      question_count, game_id, game_assignment_id, updated_at
    ) values (
      gen_random_uuid(), v_record.id, v_record.student_id, v_record.student_ref_id,
      v_record.lesson_id, v_questions, v_record.game_id, v_record.game_assignment_id, now()
    )
    on conflict (learning_record_id) do update
      set question_count = public.question_counts.question_count + excluded.question_count,
          updated_at = now();
  end if;
  return v_questions;
end;
$function$;

revoke all on function public.attach_lesson_chat_messages(uuid, uuid) from public;
grant execute on function public.attach_lesson_chat_messages(uuid, uuid) to anon, authenticated;
