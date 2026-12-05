'use client';

import { useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import {
  emptySurveyQuestion, liveSurveySchema, liveSurveyQuestionKinds, maxSurveyOptions,
  maxSurveyQuestions, usesSurveyOptions, type LiveSurveyDraft, type LiveSurveyQuestion,
  type LiveSurveyQuestionKind,
} from '@/lib/live-survey';

export function LiveSurveyEditor({ initial, zh, busy, onSave, onCancel }: {
  initial: LiveSurveyDraft;
  zh: boolean;
  busy: boolean;
  onSave: (draft: LiveSurveyDraft) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const confirmLeave = useUnsavedChanges(draft !== initial, busy);
  const kindLabels = zh
    ? { single: '單選', multiple: '多選', scale: '1 至 5 分量表', text: '簡答' }
    : { single: 'Single choice', multiple: 'Multiple choice', scale: '1–5 scale', text: 'Short answer' };

  function update(index: number, change: Partial<LiveSurveyQuestion>) {
    setDraft(current => ({
      ...current,
      questions: current.questions.map((question, i) => i === index ? { ...question, ...change } : question),
    }));
  }

  function changeKind(index: number, kind: LiveSurveyQuestionKind) {
    const options = usesSurveyOptions(kind)
      ? (draft.questions[index].options.length ? draft.questions[index].options : ['', ''])
      : [];
    update(index, { kind, options });
  }

  return (
    <Card className="shadow-none">
      <CardHeader><CardTitle>{zh ? '編輯問卷草稿' : 'Edit survey draft'}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={event => {
          event.preventDefault();
          const result = liveSurveySchema.safeParse(draft);
          setInvalid(!result.success);
          if (result.success) onSave(result.data);
        }}>
          <fieldset className="min-w-0 space-y-5" disabled={busy}>
            <div className="space-y-2">
              <Label htmlFor={id + '-title'}>{zh ? '問卷名稱' : 'Survey title'}</Label>
              <Input id={id + '-title'} required maxLength={120} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
            </div>
            {draft.questions.map((question, index) => {
              const questionId = id + '-q-' + index;
              return (
                <fieldset key={index} className="min-w-0 space-y-3 rounded-xl border p-4">
                  <legend className="px-1 text-sm font-medium">{zh ? '第 ' + (index + 1) + ' 題' : 'Question ' + (index + 1)}</legend>
                  <Label htmlFor={questionId}>{zh ? '題目' : 'Prompt'}</Label>
                  <Input id={questionId} required maxLength={200} value={question.prompt} onChange={event => update(index, { prompt: event.target.value })} />
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm">
                      {zh ? '題型' : 'Question type'}
                      <select className="h-9 rounded-md border bg-background px-2" value={question.kind}
                        onChange={event => changeKind(index, event.target.value as LiveSurveyQuestionKind)}>
                        {liveSurveyQuestionKinds.map(kind => <option value={kind} key={kind}>{kindLabels[kind]}</option>)}
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={question.required} onChange={event => update(index, { required: event.target.checked })} />
                      {zh ? '必答' : 'Required'}
                    </label>
                    <Button type="button" variant="ghost" size="icon" className="ml-auto"
                      aria-label={zh ? '移除第 ' + (index + 1) + ' 題' : 'Remove question ' + (index + 1)}
                      disabled={draft.questions.length === 1}
                      onClick={() => setDraft({ ...draft, questions: draft.questions.filter((_, i) => i !== index) })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {usesSurveyOptions(question.kind) && <div className="space-y-2">
                    {question.options.map((option, optionIndex) => (
                      <div className="flex items-center gap-2" key={optionIndex}>
                        <Label className="shrink-0" htmlFor={questionId + '-option-' + optionIndex}>{zh ? '選項 ' : 'Option '}{optionIndex + 1}</Label>
                        <Input id={questionId + '-option-' + optionIndex} required maxLength={100} value={option}
                          onChange={event => update(index, { options: question.options.map((value, i) => i === optionIndex ? event.target.value : value) })} />
                        <Button type="button" variant="ghost" size="icon" className="shrink-0"
                          aria-label={zh ? '移除選項 ' + (optionIndex + 1) : 'Remove option ' + (optionIndex + 1)}
                          disabled={question.options.length <= 2}
                          onClick={() => update(index, { options: question.options.filter((_, i) => i !== optionIndex) })}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" disabled={question.options.length >= maxSurveyOptions}
                      onClick={() => update(index, { options: [...question.options, ''] })}>
                      <Plus className="mr-2 h-4 w-4" />{zh ? '新增選項' : 'Add option'}
                    </Button>
                  </div>}
                </fieldset>
              );
            })}
            {invalid && <p role="alert" className="text-sm text-destructive">
              {zh ? '請填寫問卷名稱和題目，並確認每個選項都有內容且不重複。' : 'Fill in the title and prompts and give each choice a unique label.'}
            </p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="button" variant="outline" size="sm" disabled={draft.questions.length >= maxSurveyQuestions}
                onClick={() => setDraft({ ...draft, questions: [...draft.questions, emptySurveyQuestion()] })}>
                <Plus className="mr-2 h-4 w-4" />{zh ? '新增題目' : 'Add question'}
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => { if (confirmLeave()) onCancel(); }}>{zh ? '取消' : 'Cancel'}</Button>
                <Button type="submit">{busy ? (zh ? '儲存中…' : 'Saving…') : (zh ? '儲存草稿' : 'Save draft')}</Button>
              </div>
            </div>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
