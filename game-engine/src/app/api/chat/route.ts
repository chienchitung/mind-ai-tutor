import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getChatResponse } from '@/lib/gemini-server';
import { MAX_TUTOR_LESSON_CHARS, type ChatContext } from '@/lib/tutor-context';
// Relative, not the @/ alias - vi.mock() in this route's test reliably
// intercepts a relative specifier under this project's tsconfig-paths-based
// vitest config, matching the pattern already used by lib/game-manifest.ts.
import { supabase } from '../../../lib/supabase';
import { isAdminRequest } from '../../../lib/supabase-server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_BODY_BYTES = 3_000_000;
const MAX_IMAGE_CHARS = 2_800_000;
const WINDOW_MS = 60_000;
// A class shares one school IP and usually the same browser, so the burst
// limit is per device (12/min, the old per-client figure) with a much higher
// per-IP ceiling (~a class asking at once) so rotating device ids from one
// address is still bounded.
const REQUESTS_PER_DEVICE = 12;
const REQUESTS_PER_IP = 300;
const deviceWindows = new Map<string, { startedAt: number; count: number }>();
const ipWindows = new Map<string, { startedAt: number; count: number }>();
const fail = (error: string, status: number) => NextResponse.json(
  { error },
  { status, headers: { 'Cache-Control': 'private, no-store' } },
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const configured = (process.env.GAME_ALLOWED_ORIGINS || 'https://www.mindaitutor.com,https://mindaitutor.com')
    .split(',').map(value => value.trim()).filter(Boolean);
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const origins = [new URL(request.url).origin, ...configured];
  if (forwardedHost) origins.push(`${request.headers.get('x-forwarded-proto') || 'https'}://${forwardedHost}`);
  return origins.includes(origin);
}

function withinWindow(windows: Map<string, { startedAt: number; count: number }>, key: string, limit: number): boolean {
  const now = Date.now();
  const current = windows.get(key);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    windows.set(key, { startedAt: now, count: 1 });
    if (windows.size > 5_000) {
      windows.forEach((window, candidate) => {
        if (now - window.startedAt >= WINDOW_MS) windows.delete(candidate);
      });
    }
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

function withinIpLimit(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const key = createHash('sha256').update(forwarded || 'unknown').digest('hex');
  return withinWindow(ipWindows, key, REQUESTS_PER_IP);
}

const withinDeviceLimit = (deviceId: string) => withinWindow(deviceWindows, deviceId.toLowerCase(), REQUESTS_PER_DEVICE);

async function readBoundedJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY_BYTES) throw new Error('PAYLOAD_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('INVALID_INPUT');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('INVALID_INPUT');
  }
}

const MAX_TUTOR_PROMPT_CHARS = 16_000;
const PROMPT_CACHE_TTL_MS = 60_000;
const tutorPromptCache = new Map<string, { tutorPrompt?: string; expiresAt: number }>();

async function resolveTrustedTutorPrompt(gameId: string): Promise<string | undefined> {
  const now = Date.now();
  const cached = tutorPromptCache.get(gameId);
  if (cached && cached.expiresAt > now) return cached.tutorPrompt;

  const { data, error } = await supabase.rpc('get_public_game_manifest', { p_game_id: gameId });
  if (error || !isRecord(data)) return undefined;

  const settings = isRecord(data.settings) ? data.settings : null;
  const rawPrompt = typeof settings?.tutorPrompt === 'string' ? settings.tutorPrompt.trim() : '';
  const tutorPrompt = rawPrompt ? rawPrompt.slice(0, MAX_TUTOR_PROMPT_CHARS) : undefined;

  if (tutorPromptCache.size >= 200) {
    tutorPromptCache.forEach((entry, key) => {
      if (entry.expiresAt <= now) tutorPromptCache.delete(key);
    });
  }
  tutorPromptCache.set(gameId, { tutorPrompt, expiresAt: now + PROMPT_CACHE_TTL_MS });
  return tutorPrompt;
}

