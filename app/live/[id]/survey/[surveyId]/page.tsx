'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { LiveHeader, LivePageState } from '@/components/live/LiveSessionUI';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { supabase } from '@/lib/supabase';
import { liveSurveySchema, maxSurveyAnswerLength, surveyOptions, type LiveSurveyAnswer, type LiveSurveyDraft } from '@/lib/live-survey';
import styles from './survey.module.css';

function splitScalePrompt(prompt: string) {
  const match = prompt.match(/^([\s\S]+?)\s*[（(]\s*1\s*[:：]\s*([^，,（）()]+?)\s*[，,]\s*5\s*[:：]\s*([^（）()]+?)\s*[）)]$/);
  if (!match) return { text: prompt };
  return { text: match[1].trim(), low: match[2].trim(), high: match[3].trim() };
}

function hasAnswer(answer: LiveSurveyAnswer) {
  if (Array.isArray(answer)) return answer.length > 0;
  if (typeof answer === 'string') return Boolean(answer.trim());
  return answer !== null;
}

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

  const returnToClass = (
    <Button asChild variant="outline" className={styles.back}>
      <Link href={classPath}>
        <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
        {zh ? '返回課堂' : 'Back to class'}
      </Link>
    </Button>
  );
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

  const requiredCount = survey.questions.filter(question => question.required).length;
  const answeredRequired = survey.questions.filter((question, index) => question.required && hasAnswer(answers[index])).length;
  const progressLabel = zh ? '已填必答題' : 'Required questions answered';

  return (
    <div className={styles.page}>
      <LiveHeader />
      <main className={styles.content}>
        <header className={styles.intro}>
          <h1 className={styles.title}>{survey.title}</h1>
          <p className={styles.privacy}><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            {zh ? '匿名作答，回覆提供給授課老師。' : 'Responses are anonymous and shared with your teacher.'}
          </p>
          {requiredCount > 0 && (
            <div className={styles.progress}>
              <div className="flex items-center justify-between gap-2">
                <span>{progressLabel}</span>
                <span className="tabular-nums">{answeredRequired} / {requiredCount}</span>
              </div>
              <progress className={styles.progressBar} aria-label={progressLabel} max={requiredCount} value={answeredRequired} />
            </div>
          )}
        </header>
        <form onSubmit={submit} noValidate>
          <fieldset className={styles.questions} disabled={submitting}>
            {survey.questions.map((question, index) => {
              const scale = question.kind === 'scale';
              const prompt = scale ? splitScalePrompt(question.prompt) : { text: question.prompt };
              const endpointId = prompt.low && prompt.high ? 'survey-scale-key-' + index : undefined;
              const current = answers[index];
              const multiple = question.kind === 'multiple';
              const choices = Array.isArray(current) ? current : [];

              return (
                <div className={styles.card} key={index}>
                  <fieldset tabIndex={-1} id={'survey-answer-' + index} className={styles.question} aria-describedby={endpointId}>
                    <legend className={styles.legend}>
                      <span className={styles.number}>{index + 1}</span>
                      <span className={styles.prompt}>{prompt.text}</span>
                      <span className={question.required ? styles.required : styles.optional}>
                        {question.required ? (zh ? '必答' : 'Required') : (zh ? '選填' : 'Optional')}
                      </span>
                    </legend>
                    {question.kind === 'text' ? (
                      <Textarea
                        className={styles.writing}
                        aria-label={question.prompt}
                        aria-required={question.required}
                        maxLength={maxSurveyAnswerLength}
                        placeholder={zh ? '在這裡輸入你的回覆…' : 'Write your response…'}
                        value={String(current ?? '')}
                        onChange={event => choose(index, event.target.value)}
                      />
                    ) : (
                      <div className={scale ? styles.scale : styles.choices}>
                        {surveyOptions(question).map((option, n) => {
                          const checked = multiple ? choices.includes(n) : current === n;
                          return (
                            <label className={scale ? styles.score : styles.choice} key={n}>
                              <input className={scale ? 'sr-only' : undefined} type={multiple ? 'checkbox' : 'radio'}
                                name={'survey-q-' + index} checked={checked}
                                onChange={() => choose(index, multiple ? (checked ? choices.filter(value => value !== n) : [...choices, n]) : n)} />
                              <span>{option}</span>
                              {scale && <Check aria-hidden="true" className={styles.scoreCheck} />}
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {endpointId && <div id={endpointId} className={styles.endpoints}>
                      <span>1 · {prompt.low}</span><span>5 · {prompt.high}</span>
                    </div>}
                  </fieldset>
                </div>
              );
            })}
            <footer className={styles.actions}>
              {error && <p role="alert" className={styles.error}>{error}</p>}
              {returnToClass}
              <Button type="submit" className={styles.send}>
                {submitting ? (zh ? '送出中…' : 'Submitting…') : (zh ? '送出回覆' : 'Submit response')}
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
            </footer>
          </fieldset>
        </form>
      </main>
    </div>
  );
}
