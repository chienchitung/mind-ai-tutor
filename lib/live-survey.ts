import { z } from 'zod';

export const liveSurveyKinds = ['before', 'after', 'custom'] as const;
export const liveSurveyQuestionKinds = ['single', 'multiple', 'scale', 'text'] as const;
export const maxSurveyQuestions = 12;
export const maxSurveyOptions = 8;
export const maxSurveyAnswerLength = 1000;

const questionSchema = z.object({
  prompt: z.string().trim().min(1).max(200),
  kind: z.enum(liveSurveyQuestionKinds),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(100)).max(maxSurveyOptions),
}).refine(question => usesSurveyOptions(question.kind)
  ? question.options.length >= 2 && new Set(question.options).size === question.options.length
  : question.options.length === 0);

export const liveSurveySchema = z.object({
  title: z.string().trim().min(1).max(120),
  questions: z.array(questionSchema).min(1).max(maxSurveyQuestions),
});

export type LiveSurveyKind = (typeof liveSurveyKinds)[number];
export type LiveSurveyQuestionKind = (typeof liveSurveyQuestionKinds)[number];
export type LiveSurveyQuestion = z.infer<typeof questionSchema>;
export type LiveSurveyDraft = z.infer<typeof liveSurveySchema>;
export type LiveSurvey = LiveSurveyDraft & {
  id: string;
  kind: LiveSurveyKind;
  status: 'draft' | 'open' | 'closed';
};
export type LiveSurveyAnswer = string | number | number[] | null;
export interface LiveSurveyResponse {
  id: number;
  created_at: string;
  answers: LiveSurveyAnswer[];
}

export function usesSurveyOptions(kind: LiveSurveyQuestionKind) {
  return kind === 'single' || kind === 'multiple';
}

export function surveyOptions(question: LiveSurveyQuestion) {
  return question.kind === 'scale' ? ['1', '2', '3', '4', '5'] : question.options;
}

export function liveSurveyPath(code: string, surveyId: string) {
  return '/live/' + code + '/survey/' + surveyId;
}

export function emptySurveyQuestion(): LiveSurveyQuestion {
  return { prompt: '', kind: 'text', options: [], required: false };
}

export function liveSurveyTemplate(kind: LiveSurveyKind, zh: boolean): LiveSurveyDraft {
  if (kind === 'custom') return { title: '', questions: [emptySurveyQuestion()] };
  const before = kind === 'before';
  return {
    title: before ? (zh ? '課前了解' : 'Before class') : (zh ? '課後回饋' : 'After class'),
    questions: [
      {
        prompt: before
          ? (zh ? '你對今天的課程主題有多熟悉？（1：完全不熟悉，5：非常熟悉）' : 'How familiar are you with today’s topic? (1: Not familiar, 5: Very familiar)')
          : (zh ? '你有多大把握能自己應用今天學到的內容？（1：完全沒把握，5：非常有把握）' : 'How confident are you applying what you learned? (1: Not confident, 5: Very confident)'),
        kind: 'scale',
        required: true,
        options: [],
      },
      {
        ...emptySurveyQuestion(),
        prompt: before
          ? (zh ? '今天你最想學會什麼？' : 'What would you most like to learn today?')
          : (zh ? '哪個觀念或步驟還需要再說明？' : 'Which concept or step needs another explanation?'),
      },
    ],
  };
}

export function surveyAnswerLabel(question: LiveSurveyQuestion, answer: LiveSurveyAnswer) {
  if (answer === null) return '';
  if (typeof answer === 'string') return answer;
  const options = surveyOptions(question);
  return (Array.isArray(answer) ? answer : [answer]).map(index => options[index]).join('、');
}
