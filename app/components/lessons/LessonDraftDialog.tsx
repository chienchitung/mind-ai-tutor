'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { FileText, Loader2, Wand2 } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { useLanguage } from '@/app/contexts/LanguageContext';
import MarkdownRenderer from '@/app/components/ui/MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AiQuotaError, throwForAiQuotaError } from '@/lib/ai-quota-errors';
import { lessonDraftLimits, lessonDraftSchema, type LessonDraft, type LessonDraftRequest } from '@/lib/lesson-draft';
import { extractLessonPdfPages, openLessonPdf } from '@/lib/lesson-draft-pdf';

type DraftMode = LessonDraftRequest['source']['kind'];
type DraftSettings = Pick<LessonDraftRequest, 'title' | 'level' | 'challengeType'>;

interface DraftInputs {
  settings: DraftSettings;
  hasMaterial: boolean;
  hasExercise: boolean;
}

export function LessonDraftDialog({ getInputs, onApply, disabled }: {
  getInputs: () => DraftInputs;
  onApply: (draft: LessonDraft) => void;
  disabled: boolean;
}) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const [selection, setSelection] = useState<(DraftInputs & { mode: DraftMode }) | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => setSelection(null);
  const editTitle = selection?.mode === 'pdf' ? (zh ? '從 PDF 建立教材' : 'Draft from a PDF') : (zh ? 'AI 起草教材' : 'Draft with AI');
  const open = (button: HTMLButtonElement, mode: DraftMode) => {
    opener.current = button;
    setSelection({ ...getInputs(), mode });
  };

  return (
    <Dialog open={selection !== null} onOpenChange={isOpen => { if (!isOpen) close(); }}>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={event => open(event.currentTarget, 'notes')}>
          <Wand2 className="mr-1.5 h-4 w-4" aria-hidden="true" />{zh ? 'AI 起草' : 'Draft with AI'}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={event => open(event.currentTarget, 'pdf')}>
          <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" />{zh ? '從 PDF 建立' : 'Draft from PDF'}
        </Button>
      </div>
      <DialogContent className="flex max-h-[88dvh] w-[94vw] max-w-2xl flex-col overflow-y-auto rounded-xl"
        onCloseAutoFocus={event => { event.preventDefault(); opener.current?.focus({ preventScroll: true }); }}>
        <DialogHeader className="pr-5">
          <DialogTitle>{editTitle}</DialogTitle>
          <DialogDescription>
            {zh ? '先預覽 AI 生成的教材與挑戰題，再決定是否套用。' : 'Review the material and challenge before applying the draft.'}
          </DialogDescription>
        </DialogHeader>
        {selection && <DraftForm {...selection} onApply={onApply} onClose={close} />}
      </DialogContent>
    </Dialog>
  );
}

