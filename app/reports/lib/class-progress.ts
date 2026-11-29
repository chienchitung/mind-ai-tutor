// Where students are on a game's route, worked out from learning records.
//
// The game writes one learning record when a lesson is COMPLETED and none while
// it is in progress (the intro writes none at all). So "completed lessons" is
// what the records say, and a student's position follows from it: lessons are
// played in order, so the furthest completed lesson means everything before it
// was done too (the intro included), and the student now stands on the next one.

export interface ProgressRecord {
  student_id?: string | null;
  student_ref_id?: string | null;
  lesson_id: string | number;
  game_id?: string | null;
}

export interface RouteStudent {
  id: string;
  name: string;
}

export interface RouteGame {
  id: string;
  title: string;
  lesson_ids?: (string | number)[] | null;
}

/**
 * Each game's lesson list as students play it, from the game's manifest (get_public_game_manifest:
 * only lessons that still exist, belonging to the game's owner, whatever the viewer may read).
 * A game without a manifest (inactive, or the lookup failed) keeps its own list.
 */
export function withPlayableLessons<T extends RouteGame>(games: T[], playable: Map<string, string[]>): T[] {
  return games.map(game => {
    const lessonIds = playable.get(game.id);
    return lessonIds ? { ...game, lesson_ids: lessonIds } : game;
  });
}

/** Index of the furthest lesson in `lessonIds` the student completed, or -1 for none. */
export function furthestCompleted(lessonIds: string[], completed: Iterable<string>): number {
  const position = new Map(lessonIds.map((id, index) => [id, index]));
  let furthest = -1;
  for (const id of Array.from(completed)) {
    const index = position.get(String(id));
    if (index !== undefined && index > furthest) furthest = index;
  }
  return furthest;
}

/** A roster student's records carry their roster id; older guest records only the typed id. */
function recordOwner(record: ProgressRecord) {
  return String(record.student_ref_id || record.student_id || '');
}

/**
 * The game's intro lessons, resolved as the game resolves roles (game-engine's getPublicGameManifest):
 * when no lesson is the final one, the last lesson becomes the final challenge whatever its role.
 */
export function introLessonIds(lessonIds: string[], roleOf: (lessonId: string) => string | undefined): string[] {
  const roles = lessonIds.map(id => roleOf(id));
  if (roles.length > 0 && !roles.includes('final')) roles[roles.length - 1] = 'final';
  return lessonIds.filter((_, index) => roles[index] === 'intro');
}

export interface RouteStop {
  lessonId: string;
  index: number;
  label: string;
  /** Students standing on this lesson now: they finished the one before it. */
  students: RouteStudent[];
}

export interface ClassRoute {
  /** The route's lessons, without the intro (which writes no record, so nobody is ever seen on it). */
  stops: RouteStop[];
  finished: RouteStudent[];
  /**
   * Students with no completed lesson yet. They are counted on the first stop: until a student
   * finishes it, working on it and not having started look the same in the records.
   */
  noneCompleted: number;
  /** The stop with the most students on it (null when nobody is mid-route). */
  busiest: number | null;
  /** Per stop: how many of the class have completed it. */
  completedBy: number[];
}

export function classRoute(
  lessonIds: string[],
  students: RouteStudent[],
  records: ProgressRecord[],
  titleOf: (lessonId: string) => string,
  introIds: string[] = [],
): ClassRoute {
  const intro = new Set(introIds);
  const routeIds = lessonIds.filter(id => !intro.has(id));
  const completedByStudent = new Map<string, Set<string>>();
  for (const record of records) {
    const owner = recordOwner(record);
    if (!owner) continue;
    const set = completedByStudent.get(owner) ?? new Set<string>();
    set.add(String(record.lesson_id));
    completedByStudent.set(owner, set);
  }

  const stops: RouteStop[] = routeIds.map((lessonId, index) => ({ lessonId, index, label: titleOf(lessonId), students: [] }));
  const finished: RouteStudent[] = [];
  let noneCompleted = 0;
  const completedBy = routeIds.map(() => 0);

  for (const student of students) {
    const furthest = furthestCompleted(routeIds, completedByStudent.get(student.id) ?? []);
    for (let i = 0; i <= furthest; i++) completedBy[i] += 1;
    if (furthest < 0) noneCompleted += 1;
    if (furthest >= routeIds.length - 1) finished.push(student);
    else stops[furthest + 1].students.push(student);
  }

  let busiest: number | null = null;
  stops.forEach((stop, index) => {
    if (stop.students.length && (busiest === null || stop.students.length > stops[busiest].students.length)) busiest = index;
  });
  return { stops, finished, noneCompleted, busiest, completedBy };
}

export interface GameCompletion {
  gameId: string;
  title: string;
  completed: number;
  total: number;
  lessons: { lessonId: string; label: string; done: boolean }[];
}

/**
 * How far one student got in each game they played: lessons done out of the game's lessons.
 * Records of games that are no longer known (or have no lesson list) are left out.
 */
export function studentCompletion(
  records: ProgressRecord[],
  games: RouteGame[],
  titleOf: (lessonId: string) => string,
): GameCompletion[] {
  const byGame = new Map<string, Set<string>>();
  for (const record of records) {
    if (!record.game_id) continue;
    const set = byGame.get(record.game_id) ?? new Set<string>();
    set.add(String(record.lesson_id));
    byGame.set(record.game_id, set);
  }
  const result: GameCompletion[] = [];
  for (const [gameId, completed] of Array.from(byGame.entries())) {
    const game = games.find(item => item.id === gameId);
    const lessonIds = (game?.lesson_ids ?? []).map(String);
    if (!game || lessonIds.length === 0) continue;
    const furthest = furthestCompleted(lessonIds, completed);
    result.push({
      gameId,
      title: game.title,
      completed: furthest + 1,
      total: lessonIds.length,
      lessons: lessonIds.map((lessonId, index) => ({ lessonId, label: titleOf(lessonId), done: index <= furthest })),
    });
  }
  return result.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant'));
}
