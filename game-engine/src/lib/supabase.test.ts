import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ rpc, from }),
}));

vi.mock('uuid', () => ({ v4: vi.fn(() => 'test-id') }));

import { saveLearningRecord, saveGuestPlayStats, saveGuestChatMessage, verifyStudentLoginCode, checkLessonAnswer, ANSWER_CHECK_UNAVAILABLE } from './supabase';

describe('verifyStudentLoginCode', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('trims the teacher code and returns the verified roster identity', async () => {
    rpc.mockResolvedValue({
      data: [{ student_id: 'student-uuid', student_name: '小明', grade: 5 }],
      error: null,
    });

    await expect(verifyStudentLoginCode('  HPGZR92P  ')).resolves.toEqual({
      student_id: 'student-uuid',
      student_name: '小明',
      grade: 5,
    });
    expect(rpc).toHaveBeenCalledWith('verify_student_login_code', {
      p_code: 'HPGZR92P',
    });
  });

  it('does not call the database for an empty code', async () => {
    await expect(verifyStudentLoginCode('   ')).resolves.toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('uses the classroom-scoped verifier for an assignment link', async () => {
    rpc.mockResolvedValue({
      data: [{
        student_id: 'student-uuid', student_name: '小明', grade: 5,
        student_display_name: '小○',
        classroom_name: '六年甲班', game_assignment_id: 'assignment-1', assignment_count: 1,
      }],
      error: null,
    });

    await expect(verifyStudentLoginCode('HPGZR92P', 'game-1', 'assignment-1')).resolves.toEqual({
      student_id: 'student-uuid',
      student_name: '小明',
      student_display_name: '小○',
      grade: 5,
      classroom_name: '六年甲班',
      game_assignment_id: 'assignment-1',
      assignment_count: 1,
    });
    expect(rpc).toHaveBeenCalledWith('verify_student_game_login_code', {
      p_code: 'HPGZR92P',
      p_assignment_id: 'assignment-1',
      p_game_id: 'game-1',
    });
  });

  it('resolves a unique classroom assignment from a generic game link', async () => {
    rpc.mockResolvedValue({
      data: [{
        student_id: 'student-uuid', student_name: '小明', grade: 5,
        classroom_name: '六年甲班', game_assignment_id: 'assignment-1', assignment_count: 1,
      }],
      error: null,
    });

    await expect(verifyStudentLoginCode('HPGZR92P', 'game-1')).resolves.toMatchObject({
      student_id: 'student-uuid',
      game_assignment_id: 'assignment-1',
      assignment_count: 1,
    });
    expect(rpc).toHaveBeenCalledWith('verify_student_game_login_code', {
      p_code: 'HPGZR92P',
      p_game_id: 'game-1',
      p_assignment_id: null,
    });
  });

  it.each([
    { data: [], error: null },
    { data: [{ student_id: null, student_name: null, grade: null }], error: null },
    { data: [{ student_id: 'student-uuid', student_name: '   ', grade: null }], error: null },
  ])('rejects an unknown or malformed RPC response', async (result) => {
    rpc.mockResolvedValue(result);
    await expect(verifyStudentLoginCode('UNKNOWN1')).resolves.toBeNull();
  });

  it('returns null when the RPC fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'database unavailable' } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(verifyStudentLoginCode('HPGZR92P')).resolves.toBeNull();
  });
});

describe('guest data minimization', () => {
  it('does not persist a learning record without a teacher-linked roster id', async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    await expect(saveLearningRecord({
      student_id: 'guest-random',
      student_name: '訪客玩家',
      lesson_id: 'lesson-1',
      started_at: new Date(0).toISOString(),
      completed_at: new Date(1_000).toISOString(),
      time_spent_seconds: 1,
      answer_attempts: 1,
      game_id: 'game-1',
    })).resolves.toEqual([]);
    vi.unstubAllGlobals();
  });

  it('persists the assignment context for a linked student', async () => {
    const storage = {
      getItem: vi.fn((key: string) => {
        if (key === 'game:game-1:game_assignment_id') return 'assignment-1';
        if (key === 'game:game-1:assignment:assignment-1:student_ref_id') return 'student-uuid';
        return null;
      }),
    };
    vi.stubGlobal('window', { localStorage: storage });
    vi.stubGlobal('localStorage', storage);
    const insert = vi.fn().mockResolvedValue({ data: null, error: null });
    from.mockReturnValue({ insert });

    await saveLearningRecord({
      student_id: 'student-uuid',
      student_name: '小明',
      lesson_id: 'lesson-1',
      started_at: new Date(0).toISOString(),
      completed_at: new Date(1_000).toISOString(),
      time_spent_seconds: 1,
      answer_attempts: 1,
      game_id: 'game-1',
    });

    expect(insert).toHaveBeenCalledWith([expect.objectContaining({
      student_ref_id: 'student-uuid',
      game_assignment_id: 'assignment-1',
    })]);
    vi.unstubAllGlobals();
  });
});

