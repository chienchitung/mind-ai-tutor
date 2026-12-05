'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { LiveHeader, LivePageState } from '@/components/live/LiveSessionUI';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { supabase } from '@/lib/supabase';
import { liveSurveySchema, maxSurveyAnswerLength, surveyOptions, type LiveSurveyAnswer, type LiveSurveyDraft } from '@/lib/live-survey';

function surveyParticipant(id: string) {
  const key = 'live-survey-participant:' + id;
  const stored = localStorage.getItem(key);
  if (stored) return stored;
  const fresh = crypto.randomUUID();
  localStorage.setItem(key, fresh);
  return fresh;
}

type Stage = 'loading' | 'ready' | 'unavailable' | 'sent' | 'failed';

export default function PublicLiveClassroomSurveyPage() {
  const { id: code, surveyId } = useParams<{ id: string; surveyId: string }>();
  return <SurveyForm key={code + '/' + surveyId} code={code} surveyId={surveyId} />;
}

function SurveyForm({ code, surveyId }: { code: string; surveyId: string }) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const [survey, setSurvey] = useState<LiveSurveyDraft | null>(null);
  const [stage, setStage] = useState<Stage>('loading');
  const [answers, setAnswers] = useState<LiveSurveyAnswer[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const idRef = useRef<string | null>(null);
  const receiptKey = 'live-survey-sent:' + surveyId;
  const classPath = '/live/' + code;

  useEffect(() => {
    const request = new AbortController();
    if (!/^\d{6}$/.test(code) || !/^[0-9a-f-]{36}$/i.test(surveyId)) {
      setStage('unavailable');
      return;
    }
    try {
      if (localStorage.getItem(receiptKey)) {
        setStage('sent');
        return;
      }
      idRef.current = surveyParticipant(surveyId);
    } catch {
      idRef.current = crypto.randomUUID();
    }
    void (async () => {
      try {
        const { data, error: loadError } = await supabase().rpc('get_public_live_class_survey', {
          p_code: code, p_survey_id: surveyId,
        }).abortSignal(request.signal);
        if (loadError) throw loadError;
        if (request.signal.aborted) return;
        if (!data?.length) {
          setStage('unavailable');
          return;
        }
        const parsed = liveSurveySchema.parse(data[0]);
        setSurvey(parsed);
        setAnswers(parsed.questions.map(() => null));
        setStage('ready');
      } catch {
        if (!request.signal.aborted) setStage('failed');
      }
    })();
    return () => request.abort();
  }, [code, surveyId, receiptKey]);

  function choose(index: number, answer: LiveSurveyAnswer) {
    setAnswers(current => current.map((item, i) => i === index ? answer : item));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!survey || submitting || !idRef.current) return;
    const normalized = answers.map(answer => typeof answer === 'string' ? (answer.trim() || null)
      : Array.isArray(answer) && answer.length === 0 ? null : answer);
    const missing = survey.questions.findIndex((question, index) => question.required && normalized[index] === null);
    if (missing >= 0 || normalized.every(answer => answer === null)) {
      setError(missing >= 0
        ? (zh ? '請回答所有必答題。' : 'Answer every required question.')
        : (zh ? '請至少回答一題。' : 'Answer at least one question.'));
      if (missing >= 0) document.getElementById('survey-answer-' + missing)?.focus();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const { data, error: submitError } = await supabase().rpc('submit_live_class_survey', {
        p_code: code, p_survey_id: surveyId, p_participant_id: idRef.current, p_answers: normalized,
      });
      if (submitError) throw submitError;
      if (data === 'CLOSED' || data === 'NOT_FOUND') {
        setError(zh ? '這份問卷已停止收件。' : 'This survey is no longer accepting responses.');
        return;
      }
      if (data !== 'OK') throw new Error('Could not submit survey');
      try { localStorage.setItem(receiptKey, '1'); } catch { /* The response is already saved. */ }
      setStage('sent');
    } catch {
      setError(zh ? '回覆未能送出，請重試。' : 'Could not submit your response. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const returnToClass = <Button asChild variant="outline"><Link href={classPath}>{zh ? '返回課堂' : 'Back to class'}</Link></Button>;
  if (stage === 'loading') return <LivePageState loading message={zh ? '載入問卷中…' : 'Loading survey…'} />;
  if (stage === 'sent') return <LivePageState message={zh ? '已收到你的回覆，謝謝！' : 'Your response was received. Thank you!'}>
    {returnToClass}
  </LivePageState>;
  if (stage !== 'ready' || !survey) return <LivePageState message={stage === 'failed'
    ? (zh ? '無法載入問卷，請重新整理。' : 'Could not load the survey. Reload to try again.')
    : (zh ? '這份問卷尚未開放或已停止收件。' : 'This survey is currently closed.')}>
    {stage === 'failed' && <Button onClick={() => window.location.reload()}>{zh ? '重新載入' : 'Reload'}</Button>}
    {returnToClass}
  </LivePageState>;

  return (
    <div className="min-h-screen bg-background">
      <LiveHeader />
      <main className="mx-auto max-w-xl space-y-5 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <h1 className="break-words text-2xl font-semibold">{survey.title}</h1>
          <p className="text-sm text-muted-foreground">{zh ? '匿名作答，回覆提供給授課老師。' : 'Responses are anonymous and shared with your teacher.'}</p>
        </div>
        <form onSubmit={submit} noValidate>
          <fieldset className="min-w-0 space-y-4" disabled={submitting}>
            {survey.questions.map((question, index) => (
              <fieldset tabIndex={-1} id={'survey-answer-' + index} key={index} className="min-w-0 space-y-2 rounded-xl border p-4 sm:p-5">
                <legend className="px-1 text-sm font-medium break-words">
                  {index + 1}. {question.prompt} {question.required && <span className="text-xs text-muted-foreground">{zh ? '（必答）' : '(Required)'}</span>}
                </legend>
                {question.kind === 'text' ? <Textarea aria-label={question.prompt} aria-required={question.required} maxLength={maxSurveyAnswerLength}
                  value={String(answers[index] ?? '')} onChange={event => choose(index, event.target.value)} />
                  : <div className={question.kind === 'scale' ? 'grid grid-cols-5 gap-2' : 'space-y-2'}>
                    {surveyOptions(question).map((option, n) => {
                      const multiple = question.kind === 'multiple';
                      const current = answers[index];
                      const choices = Array.isArray(current) ? current : [];
                      const checked = multiple ? choices.includes(n) : current === n;
                      return <label key={n} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-2 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent sm:px-3">
                        <input type={multiple ? 'checkbox' : 'radio'} name={'survey-q-' + index} checked={checked}
                          onChange={() => choose(index, multiple ? (checked ? choices.filter(value => value !== n) : [...choices, n]) : n)} />
                        <span className="break-words">{option}</span>
                      </label>;
                    })}
                  </div>}
              </fieldset>
            ))}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {returnToClass}
              <Button type="submit">{submitting ? (zh ? '送出中…' : 'Submitting…') : (zh ? '送出回覆' : 'Submit response')}</Button>
            </div>
          </fieldset>
        </form>
      </main>
    </div>
  );
}
