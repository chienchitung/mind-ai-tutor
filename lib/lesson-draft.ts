import { z } from 'zod';
import { lessonChallengeTypes } from '@/game-engine/src/lib/lesson-presentation';

export const lessonDraftLimits = {
  notes: 20_000,
  pdfBytes: 20_000_000,
  pages: 12,
  pageText: 4_000,
  pageImage: 240_000,
  requestBytes: 3_200_000,
} as const;

const pdfPageSchema = z.object({
  page: z.number().int().positive(),
  text: z.string().max(lessonDraftLimits.pageText),
  jpeg: z.string().min(4).max(lessonDraftLimits.pageImage).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

export type LessonPdfPage = z.infer<typeof pdfPageSchema>;

export const lessonDraftRequestSchema = z.object({
  title: z.string().trim().max(200),
  level: z.string().trim().max(100),
  language: z.enum(['zh-TW', 'en']),
  challengeType: z.enum(lessonChallengeTypes),
  source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('notes'), notes: z.string().trim().min(1).max(lessonDraftLimits.notes) }),
    z.object({
      kind: z.literal('pdf'),
      pages: z.array(pdfPageSchema).min(1).max(lessonDraftLimits.pages)
        .refine(pages => pages.every((page, index) => index === 0 || page.page === pages[index - 1].page + 1)),
    }),
  ]),
});

export type LessonDraftRequest = z.infer<typeof lessonDraftRequestSchema>;

export const lessonDraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  cardDescription: z.string().trim().min(1).max(160),
  learningObjective: z.string().trim().min(1).max(200),
  markdownContent: z.string().trim().min(1).max(24_000),
  practiceExercise: z.object({
    question: z.string().trim().min(1).max(2_000),
    answer: z.string().trim().max(2_000),
    explanation: z.string().trim().max(4_000),
  }),
});

export type LessonDraft = z.infer<typeof lessonDraftSchema>;

const textField = { type: 'string' };
export const LESSON_DRAFT_JSON_SCHEMA = {
  type: 'object',
  required: ['title', 'cardDescription', 'learningObjective', 'markdownContent', 'practiceExercise'],
  properties: {
    title: textField,
    cardDescription: textField,
    learningObjective: textField,
    markdownContent: textField,
    practiceExercise: {
      type: 'object',
      required: ['question', 'answer', 'explanation'],
      properties: { question: textField, answer: textField, explanation: textField },
    },
  },
};
