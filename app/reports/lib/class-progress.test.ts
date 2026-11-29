import { describe, expect, it } from 'vitest';
import { classRoute, furthestCompleted, introLessonIds, studentCompletion, withPlayableLessons } from './class-progress';

const lessons = ['intro', 'l1', 'l2', 'l3'];
const titleOf = (id: string) => ({ intro: '序章', l1: '第一關', l2: '第二關', l3: '終點' }[id] ?? id);
const roster = [
  { id: 'amy', name: 'Amy' },
  { id: 'ben', name: 'Ben' },
  { id: 'cat', name: 'Cat' },
  { id: 'dan', name: 'Dan' },
  { id: 'eve', name: 'Eve' },
];

describe('furthestCompleted', () => {
  it('takes the furthest lesson on the route and ignores lessons not on it', () => {
    expect(furthestCompleted(lessons, ['l2', 'l1'])).toBe(2);
    expect(furthestCompleted(lessons, ['other'])).toBe(-1);
    expect(furthestCompleted(lessons, [])).toBe(-1);
  });
});

describe('classRoute', () => {
  const records = [
    { student_ref_id: 'amy', lesson_id: 'l1' },
    { student_ref_id: 'amy', lesson_id: 'l1' },
    { student_ref_id: 'ben', lesson_id: 'l1' },
    { student_ref_id: 'ben', lesson_id: 'l2' },
    { student_ref_id: 'cat', lesson_id: 'l1' },
    { student_ref_id: 'dan', lesson_id: 'l3' },
    // A guest from before roster codes: matched by the id they typed
    { student_id: 'eve', lesson_id: 'l1' },
    // Someone outside this class
    { student_ref_id: 'zed', lesson_id: 'l2' },
  ];

  it('puts each student on the lesson after the furthest one they completed, leaving the intro off the route', () => {
    const route = classRoute(lessons, roster, records, titleOf, ['intro']);
    expect(route.stops.map(stop => stop.label)).toEqual(['第一關', '第二關', '終點']);
    expect(route.stops.map(stop => stop.students.map(s => s.id))).toEqual([[], ['amy', 'cat', 'eve'], ['ben']]);
    expect(route.finished.map(s => s.id)).toEqual(['dan']);
    expect(route.noneCompleted).toBe(0);
    expect(route.busiest).toBe(1);
    // Skipped lessons count as done once a later one is
    expect(route.completedBy).toEqual([5, 2, 1]);
  });

  it('counts students with nothing completed yet on the first stop', () => {
    const route = classRoute(lessons, roster, [{ student_ref_id: 'amy', lesson_id: 'l1' }], titleOf, ['intro']);
    expect(route.stops[0].students.map(s => s.id)).toEqual(['ben', 'cat', 'dan', 'eve']);
    expect(route.noneCompleted).toBe(4);
    expect(route.busiest).toBe(0);
    expect(route.completedBy).toEqual([1, 0, 0]);
  });

  it('keeps every lesson when the game has no intro', () => {
    expect(classRoute(lessons, roster, [], titleOf).stops).toHaveLength(4);
  });
});

describe('studentCompletion', () => {
  const games = [
    { id: 'g1', title: '資料探險隊', lesson_ids: lessons },
    { id: 'g2', title: '沒有關卡', lesson_ids: [] },
  ];

  it('counts lessons done out of each game played', () => {
    const result = studentCompletion([
      { lesson_id: 'l2', game_id: 'g1' },
      { lesson_id: 'l1', game_id: 'g1' },
      { lesson_id: 'x', game_id: 'g2' },
      { lesson_id: 'y', game_id: 'gone' },
      { lesson_id: 'z', game_id: null },
    ], games, titleOf);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ gameId: 'g1', completed: 3, total: 4 });
    expect(result[0].lessons.map(lesson => lesson.done)).toEqual([true, true, true, false]);
  });
});

describe('introLessonIds', () => {
  const roles = (map: Record<string, string>) => (id: string) => map[id];
  it('finds the lessons marked intro', () => {
    expect(introLessonIds(['a', 'b', 'c'], roles({ a: 'intro', c: 'final' }))).toEqual(['a']);
  });
  it('treats the last lesson as the final challenge when none is final, as the game does', () => {
    expect(introLessonIds(['a', 'b'], roles({ a: 'intro', b: 'intro' }))).toEqual(['a']);
    expect(introLessonIds(['a'], roles({ a: 'intro' }))).toEqual([]);
    expect(introLessonIds([], roles({}))).toEqual([]);
  });
});

describe('withPlayableLessons', () => {
  it("uses the game's manifest where there is one, else the game's own list", () => {
    const games = [
      { id: 'g1', title: 'Excel', lesson_ids: ['a', 'gone', 'b'] },
      { id: 'g2', title: 'Inactive', lesson_ids: ['x'] },
    ];
    const result = withPlayableLessons(games, new Map([['g1', ['a', 'b']]]));
    expect(result.map(game => game.lesson_ids)).toEqual([['a', 'b'], ['x']]);
  });
});
