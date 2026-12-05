'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import { surveyAnswerLabel, surveyOptions, type LiveSurvey, type LiveSurveyResponse } from '@/lib/live-survey';

export function LiveSurveyResults({ survey, zh }: { survey: LiveSurvey; zh: boolean }) {
  const [responses, setResponses] = useState<LiveSurveyResponse[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [exportError, setExportError] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    setStatus('loading');
    try {
      const loaded: LiveSurveyResponse[] = [];
      const client = supabase();
      for (;;) {
        let query = client.from('live_class_survey_responses')
          .select('id,answers,created_at').eq('survey_id', survey.id).order('id').limit(500);
        const previous = loaded.at(-1);
        if (previous) query = query.gt('id', previous.id);
        if (signal) query = query.abortSignal(signal);
        const { data, error } = await query;
        if (error) throw error;
        loaded.push(...data);
        if (data.length < 500) break;
      }
      if (signal?.aborted) return;
      setResponses(loaded);
      setStatus('ready');
    } catch {
      if (!signal?.aborted) setStatus('error');
    }
  }, [survey.id]);

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, [load]);

  async function exportResults() {
    setExportError(false);
    try {
      const { Workbook } = await import('exceljs');
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet(zh ? '問卷回覆' : 'Survey responses');
      sheet.addRow([zh ? '提交時間（台灣）' : 'Submitted (Taipei)', ...survey.questions.map(question => question.prompt)]);
      const date = new Intl.DateTimeFormat(zh ? 'zh-TW' : 'en', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Taipei' });
      for (const response of responses) {
        sheet.addRow([date.format(new Date(response.created_at)), ...survey.questions.map(
          (question, index) => surveyAnswerLabel(question, response.answers[index] ?? null),
        )]);
      }
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const link = document.createElement('a');
      link.href = url;
      link.download = survey.title + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError(true);
    }
  }

  return (
    <Card className="shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>{zh ? '回覆結果' : 'Responses'}</CardTitle>
          {status === 'ready' && <p className="mt-2 text-sm text-muted-foreground">
            {zh ? '共 ' + responses.length + ' 份回覆' : responses.length + ' responses'}
          </p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={status === 'loading'} onClick={() => void load()}>{zh ? '更新結果' : 'Refresh results'}</Button>
          <Button type="button" variant="outline" size="sm" disabled={status !== 'ready' || responses.length === 0}
            onClick={() => void exportResults()}>{zh ? '匯出 Excel' : 'Export Excel'}</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {exportError && <p role="alert" className="text-sm text-destructive">{zh ? '匯出失敗，請重試。' : 'Export failed. Try again.'}</p>}
        {status === 'loading' && <p role="status" className="text-sm text-muted-foreground">{zh ? '載入結果中…' : 'Loading results…'}</p>}
        {status === 'error' && <p role="alert" className="text-sm text-destructive">{zh ? '無法載入結果，請重新更新。' : 'Could not load results. Try refreshing.'}</p>}
        {status === 'ready' && (responses.length === 0
          ? <p className="text-sm text-muted-foreground">{zh ? '目前還沒有回覆。' : 'No responses yet.'}</p>
          : survey.questions.map((question, index) => {
            const answers = responses.flatMap(response => {
              const answer = response.answers[index];
              return answer == null ? [] : [{ id: response.id, answer }];
            });
            return <section key={index} className="space-y-3 rounded-xl border p-4">
              <div>
                <h3 className="break-words font-medium">{index + 1}. {question.prompt}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{zh ? answers.length + ' 人作答' : answers.length + ' answered'}</p>
              </div>
              {question.kind === 'text' ? (
                <ul className="max-h-72 divide-y overflow-auto text-sm">
                  {answers.map(({ id, answer }) => <li key={id} className="whitespace-pre-wrap break-words py-2">{String(answer)}</li>)}
                </ul>
              ) : (
                <ul className="space-y-2 text-sm">
                  {surveyOptions(question).map((label, optionIndex) => {
                    const count = answers.filter(({ answer }) =>
                      Array.isArray(answer) ? answer.includes(optionIndex) : answer === optionIndex).length;
                    return <li key={optionIndex} className="space-y-1">
                      <div className="flex justify-between gap-3"><span className="break-words">{label}</span><span className="tabular-nums">{count}</span></div>
                      <div aria-hidden="true" className="h-1.5 rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: (answers.length ? count / answers.length * 100 : 0) + '%' }} />
                      </div>
                    </li>;
                  })}
                </ul>
              )}
            </section>;
          }))}
      </CardContent>
    </Card>
  );
}