describe('saveGuestPlayStats', () => {
  beforeEach(() => {
    from.mockReset();
  });

  it('records anonymous guest play with no name or student id', async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    const insert = vi.fn().mockResolvedValue({ data: null, error: null });
    from.mockReturnValue({ insert });

    await saveGuestPlayStats({
      game_id: 'game-1',
      lesson_id: 'lesson-1',
      started_at: new Date(0).toISOString(),
      completed_at: new Date(1_000).toISOString(),
      time_spent_seconds: 1,
      answer_attempts: 2,
      is_final_lesson: true,
    });

    expect(from).toHaveBeenCalledWith('guest_play_stats');
    const [rows] = insert.mock.calls[0];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      game_id: 'game-1',
      lesson_id: 'lesson-1',
      time_spent_seconds: 1,
      answer_attempts: 2,
      is_final_lesson: true,
    });
    expect(rows[0]).not.toHaveProperty('student_id');
    expect(rows[0]).not.toHaveProperty('student_name');
    vi.unstubAllGlobals();
  });

  it('does nothing once a teacher login code has linked this browser', async () => {
    // getStoredStudentRefId's own window guard (window === undefined in this
    // node test environment) would otherwise make it look "unlinked" no
    // matter what localStorage returns - stub window too so this test
    // actually reaches the localStorage.getItem() call it's exercising.
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => 'linked-ref-id') });
    const insert = vi.fn();
    from.mockReturnValue({ insert });

    await saveGuestPlayStats({
      game_id: 'game-1',
      lesson_id: 'lesson-1',
      started_at: new Date(0).toISOString(),
      completed_at: new Date(1_000).toISOString(),
      time_spent_seconds: 1,
      answer_attempts: 1,
    });

    expect(insert).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('does nothing without a game_id', async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    const insert = vi.fn();
    from.mockReturnValue({ insert });

    await saveGuestPlayStats({
      game_id: '',
      lesson_id: 'lesson-1',
      started_at: new Date(0).toISOString(),
      completed_at: new Date(1_000).toISOString(),
      time_spent_seconds: 1,
      answer_attempts: 1,
    });

    expect(insert).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('saveGuestChatMessage', () => {
  beforeEach(() => {
    from.mockReset();
  });

  it('records an Ellis exchange with no name or student id', async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    const insert = vi.fn().mockResolvedValue({ data: null, error: null });
    from.mockReturnValue({ insert });

    await saveGuestChatMessage({
      game_id: 'game-1',
      lesson_id: 'lesson-1',
      message_content: '請給我一個提示',
      is_user: true,
    });

    expect(from).toHaveBeenCalledWith('guest_chat_messages');
    const [rows] = insert.mock.calls[0];
    expect(rows).toEqual([{
      game_id: 'game-1',
      lesson_id: 'lesson-1',
      message_content: '請給我一個提示',
      is_user: true,
    }]);
    vi.unstubAllGlobals();
  });

  it('does nothing once a teacher login code has linked this browser', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => 'linked-ref-id') });
    const insert = vi.fn();
    from.mockReturnValue({ insert });

    await saveGuestChatMessage({
      game_id: 'game-1',
      lesson_id: 'lesson-1',
      message_content: '請給我一個提示',
      is_user: true,
    });

    expect(insert).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('does nothing without a game_id', async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    const insert = vi.fn();
    from.mockReturnValue({ insert });

    await saveGuestChatMessage({
      game_id: '',
      lesson_id: 'lesson-1',
      message_content: '請給我一個提示',
      is_user: true,
    });

    expect(insert).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('checkLessonAnswer', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('asks the server, which keeps the answer, and passes on its verdict and explanation', async () => {
    rpc.mockResolvedValue({ data: { correct: true, explanation: '用 SUM 加總' }, error: null });
    await expect(checkLessonAnswer('game-1', 'lesson-1', '=SUM(B2:B6)')).resolves.toEqual({ correct: true, explanation: '用 SUM 加總' });
    expect(rpc).toHaveBeenCalledWith('check_lesson_answer', {
      p_game_id: 'game-1', p_lesson_id: 'lesson-1', p_answer: '=SUM(B2:B6)', p_reveal: false,
    });
  });

  it('asks for the explanation without a right answer when revealing, on the original route too', async () => {
    rpc.mockResolvedValue({ data: { correct: false, explanation: null }, error: null });
    await expect(checkLessonAnswer(undefined, 'lesson-1', 'x', true)).resolves.toEqual({ correct: false, explanation: null });
    expect(rpc).toHaveBeenCalledWith('check_lesson_answer', expect.objectContaining({ p_game_id: null, p_reveal: true }));
  });

  it('tells a database without the function apart from a failed request', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    await expect(checkLessonAnswer('game-1', 'lesson-1', 'x')).resolves.toBe(ANSWER_CHECK_UNAVAILABLE);
    rpc.mockResolvedValue({ data: null, error: { code: '08006', message: 'offline' } });
    await expect(checkLessonAnswer('game-1', 'lesson-1', 'x')).resolves.toBeNull();
  });
});
