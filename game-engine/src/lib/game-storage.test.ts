import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameStorageKey, storageChangeConcerns } from './game-storage';

describe('gameStorageKey assignment isolation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps legacy game storage unchanged without an assignment', () => {
    vi.stubGlobal('window', { localStorage: { getItem: vi.fn(() => null) } });
    expect(gameStorageKey('game-1', 'progress')).toBe('game:game-1:progress');
  });

  it('isolates progress and identity by assignment while keeping the assignment pointer stable', () => {
    vi.stubGlobal('window', { localStorage: { getItem: vi.fn(() => 'assignment-1') } });
    expect(gameStorageKey('game-1', 'game_assignment_id')).toBe('game:game-1:game_assignment_id');
    expect(gameStorageKey('game-1', 'progress')).toBe('game:game-1:assignment:assignment-1:progress');
    expect(gameStorageKey('game-1', 'student_ref_id')).toBe('game:game-1:assignment:assignment-1:student_ref_id');
  });
});

describe('storageChangeConcerns', () => {
  it("ignores the shared assignment pointer, which two tabs on different links would otherwise keep taking from each other", () => {
    expect(storageChangeConcerns('g', 'a1', 'game:g:game_assignment_id')).toBe(false);
    expect(storageChangeConcerns('g', null, 'game:g:game_assignment_id')).toBe(false);
  });

  it("reacts only to this tab's own link of the game", () => {
    expect(storageChangeConcerns('g', 'a1', 'game:g:assignment:a1:excel_master_progress:s1')).toBe(true);
    expect(storageChangeConcerns('g', 'a1', 'game:g:assignment:a2:excel_master_progress:s1')).toBe(false);
    expect(storageChangeConcerns('g', 'a1', 'game:g:student_id')).toBe(false);
    expect(storageChangeConcerns('g', null, 'game:g:student_id')).toBe(true);
    expect(storageChangeConcerns('g', null, 'game:g:assignment:a1:student_id')).toBe(false);
    expect(storageChangeConcerns('g', null, 'game:other:student_id')).toBe(false);
  });

  it('reacts when storage is cleared, and keeps the legacy route on its unprefixed keys', () => {
    expect(storageChangeConcerns('g', 'a1', null)).toBe(true);
    expect(storageChangeConcerns(undefined, null, 'student_id')).toBe(true);
    expect(storageChangeConcerns(undefined, null, 'game:g:student_id')).toBe(false);
  });
});
