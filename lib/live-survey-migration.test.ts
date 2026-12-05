import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const teacher = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const colleague = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const session = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const code = '123456';
const participant = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const questions = [
  { prompt: '選一項', kind: 'single', options: ['一', '二'], required: true },
  { prompt: '選幾項', kind: 'multiple', options: ['甲', '乙'], required: false },
  { prompt: '信心分數', kind: 'scale', options: [], required: false },
  { prompt: '需要補充什麼？', kind: 'text', options: [], required: false },
];
let db: PGlite;
let surveyId: string;

async function role(roleName: 'anon' | 'authenticated', user = '') {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  await db.exec(roleName === 'anon' ? 'set role anon' : 'set role authenticated');
}

async function submit(answers: unknown, by = participant) {
  const { rows } = await db.query<{ result: string }>(
    'select public.submit_live_class_survey($1, $2, $3, $4::jsonb) as result',
    [code, surveyId, by, JSON.stringify(answers)],
  );
  return rows[0].result;
}

async function openSurvey() {
  await db.query("update public.live_class_surveys set status = 'open' where id = $1", [surveyId]);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table public.live_sessions (id uuid primary key, user_id uuid not null, join_code text not null, status text default 'open');
    alter table public.live_sessions enable row level security;
    grant select on public.live_sessions to authenticated;
    create policy own_session on public.live_sessions for select to authenticated using (user_id = auth.uid());
  `);
  await db.query('insert into public.live_sessions(id, user_id, join_code) values($1, $2, $3)', [session, teacher, code]);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261205143924_live_classroom_surveys.sql', import.meta.url), 'utf8'));
}, 20000);

beforeEach(async () => {
  await db.exec('reset role; truncate public.live_class_surveys cascade;');
  await role('authenticated', teacher);
  const { rows } = await db.query<{ id: string }>(
    "insert into public.live_class_surveys(session_id,title,kind,questions) values($1,'課後回饋','after',$2::jsonb) returning id",
    [session, JSON.stringify(questions)],
  );
  surveyId = rows[0].id;
});

afterAll(async () => { await db?.close(); });

describe('classroom survey access and receipt lifecycle', () => {
  it('keeps drafts private and lets a closed class keep a survey open', async () => {
    await role('anon');
    expect((await db.query('select * from public.get_open_live_class_surveys($1)', [code])).rows).toHaveLength(0);
    expect(await submit([0, null, null, null])).toBe('NOT_FOUND');
    await db.exec("reset role; update public.live_sessions set status = 'closed';");
    await role('authenticated', teacher);
    await openSurvey();
    await role('anon');
    expect((await db.query('select id from public.get_public_live_class_survey($1,$2)', [code, surveyId])).rows).toEqual([{ id: surveyId }]);
    expect((await db.query("select * from public.get_public_live_class_survey('444444',$1)", [surveyId])).rows).toHaveLength(0);
    expect(await submit([0, [0, 1], 4, '想再看公式範例'])).toBe('OK');
  });

  it('validates required answers and choices, and saves a retry only once', async () => {
    await openSurvey();
    await role('anon');
    expect(await submit([null, null, null, null])).toBe('INVALID_ANSWERS');
    expect(await submit([2, null, null, null])).toBe('INVALID_ANSWERS');
    expect(await submit([0, [0, 0], null, null])).toBe('INVALID_ANSWERS');
    expect(await submit([0, [1], 5, null])).toBe('INVALID_ANSWERS');
    const first = [1, [0], 3, '可以應用'];
    expect(await submit(first)).toBe('OK');
    expect(await submit([0, null, null, null])).toBe('OK');
    await role('authenticated', teacher);
    expect((await db.query('select answers from public.live_class_survey_responses')).rows).toEqual([{ answers: first }]);
    await db.query("update public.live_class_surveys set status = 'closed' where id = $1", [surveyId]);
    await role('anon');
    expect(await submit(first, colleague)).toBe('CLOSED');
    expect(await submit(first)).toBe('OK');
  });

  it('only lets the owner read responses and freezes published questions', async () => {
    await openSurvey();
    await expect(db.query('update public.live_class_surveys set questions=$1::jsonb where id=$2',
      [JSON.stringify([questions[0]]), surveyId])).rejects.toThrow('SURVEY_ALREADY_PUBLISHED');
    await role('anon');
    expect(await submit([0, null, null, null])).toBe('OK');
    await expect(db.query('select answers from public.live_class_survey_responses')).rejects.toThrow(/permission denied/);
    await role('authenticated', colleague);
    expect((await db.query('select answers from public.live_class_survey_responses')).rows).toHaveLength(0);
    expect((await db.query('select title from public.live_class_surveys')).rows).toHaveLength(0);
    await role('authenticated', teacher);
    expect((await db.query('select answers from public.live_class_survey_responses')).rows).toHaveLength(1);
    await expect(db.query('select participant_id from public.live_class_survey_responses')).rejects.toThrow(/permission denied/);
  });
});
