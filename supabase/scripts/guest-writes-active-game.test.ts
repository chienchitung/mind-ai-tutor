import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const active = '11111111-1111-4111-8111-111111111111';
const inactive = '22222222-2222-4222-8222-222222222222';
const missing = '33333333-3333-4333-8333-333333333333';
const sql = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as 'select null::uuid';
    create table public.digital_games (id uuid primary key, user_id uuid, is_active boolean);
    insert into public.digital_games values ('${active}', null, true), ('${inactive}', null, false);
    -- Production today: teachers read only their own games, anon cannot read the table at all
    alter table public.digital_games enable row level security;
    grant select on public.digital_games to anon, authenticated;
  `);
  // The original scripts, with the policies as they are in production
  await db.exec(sql('./add_guest_play_stats.sql'));
  await db.exec(sql('./add_guest_chat_messages.sql'));
}, 20_000);

afterAll(async () => { await db?.close(); });

const insertStat = (gameId: string) => db.query(
  `insert into public.guest_play_stats (game_id, lesson_id, started_at, completed_at, time_spent_seconds)
   values ($1, 'lesson', now(), now(), 30)`, [gameId],
);
const insertChat = (gameId: string) => db.query(
  `insert into public.guest_chat_messages (game_id, lesson_id, message_content, is_user)
   values ($1, 'lesson', '提示', true)`, [gameId],
);

describe('guest writes for active games', () => {
  it('rejects every guest insert before the fix, because anon cannot read digital_games', async () => {
    await db.exec('set role anon');
    await expect(insertStat(active)).rejects.toThrow(/row-level security/);
    await expect(insertChat(active)).rejects.toThrow(/row-level security/);
    await db.exec('reset role');
  });

  it('accepts guest inserts for an active game after the fix, without letting anon read games', async () => {
    await db.exec(sql('../migrations/20261206090000_guest_writes_check_active_game.sql'));
    await db.exec('set role anon');
    await insertStat(active);
    await insertChat(active);
    await expect(insertStat(inactive)).rejects.toThrow(/row-level security/);
    await expect(insertChat(missing)).rejects.toThrow(/row-level security|foreign key/);
    const { rows } = await db.query('select id from public.digital_games');
    expect(rows).toEqual([]);
    await db.exec('reset role');
    const counts = await db.query<{ stats: number; chats: number }>(
      'select (select count(*)::int from public.guest_play_stats) stats, (select count(*)::int from public.guest_chat_messages) chats',
    );
    expect(counts.rows[0]).toEqual({ stats: 1, chats: 1 });
  });
});
