import { describe, expect, it } from 'vitest';
import { classRoute, furthestCompleted, studentCompletion } from './class-progress';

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
  const route = classRoute(lessons, roster, records, titleOf);

  it('puts each student on the lesson after the furthest one they completed', () => {
    expect(route.stops.map(stop => stop.students.map(s => s.id))).toEqual([[], [], ['amy', 'cat', 'eve'], ['ben']]);
    expect(route.finished.map(s => s.id)).toEqual(['dan']);
    expect(route.notStarted).toEqual([]);
    expect(route.busiest).toBe(2);
  });

  it('counts the intro and skipped lessons as done once a later lesson is', () => {
    expect(route.completedBy).toEqual([5, 5, 2, 1]);
  });

  it('lists students with no records as not started', () => {
    const empty = classRoute(lessons, roster, [], titleOf);
    expect(empty.notStarted).toHaveLength(5);
    expect(empty.busiest).toBeNull();
    expect(empty.completedBy).toEqual([0, 0, 0, 0]);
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
