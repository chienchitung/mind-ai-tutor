import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getServerClient, generateLessonDraft } = vi.hoisted(() => ({
  getServerClient: vi.fn(),
  generateLessonDraft: vi.fn(),
}));
vi.mock('@/lib/supabase-server', () => ({ getServerClient }));
vi.mock('@/lib/gemini', () => ({ generateLessonDraft }));
import { authorizeTeacherAi, claimTeacherAi } from './security';
import { POST as draftLesson } from './lesson-draft/route';

const request = (origin = 'https://app.test') =>
  new Request('https://app.test/api/gemini/quiz', { method: 'POST', headers: { origin } });

let getUser: ReturnType<typeof vi.fn>;
let maybeSingle: ReturnType<typeof vi.fn>;
let rpc: ReturnType<typeof vi.fn>;
let client: {
  auth: { getUser: ReturnType<typeof vi.fn> };
  from: ReturnType<typeof vi.fn>;
  rpc: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  vi.clearAllMocks();
  getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'teacher-1' } }, error: null });
  maybeSingle = vi.fn().mockResolvedValue({ data: { role: 'teacher' }, error: null });
  rpc = vi.fn().mockResolvedValue({ data: 'OK', error: null });
  const chain = { select: vi.fn(), eq: vi.fn(), maybeSingle };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  client = { auth: { getUser }, from: vi.fn().mockReturnValue(chain), rpc };
  getServerClient.mockResolvedValue(client);
});

describe('teacher AI authorization and quotas', () => {
  it('rejects cross-origin before reading a session', async () => {
    const result = await authorizeTeacherAi(request('https://evil.test'));
    expect(result.response?.status).toBe(403);
    expect(getServerClient).not.toHaveBeenCalled();
  });

  it('requires a verified user and teacher/admin role', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await authorizeTeacherAi(request())).response?.status).toBe(401);
    getUser.mockResolvedValue({ data: { user: { id: 'student-1' } }, error: null });
    maybeSingle.mockResolvedValue({ data: { role: 'student' }, error: null });
    expect((await authorizeTeacherAi(request())).response?.status).toBe(403);
  });

  it('fails closed when the durable quota is unavailable or exceeded', async () => {
    expect(await claimTeacherAi(client as never, 'quiz')).toBeNull();
    rpc.mockResolvedValue({ data: 'DAILY_LIMIT', error: null });
    expect((await claimTeacherAi(client as never, 'quiz'))?.status).toBe(429);
    rpc.mockResolvedValue({ data: null, error: { message: 'missing function' } });
    expect((await claimTeacherAi(client as never, 'quiz'))?.status).toBe(503);
  });

  it('reports an exhausted monthly point balance distinctly from rate limiting', async () => {
    rpc.mockResolvedValue({ data: 'INSUFFICIENT_POINTS', error: null });
    const result = await claimTeacherAi(client as never, 'quiz');
    expect(result?.status).toBe(402);
    expect(await result?.json()).toEqual({ error: 'INSUFFICIENT_POINTS' });
  });
});

describe('lesson draft requests', () => {
  const notesRequest = {
    title: '',
    level: 'Beginner',
    language: 'zh-TW',
    challengeType: 'discussion',
    source: { kind: 'notes', notes: '討論社區防洪方案' },
  };
  const draftRequest = (input: unknown) => new Request('https://app.test/api/gemini/lesson-draft', {
    method: 'POST',
    headers: { origin: 'https://app.test', 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });

  it('rejects an invalid page range before claiming points or generating', async () => {
    const response = await draftLesson(draftRequest({
      ...notesRequest,
      source: { kind: 'pdf', pages: [{ page: 2, text: '', jpeg: 'AAAA' }, { page: 4, text: '', jpeg: 'AAAA' }] },
    }));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
    expect(generateLessonDraft).not.toHaveBeenCalled();
  });

  it('records the source of a private draft for the authorized teacher', async () => {
    generateLessonDraft.mockResolvedValue({ title: '社區防洪方案' });
    const response = await draftLesson(draftRequest(notesRequest));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ title: '社區防洪方案' });
    expect(rpc).toHaveBeenCalledWith('claim_teacher_ai_generation', { p_kind: 'lesson_draft' });
    expect(generateLessonDraft).toHaveBeenCalledWith(notesRequest);
  });

  it('identifies a PDF draft separately in point usage', async () => {
    generateLessonDraft.mockResolvedValue({ title: '社區防洪方案' });
    const response = await draftLesson(draftRequest({
      ...notesRequest,
      source: { kind: 'pdf', pages: [{ page: 2, text: '教材摘要', jpeg: 'AAAA' }] },
    }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('claim_teacher_ai_generation', { p_kind: 'lesson_draft_pdf' });
  });
});
