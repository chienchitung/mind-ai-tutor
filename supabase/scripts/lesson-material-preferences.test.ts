import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const gameId = '11111111-1111-4111-8111-111111111111';
const migration = (name: string) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8');
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create table public.lessons (
      id text primary key, title text, description text, duration integer, level text,
      teaching_content text, markdown_content text, practice_exercises jsonb, genially_link text,
      metadata jsonb, user_id text
    );
    create table public.digital_games (
      id uuid primary key, title text, description text, thumbnail_url text,
      settings jsonb, lesson_ids jsonb, user_id text, is_active boolean
    );
  `);
  await db.exec(migration('20261129150000_check_answers_on_server'));
  await db.exec(migration('20261205030000_lesson_material_preferences'));
  await db.exec(`
    insert into public.lessons values
      ('article', '文字個案', '摘要', 30, '初階', '原始文字', '# 個案正文',
       '[{"question":"題目","answer":"標準解答"}]', '',
       '{"genially_link":"https://view.genially.com/paused","learning_flow":"content_first","practice_exercises":[{"question":"題目","answer":"標準解答"}]}', 'teacher'),
      ('interactive', '互動教材', '', 15, '初階', null, '# 教材', null, 'https://www.canva.com/design/example/view',
       '{"learning_flow":"challenge_first"}', 'teacher');
    insert into public.digital_games (id, title, lesson_ids, user_id, is_active)
      values ('${gameId}', '案例研討', '["article", "interactive"]', 'teacher', true);
    set role anon;
  `);
}, 20_000);

afterAll(async () => { await db?.close(); });

describe('public lesson material preferences', () => {
  it('returns only the active link and removes the teacher draft and answers from the manifest', async () => {
    const { rows } = await db.query<{ payload: { lessons: Record<string, unknown>[] } }>(
      'select public.get_public_game_manifest($1) as payload', [gameId],
    );
    const [article, interactive] = rows[0].payload.lessons;
    expect(article).toMatchObject({
      genially_link: '',
      markdown_content: '# 個案正文',
      metadata: { learning_flow: 'content_first' },
      practice_exercises: [{ question: '題目' }],
    });
    expect(JSON.stringify(article)).not.toMatch(/paused|標準解答/);
    expect(interactive.genially_link).toBe('https://www.canva.com/design/example/view');
  });

  it('includes the learning order for the legacy route without returning draft metadata', async () => {
    const { rows } = await db.query<{ payload: Record<string, unknown> }>(
      'select public.get_public_lesson($1) as payload', ['article'],
    );
    expect(rows[0].payload).toEqual({
      id: 'article',
      practice_exercises: [{ question: '題目' }],
      genially_link: '',
      markdown_content: '# 個案正文',
      teaching_content: '原始文字',
      learning_flow: 'content_first',
    });
  });
});