function DraftForm({ mode, settings, hasMaterial, hasExercise, onApply, onClose }: DraftInputs & {
  mode: DraftMode;
  onApply: (draft: LessonDraft) => void;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const id = useId();
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [startPage, setStartPage] = useState('1');
  const [endPage, setEndPage] = useState('1');
  const [draft, setDraft] = useState<LessonDraft | null>(null);
  const [error, setError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const pendingRequest = useRef<AbortController | null>(null);
  const fromPdf = mode === 'pdf';
  const discussion = settings.challengeType === 'discussion';

  useEffect(() => () => pendingRequest.current?.abort(), []);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let dispose: (() => Promise<void>) | undefined;
    void openLessonPdf(file).then(({ pdf: document, destroy }) => {
      if (cancelled) {
        void destroy();
        return;
      }
      dispose = destroy;
      setStartPage('1');
      setEndPage(String(Math.min(document.numPages, lessonDraftLimits.pages)));
      setPdf(document);
    }).catch(() => {
      if (!cancelled) setError(zh ? '無法開啟這份 PDF。請選擇可正常開啟且未加密的檔案。' : 'Choose a readable PDF without password protection.');
    });
    return () => { cancelled = true; void dispose?.(); };
  }, [file, zh]);

  function choosePdf(selected: File | null) {
    setPdf(null);
    setFile(null);
    setError('');
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setError(zh ? '請選擇 PDF 檔案。' : 'Choose a PDF file.');
    } else if (selected.size > lessonDraftLimits.pdfBytes) {
      setError(zh ? '請選擇不超過 20 MB 的 PDF。' : 'Choose a PDF no larger than 20 MB.');
    } else {
      setFile(selected);
    }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (pendingRequest.current || (fromPdf ? !pdf : !notes.trim())) return;
    const first = Number(startPage);
    const last = Number(endPage);
    if (pdf && (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first
      || last > pdf.numPages || last - first + 1 > lessonDraftLimits.pages)) {
      setError(zh ? '請選擇有效的起訖頁碼，每次最多 12 頁。' : 'Choose a valid range of up to 12 pages.');
      return;
    }

    const request = new AbortController();
    pendingRequest.current = request;
    setIsGenerating(true);
    setError('');
    try {
      const source: LessonDraftRequest['source'] = pdf
        ? { kind: 'pdf', pages: await extractLessonPdfPages(pdf, first, last, request.signal) }
        : { kind: 'notes', notes: notes.trim() };
      request.signal.throwIfAborted();
      const response = await fetch('/api/gemini/lesson-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: request.signal,
        body: JSON.stringify({ ...settings, title: settings.title.slice(0, 200), level: settings.level.slice(0, 100), language, source }),
      });
      if (!response.ok) await throwForAiQuotaError(response, language, zh
        ? '目前無法生成草稿，請稍後再試。'
        : 'The draft could not be generated. Try again shortly.');
      const result = lessonDraftSchema.safeParse(await response.json());
      if (!result.success) throw new Error(zh ? '草稿內容不完整，請重新生成。' : 'The draft is incomplete. Generate it again.');
      setDraft(result.data);
    } catch (cause) {
      if (request.signal.aborted) return;
      const failed = zh ? '無法完成草稿，請重新選取來源後再試。' : 'Could not create the draft. Check the source and try again.';
      if (cause instanceof AiQuotaError) setError(cause.message);
      else if (cause instanceof Error && cause.message === 'PDF_PAGE_IMAGE_TOO_LARGE') {
        setError(zh ? '部分頁面圖像太大，請降低 PDF 解析度後再試。' : 'Some page images are too large. Try a lower-resolution PDF.');
      } else setError(failed);
    } finally {
      pendingRequest.current = null;
      if (!request.signal.aborted) setIsGenerating(false);
    }
  }

  if (draft) {
    return (
      <div className="min-w-0 space-y-4">
        <div className="rounded-xl border bg-muted/30 p-4">
          <h3 className="break-words font-semibold">{draft.title}</h3>
          <p className="mt-2 break-words text-sm text-muted-foreground">{draft.cardDescription}</p>
          <p className="mt-3 text-xs font-medium">{zh ? '學習目標' : 'Learning outcome'}</p>
          <p className="mt-1 break-words text-sm">{draft.learningObjective}</p>
        </div>
        {fromPdf && <p className="text-sm text-muted-foreground">{zh
          ? '請比對所選 PDF 頁面，確認掃描文字、圖表與數字。'
          : 'Verify scanned text, diagrams, and figures against the selected PDF pages.'}</p>}
        <div className="max-h-72 overflow-auto break-words rounded-xl border p-4 text-sm">
          <MarkdownRenderer content={draft.markdownContent} />
        </div>
        <div className="space-y-2 break-words rounded-xl border p-4 text-sm">
          <h3 className="font-semibold">{discussion ? (zh ? '開放討論題' : 'Discussion question') : (zh ? '標準作答題' : 'Standard challenge')}</h3>
          <p>{draft.practiceExercise.question}</p>
          {!discussion && <p><strong>{zh ? '答案' : 'Answer'}</strong> {draft.practiceExercise.answer}</p>}
          {draft.practiceExercise.explanation && <p><strong>{discussion ? (zh ? '討論參考' : 'Discussion notes') : (zh ? '解釋' : 'Explanation')}</strong> {draft.practiceExercise.explanation}</p>}
        </div>
        {hasExercise && <p className="text-sm text-muted-foreground">{zh ? '套用時會保留老師已填的挑戰題。' : 'Applying this draft keeps the challenge you already wrote.'}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setDraft(null)}>{zh ? '返回來源' : 'Back to source'}</Button>
          <Button type="button" onClick={() => { onApply(draft); onClose(); }}>
            {hasMaterial ? (zh ? '套用並替換教材' : 'Apply and replace material') : (zh ? '套用草稿' : 'Apply draft')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form className="min-w-0 space-y-4" onSubmit={generate} noValidate>
      <fieldset className="min-w-0 space-y-4" disabled={isGenerating}>
        {fromPdf ? (
          <div className="space-y-3">
            <label className="block text-sm font-medium" htmlFor={id + '-source'}>{zh ? '選擇 PDF' : 'Choose a PDF'}</label>
            <Input id={id + '-source'} type="file" accept=".pdf,application/pdf" onChange={event => choosePdf(event.target.files?.[0] ?? null)} />
            {file && !pdf && !error && <p role="status" className="text-sm text-muted-foreground">{zh ? '正在讀取 PDF…' : 'Opening PDF…'}</p>}
            {pdf && <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm font-medium">
                {zh ? '起始頁' : 'First page'}
                <Input type="number" inputMode="numeric" value={startPage} onChange={event => { setStartPage(event.target.value); setError(''); }} />
              </label>
              <label className="space-y-1 text-sm font-medium">
                {zh ? '結束頁' : 'Last page'}
                <Input type="number" inputMode="numeric" value={endPage} onChange={event => { setEndPage(event.target.value); setError(''); }} />
              </label>
            </div>}
            <p className="text-xs text-muted-foreground">{zh
              ? (pdf ? file?.name + '，共 ' + pdf.numPages + ' 頁。每次最多選 12 頁。' : '上限 20 MB，每次最多選 12 頁。')
              : (pdf ? file?.name + ' · ' + pdf.numPages + ' pages total. Select up to 12 per draft.' : 'Up to 20 MB and 12 selected pages per draft.')}</p>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor={id + '-source'}>{zh ? '課程主題或教材筆記' : 'Lesson topic or source notes'}</label>
            <Textarea id={id + '-source'} className="min-h-32" maxLength={lessonDraftLimits.notes} value={notes}
              onChange={event => { setNotes(event.target.value); setError(''); }}
              placeholder={zh ? '例如：用兩個社區防洪方案，練習比較成本、效益和風險。' : 'Example: Compare the costs, benefits, and risks of two flood prevention plans.'} />
          </div>
        )}
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">{zh
        ? (fromPdf ? '僅將所選頁面的文字及影像交由 AI 處理。每次生成使用 20 AI 點。' : '每次生成使用 20 AI 點。')
        : (fromPdf ? 'Only the selected page text and images are sent to AI. Uses 20 AI points per draft.' : 'Uses 20 AI points per draft.')}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>{zh ? '取消' : 'Cancel'}</Button>
        <Button type="submit" disabled={isGenerating || (fromPdf ? !pdf : !notes.trim())}>
          {isGenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {isGenerating ? (zh ? '正在生成…' : 'Generating…') : (zh ? '生成草稿' : 'Generate draft')}
        </Button>
      </div>
    </form>
  );
}
