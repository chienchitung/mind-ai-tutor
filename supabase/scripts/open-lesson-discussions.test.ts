import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const teacher = '10000000-0000-4000-8000-000000000001';
const otherTeacher = '10000000-0000-4000-8000-000000000002';
const student = '20000000-0000-4000-8000-000000000001';
const game = '30000000-0000-4000-8000-000000000001';
const assignment = '40000000-0000-4000-8000-000000000001';
const migration = (name: string) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8');
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function public.is_team_member(uuid) returns boolean language sql stable as $$ select false $$;
    grant usage on schema auth to authenticated;
    create table public.students (id uuid primary key, user_id uuid);
    create table public.game_assignments (id uuid primary key, user_id uuid, game_id uuid);
    create table public.lessons (
      id text primary key, title text, description text, duration integer, level text,
      teaching_content text, markdown_content text, practice_exercises jsonb, genially_link text,
      metadata jsonb, user_id uuid, team_id uuid
    );
    create table public.digital_games (
      id uuid primary key, title text, description text, thumbnail_url text,
      settings jsonb, lesson_ids jsonb, user_id uuid, team_id uuid, is_active boolean
    );
    create table public.learning_records (
      id uuid primary key default gen_random_uuid(), student_id text, student_name text, lesson_id text,
      started_at timestamptz default now(), completed_at timestamptz default now(),
      time_spent_seconds integer, answer_attempts integer, game_id uuid, student_ref_id uuid,
      game_assignment_id uuid
    );
    alter table public.learning_records enable row level security;
    create policy learning_records_insert_linked_student on public.learning_records for insert to anon
      with check (student_ref_id is not null and student_id = student_ref_id::text);
    grant insert on public.learning_records to anon;
    grant select on public.learning_records, public.students, public.game_assignments,
      public.digital_games, public.lessons to authenticated;
    create view public.learning_records_view with (security_invoker = true) as
      select id, student_id, student_name, lesson_id,
        started_at at time zone 'Asia/Taipei' as started_at_taipei,
        completed_at at time zone 'Asia/Taipei' as completed_at_taipei,
        time_spent_seconds, answer_attempts, game_id, student_ref_id
      from public.learning_records;
    grant select on public.learning_records_view to authenticated, anon;
    insert into public.students values ('${student}', '${teacher}');
    insert into public.game_assignments values ('${assignment}', '${teacher}', '${game}');
    insert into public.lessons (id, title, user_id, practice_exercises, metadata) values
      ('standard', '公式', '${teacher}', '[{"question":"輸入公式","answer":"SUM","explanation":"標準解析"}]', '{}'),
      ('case', '開放時間', '${teacher}', '[{"question":"哪個方案較可行？","answer":"原題答案","explanation":"參考觀點"}]',
        '{"challenge_type":"discussion","learning_flow":"content_first"}');
    insert into public.digital_games (id, title, user_id, lesson_ids, is_active)
      values ('${game}', '案例', '${teacher}', '["standard", "case"]', true);
  `);
  await db.exec(migration('20261129150000_check_answers_on_server'));
  await db.exec(migration('20261205030000_lesson_material_preferences'));
  await db.exec(migration('20261205083713_open_lesson_discussions'));
}, 20_000);

afterAll(async () => { await db?.close(); });

describe('open lesson discussions', () => {
  it('hides the reference in public lessons and returns it only for an accepted response', async () => {
    await db.exec('set role anon');
    try {
      const { rows } = await db.query<{ payload: unknown }>('select public.get_public_lesson($1) as payload', ['case']);
      expect(rows[0].payload).toMatchObject({
        challenge_type: 'discussion',
        learning_flow: 'content_first',
        practice_exercises: [{ question: '哪個方案較可行？' }],
      });
      expect(JSON.stringify(rows[0].payload)).not.toMatch(/參考觀點|原題答案/);
      const check = async (lesson: string, response: string, reveal = false) => (
        await db.query<{ result: unknown }>('select public.check_lesson_answer($1, $2, $3, $4) as result', [game, lesson, response, reveal])
      ).rows[0].result;
      expect(await check('case', '  \n ')).toEqual({ correct: false, discussion_submitted: false, explanation: null });
      expect(await check('case', '午休人力較充足', true)).toEqual({ correct: false, discussion_submitted: false, explanation: null });
      expect(await check('case', '午休人力較充足')).toEqual({ correct: false, discussion_submitted: true, explanation: '參考觀點' });
      expect(await check('standard', ' sum ')).toEqual({ correct: true, explanation: '標準解析' });
    } finally {
      await db.exec('reset role');
    }
  });

  it('keeps the first response per assignment and exposes it only to the roster teacher', async () => {
    const write = (text: string, scope: string | null = assignment) => db.query(
      `insert into public.learning_records (student_id, student_ref_id, lesson_id, game_id, game_assignment_id, discussion_response)
       values ($1::text, $1::uuid, 'case', $2, $3, $4)`,
      [student, game, scope, text],
    );
    await db.exec('set role anon');
    try {
      await expect(write('   ')).rejects.toMatchObject({ code: '23514' });
      await write('學校午休有較多人手。');
      await expect(write('重複的回覆')).rejects.toMatchObject({ code: '23505' });
      await write('這是未指派的遊玩紀錄。', null);
      await expect(write('重複的未指派回覆', null)).rejects.toMatchObject({ code: '23505' });
      await expect(db.query('select discussion_response from public.learning_records_view')).rejects.toMatchObject({ code: '42501' });
    } finally {
      await db.exec('reset role');
    }

    await db.exec('set role authenticated');
    try {
      const read = async (user: string) => {
        await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
        return (await db.query('select discussion_response from public.learning_records_view order by discussion_response')).rows;
      };
      expect(await read(teacher)).toEqual(expect.arrayContaining([
        { discussion_response: '學校午休有較多人手。' },
        { discussion_response: '這是未指派的遊玩紀錄。' },
      ]));
      expect(await read(otherTeacher)).toEqual([]);
    } finally {
      await db.exec('reset role');
    }
  });
});
