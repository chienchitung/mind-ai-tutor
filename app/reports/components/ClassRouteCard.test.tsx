// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ClassRouteCard } from './ClassRouteCard';

const db = vi.hoisted(() => ({ rows: [] as unknown[], calls: 0, fail: false }));
// A stand-in for the Supabase query chain the card uses: one page of rows per call.
vi.mock('../../../lib/supabase', () => ({
  supabase: () => ({
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        range: async () => {
          db.calls += 1;
          return db.fail ? { data: null, error: new Error('offline') } : { data: db.rows, error: null };
        },
      };
      return chain;
    },
  }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  db.rows = [];
  db.calls = 0;
  db.fail = false;
});

const lessons = ['intro', 'l1', 'l2'];
const titleOf = (id: string) => ({ intro: '序章', l1: '條件判斷', l2: '終點' }[id] ?? id);
const students = [
  { id: 'amy', name: '王小明' },
  { id: 'ben', name: '林佳穎' },
  { id: 'cat', name: '陳冠宇' },
  { id: 'dan', name: '張家豪' },
];
const renderCard = () => render(
  <ClassRouteCard gameId="g1" gameTitle="資料探險隊" lessonIds={lessons} students={students} titleOf={titleOf} chinese />,
);

describe('ClassRouteCard', () => {
  it('shows how many students stand on each lesson, the busiest first to see, and names on demand', async () => {
    db.rows = [
      { student_ref_id: 'amy', lesson_id: 'intro' },
      { student_ref_id: 'ben', lesson_id: 'intro' },
      { student_ref_id: 'cat', lesson_id: 'l2' },
      { student_ref_id: 'someone-else', lesson_id: 'intro' },
    ];
    renderCard();
    await screen.findByText('共 4 人：2 人進行中、1 人全部完成、1 人尚未開始');
    const busiest = screen.getByRole('button', { name: /2\. 條件判斷.*2 人・最多人/ });
    expect(busiest.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(busiest);
    expect(busiest.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('list', { name: '2. 條件判斷的學生' }).textContent).toBe('王小明林佳穎');
    // Nobody on the intro: nothing to open
    expect((screen.getByRole('button', { name: /1\. 序章.*0 人/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /尚未開始.*1 人/ }));
    expect(screen.getByText('張家豪')).toBeTruthy();
  });

  it('refreshes on its own every 30 seconds once switched on', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderCard();
    await waitFor(() => expect(db.calls).toBe(1));
    act(() => { vi.advanceTimersByTime(31_000) });
    expect(db.calls).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: '每 30 秒自動更新' }));
    expect(screen.getByRole('button', { name: '每 30 秒自動更新' }).getAttribute('aria-pressed')).toBe('true');
    await act(async () => { vi.advanceTimersByTime(31_000) });
    await waitFor(() => expect(db.calls).toBe(2));
  });

  it('keeps the last data and says so when a refresh fails', async () => {
    db.rows = [{ student_ref_id: 'amy', lesson_id: 'intro' }];
    renderCard();
    await screen.findByText(/共 4 人/);
    db.fail = true;
    fireEvent.click(screen.getByRole('button', { name: '重新整理' }));
    await screen.findByText('最近一次更新失敗，顯示的是上一次的資料。');
    expect(screen.getByText(/共 4 人/)).toBeTruthy();
  });
});