function parsePayload(value: unknown): { message: string; image?: string; context?: ChatContext; deviceId: string } | null {
  if (!isRecord(value)) return null;
  const message = typeof value.message === 'string' ? value.message.trim() : '';
  if (message.length > 4_000) return null;

  // A client-generated, per-browser id (see src/lib/device-id.ts) - the
  // anti-abuse daily cap (claim_game_chat_message) is keyed by this, not by
  // any student identity, since most play is anonymous/not logged in.
  const deviceId = typeof value.deviceId === 'string' ? value.deviceId : '';
  if (!UUID_RE.test(deviceId)) return null;

  let image: string | undefined;
  if (value.image !== undefined) {
    if (typeof value.image !== 'string' || value.image.length > MAX_IMAGE_CHARS ||
      !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value.image)) return null;
    image = value.image;
  }
  if (!message && !image) return null;

  let context: ChatContext | undefined;
  if (value.context !== undefined) {
    if (!isRecord(value.context) || !Array.isArray(value.context.context) || value.context.context.length > 8 ||
      typeof value.context.lessonInfo !== 'string' || value.context.lessonInfo.length > MAX_TUTOR_LESSON_CHARS) return null;
    const history = value.context.context.map(item => {
      if (!isRecord(item) || typeof item.content !== 'string' || item.content.length > 4_000 || typeof item.isUser !== 'boolean') return null;
      return { content: item.content, isUser: item.isUser };
    });
    if (history.some(item => item === null)) return null;
    const gameId = value.context.gameId;
    const gameTitle = value.context.gameTitle;
    if ((gameId !== undefined && (typeof gameId !== 'string' || !UUID_RE.test(gameId))) ||
      (gameTitle !== undefined && (typeof gameTitle !== 'string' || gameTitle.length > 200))) return null;
    // Never accept client-supplied tutorPrompt: system instructions must come
    // from the database via gameId so anonymous callers cannot override Ellis.
    context = {
      context: history as ChatContext['context'],
      lessonInfo: value.context.lessonInfo,
      ...(typeof gameId === 'string' ? { gameId } : {}),
      ...(typeof gameTitle === 'string' ? { gameTitle } : {}),
    };
  }
  return { message, image, context, deviceId };
}

export async function POST(request: Request) {
  try {
    if (!validOrigin(request)) return fail('FORBIDDEN', 403);
    if (!process.env.GEMINI_API_KEY) return fail('AI_NOT_CONFIGURED', 503);
    if (!withinIpLimit(request)) return fail('RATE_LIMITED', 429);
    const payload = parsePayload(await readBoundedJson(request));
    if (!payload) return fail('INVALID_INPUT', 400);
    if (!withinDeviceLimit(payload.deviceId)) return fail('RATE_LIMITED', 429);
    // Durable, cross-instance daily cap - the in-memory burst limits above
    // only guards against a fast burst and resets on every deploy/restart.
    // Skipped entirely for an admin testing/demoing here logged into the
    // main app in the same browser - see isAdminRequest.
    if (!(await isAdminRequest())) {
      const quota = await supabase.rpc('claim_game_chat_message', { p_device_id: payload.deviceId });
      if (quota.error) return fail('QUOTA_NOT_CONFIGURED', 503);
      if (quota.data !== 'OK') {
        return fail(quota.data === 'DAILY_LIMIT' ? 'DAILY_LIMIT' : 'QUOTA_NOT_CONFIGURED', quota.data === 'DAILY_LIMIT' ? 429 : 503);
      }
    }
    let resolvedContext = payload.context;
    if (resolvedContext?.gameId) {
      const tutorPrompt = await resolveTrustedTutorPrompt(resolvedContext.gameId);
      if (tutorPrompt) {
        resolvedContext = { ...resolvedContext, tutorPrompt };
      }
    }
    const response = await getChatResponse(payload.message, resolvedContext, payload.image);
    return NextResponse.json({ response }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') return fail('PAYLOAD_TOO_LARGE', 413);
    if (error instanceof Error && error.message === 'INVALID_INPUT') return fail('INVALID_INPUT', 400);
    console.error('Error in /api/chat:', error);
    return fail('AI_FAILED', 502);
  }
}
