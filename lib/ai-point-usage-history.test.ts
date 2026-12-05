import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const teacher = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const enterprise = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const coverRequest = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
let db: PGlite;

async function signIn(user: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  await db.exec('set role authenticated');
}
async function claim(feature: string) {
  return (await db.query<{ result: string }>(
    'select public.claim_teacher_ai_generation($1) as result', [feature],
  )).rows[0].result;
}
async function claimCover() {
  return (await db.query<{ result: string }>(
    'select public.claim_game_cover_generation($1::uuid) as result', [coverRequest],
  )).rows[0].result;
}
async function entries() {
  return (await db.query(
    'select feature, points, balance_after from public.ai_point_usage_history order by id',
  )).rows;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${teacher}'), ('${enterprise}');
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table public.profiles (user_id uuid primary key, role text);
    insert into public.profiles values ('${teacher}', 'teacher'), ('${enterprise}', 'teacher');
    create function public.is_admin() returns boolean language sql stable as $$ select false $$;
  `);
  for (const file of [
    '../supabase/scripts/add_teacher_ai_quota.sql',
    '../supabase/scripts/add_game_cover_ai_quota.sql',
    '../supabase/scripts/add_teacher_ai_points.sql',
    '../supabase/scripts/add_plan_unlimited_ai_points.sql',
    '../supabase/migrations/20261205140944_ai_point_usage_history.sql',
  ]) {
    await db.exec(readFileSync(new URL(file, import.meta.url), 'utf8'));
  }
  await db.query("update public.profiles set plan = 'enterprise' where user_id = $1", [enterprise]);
}, 20000);

beforeEach(async () => {
  await db.exec('reset role; truncate public.ai_point_usage_history, public.teacher_ai_points, public.teacher_ai_usage, public.game_cover_ai_usage;');
  await signIn(teacher);
});

afterAll(async () => { await db?.close(); });

describe('AI point usage history migration', () => {
  it('records the feature, actual points, and balance for a PDF draft and a game cover', async () => {
    expect(await claim('lesson_draft_pdf')).toBe('OK');
    expect(await claim('practice')).toBe('COOLDOWN');
    expect(await claimCover()).toBe('OK');
    expect(await claimCover()).toBe('DUPLICATE');
    expect(await entries()).toEqual([
      { feature: 'lesson_draft_pdf', points: 20, balance_after: 980 },
      { feature: 'game_cover', points: 100, balance_after: 880 },
    ]);
  });

  it('keeps unlimited usage at zero and limits each account to its own history', async () => {
    expect(await claim('quiz')).toBe('OK');
    await signIn(enterprise);
    expect(await claim('lesson_notes')).toBe('OK');
    expect(await entries()).toEqual([{ feature: 'lesson_notes', points: 0, balance_after: null }]);
    await expect(db.exec('delete from public.ai_point_usage_history')).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.charge_ai_points_with_history($1, 20, 'quiz')", [teacher])).rejects.toThrow(/permission denied/);

    await signIn(teacher);
    expect(await entries()).toEqual([{ feature: 'quiz', points: 20, balance_after: 980 }]);
    await db.exec('set role anon');
    await expect(entries()).rejects.toThrow(/permission denied/);
  });

  it('preserves existing balances and logs neither rejected nor pre-existing charges', async () => {
    await db.exec('reset role');
    await db.query(`
      insert into public.teacher_ai_points(user_id, balance, period)
      values ($1, 15, date_trunc('month', now() at time zone 'utc')::date)
    `, [teacher]);
    await signIn(teacher);
    expect(await claim('lesson_draft')).toBe('INSUFFICIENT_POINTS');
    expect(await entries()).toHaveLength(0);
    expect(await claim('practice')).toBe('OK');
    expect(await entries()).toEqual([{ feature: 'practice', points: 6, balance_after: 9 }]);
  });

  it('rolls back the point deduction when the history write fails', async () => {
    await db.exec('reset role');
    await expect(db.query('select public.charge_ai_points_with_history($1, 20, null)', [teacher]))
      .rejects.toThrow(/not-null/);
    const { rows } = await db.query('select balance from public.teacher_ai_points');
    expect(rows).toHaveLength(0);
    expect(await entries()).toHaveLength(0);
  });
});
