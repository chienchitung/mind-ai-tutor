import { NextResponse } from 'next/server';
import { generateLessonDraft } from '@/lib/gemini';
import { HttpInputError, readJsonWithLimit } from '@/lib/http-security';
import { lessonDraftLimits, lessonDraftRequestSchema } from '@/lib/lesson-draft';
import { aiFailure, authorizeTeacherAi, claimTeacherAi } from '../security';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const access = await authorizeTeacherAi(request);
    if (access.response) return access.response;

    const input = lessonDraftRequestSchema.safeParse(await readJsonWithLimit(request, lessonDraftLimits.requestBytes));
    if (!input.success) return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });

    const kind = input.data.source.kind === 'pdf' ? 'lesson_draft_pdf' : 'lesson_draft';
    const quotaResponse = await claimTeacherAi(access.client!, kind);
    if (quotaResponse) return quotaResponse;

    return NextResponse.json(await generateLessonDraft(input.data), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof HttpInputError) return NextResponse.json({ error: error.message }, { status: error.status });
    // Provider errors can include excerpts from the teacher's source document.
    return aiFailure(new Error('Could not generate lesson draft'));
  }
}
