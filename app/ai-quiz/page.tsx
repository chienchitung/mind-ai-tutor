'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { Sparkles, Loader2, Lightbulb, Search, Trash2, Share2, Link as LinkIcon, Plus, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/layout/PageHeader";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { useTranslation } from "@/lib/translations";
import { AiQuotaError, throwForAiQuotaError } from "@/lib/ai-quota-errors";
import { quizPayloadSchema, parseSavedQuiz, type Quiz, type QuizAttempt } from '@/lib/quiz';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { QuizCreator } from "./components/QuizCreator";

const QuizResults = dynamic(
  () => import("./components/QuizResults").then((m) => m.QuizResults),
  { ssr: false }
);

// Main AIQuizPage component
export default function AIQuizPage() {
  const [currentQuiz, setCurrentQuiz] = useState<Quiz | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [inputContent, setInputContent] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]); // New state for files in parent
  const [questionType, setQuestionType] = useState("multiple-choice");
  const [numQuestions, setNumQuestions] = useState("10");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [outputLanguage, setOutputLanguage] = useState("English");
  const [level, setLevel] = useState("intermediate");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();
  const { language } = useLanguage();
  const { t } = useTranslation(language);

  const [isLibraryLoading, setIsLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [quizSearch, setQuizSearch] = useState('');
  const [quizFilter, setQuizFilter] = useState<'all' | 'saved' | 'draft'>('all');
  const [quizSort, setQuizSort] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [quizToDelete, setQuizToDelete] = useState<Quiz | null>(null);
  const [isDeletingQuiz, setIsDeletingQuiz] = useState(false);
  const [sharePending, setSharePending] = useState<string | null>(null);
  const [attemptsQuizId, setAttemptsQuizId] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<QuizAttempt[] | null>(null);
  const [isAttemptsLoading, setIsAttemptsLoading] = useState(false);
  const [attemptsError, setAttemptsError] = useState('');
  const saveInFlight = useRef(false);
  useUnsavedChanges(!currentQuiz && quizzes.some(quiz => !quiz.persisted), isGenerating);

  const storageError = useCallback((code: string) => {
    if (code === 'QUIZ_STORAGE_NOT_READY') return language === 'zh-TW' ? '測驗儲存尚未啟用，請先在 Supabase 執行 add_ai_quizzes.sql。' : 'Quiz storage is not ready. Run add_ai_quizzes.sql in Supabase first.';
    if (code === 'UNAUTHORIZED') return language === 'zh-TW' ? '登入已失效，請重新登入。' : 'Your session has expired. Please sign in again.';
    if (code === 'INVALID_QUIZ') return language === 'zh-TW' ? '請確認每題都有題目、選項內容及正確答案，再重新儲存。' : 'Check every question, option and correct answer before saving.';
    return language === 'zh-TW' ? '無法連線至測驗儲存服務，請稍後重試。' : 'Unable to reach quiz storage. Please try again.';
  }, [language]);

  const loadSavedQuizzes = useCallback(async () => {
    setIsLibraryLoading(true);
    setLibraryError(null);
    try {
      const response = await fetch('/api/quizzes', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'QUIZ_STORAGE_ERROR');
      const saved = data.map(parseSavedQuiz) as Quiz[];
      setQuizzes(previous => [...previous, ...saved.filter(quiz => !previous.some(existing => existing.id === quiz.id))]);
    } catch (error) {
      setLibraryError(storageError(error instanceof Error ? error.message : 'QUIZ_STORAGE_ERROR'));
    } finally { setIsLibraryLoading(false); }
  }, [storageError]);

  useEffect(() => { void loadSavedQuizzes(); }, [loadSavedQuizzes]);

  const MAX_FILE_SIZE_MB = 25; // Changed from 5 to 25
  const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

  const readFileAsText = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => resolve(event.target?.result as string);
      reader.onerror = (error) => reject(error);
      reader.readAsText(file);
    });
  };

  const extractTextFromDocx = async (file: File): Promise<string> => {
    const arrayBuffer = await file.arrayBuffer();
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  };

  const extractTextFromPdf = async (file: File): Promise<string> => {
    if (typeof window === 'undefined') {
      throw new Error('PDF extraction only supported in browser');
    }
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    // Set workerSrc if not already set
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    }
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let textContent = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const text = await page.getTextContent();
      textContent += text.items.map((s: any) => s.str).join(" \n");
    }
    return textContent;
  };

  // 圖片 OCR 文字擷取
  const extractTextFromImage = async (file: File): Promise<string> => {
    if (typeof window === 'undefined') {
      throw new Error('Image OCR only supported in browser');
    }
    const Tesseract = await import('tesseract.js');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const { data: { text } } = await Tesseract.recognize(event.target?.result as string, 'eng+chi_tra');
          resolve(text);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(file);
    });
  };

  const processFiles = async (files: File[]): Promise<string> => {
    let allExtractedText = "";
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
      toast({
          title: t('error'),
          description: t('file_too_large', { fileName: file.name, maxSize: MAX_FILE_SIZE_MB.toString() }),
          variant: "destructive",
        });
        continue; // Skip this file
      }

      try {
        if (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
          allExtractedText += `\n\n--- Content from ${file.name} ---\n${await extractTextFromDocx(file)}`;
        } else if (file.type === "application/pdf") {
          allExtractedText += `\n\n--- Content from ${file.name} ---\n${await extractTextFromPdf(file)}`;
        } else if (file.type.startsWith("text/")) {
          allExtractedText += `\n\n--- Content from ${file.name} ---\n${await readFileAsText(file)}`;
        } else if (file.type.startsWith("image/")) {
          // OCR 圖片內容
          const ocrText = await extractTextFromImage(file);
          allExtractedText += `\n\n--- OCR from ${file.name} ---\n${ocrText}`;
        } else {
          toast({
            title: t('error'),
            description: t('file_type_not_supported', { fileName: file.name }),
            variant: "destructive",
          });
        }
      } catch (error) {
        console.error(`Error processing file ${file.name}:`, error);
        toast({
          title: t('error'),
          description: t('file_processing_error', { fileName: file.name }),
          variant: "destructive",
        });
      }
    }
    return allExtractedText;
  };

  const handleGenerateQuiz = async (files: File[]) => { // Updated to accept files
    let combinedContent = inputContent.trim();

    if (!combinedContent && files.length === 0) {
      toast({
        title: t("error"),
        description: t("please_enter_topic_or_file"),
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);

    if (files.length > 0) {
      toast({ title: t('info'), description: t('processing_uploaded_content'), duration: 2000 });
      const fileTexts = await processFiles(files);
      combinedContent += fileTexts; 
    }

    if (!combinedContent.trim()) {
       toast({
        title: t("error"),
        description: t("no_text_content_found"),
        variant: "destructive",
      });
      setIsGenerating(false);
      return;
    }

    try {
      // Call the server-side Gemini quiz generation endpoint
      const quizResponse = await fetch('/api/gemini/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: combinedContent, // Use combined content
          questionType,
          numQuestions,
          additionalInstructions,
          outputLanguage,
          level,
        }),
      });

      if (!quizResponse.ok) {
        await throwForAiQuotaError(quizResponse, language, 'Failed to generate quiz');
      }

      const generatedQuiz = await quizResponse.json();

      // Create a new quiz with the response data
      const newQuiz: Quiz = {
        id: crypto.randomUUID(),
        title: generatedQuiz.title || `Quiz on ${inputContent}`,
        questions: generatedQuiz.questions,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      setQuizzes(previous => [newQuiz, ...previous]);
      setCurrentQuiz(newQuiz);
      toast({
        title: t('success'),
        description: t('quiz_generated'),
      });
    } catch (error) {
      console.error("Quiz generation error:", error);
      toast({
        title: t('error'),
        description: error instanceof AiQuotaError ? error.message : t('error_generating_quiz'),
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveQuiz = async (draft: Quiz): Promise<boolean> => {
    if (saveInFlight.current) return false;
    const parsed = quizPayloadSchema.safeParse(draft);
    if (!parsed.success) {
      toast({ title: t('error'), description: storageError('INVALID_QUIZ'), variant: 'destructive' });
      return false;
    }
    saveInFlight.current = true;
    setIsSaving(true);
    try {
      const response = await fetch('/api/quizzes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'QUIZ_STORAGE_ERROR');
      const saved = parseSavedQuiz(data);
      setQuizzes(previous => [saved, ...previous.filter(quiz => quiz.id !== saved.id)]);
      setCurrentQuiz(saved);
      toast({ title: t('success'), description: t('quiz_saved') });
      return true;
    } catch (error) {
      toast({ title: t('error'), description: storageError(error instanceof Error ? error.message : 'QUIZ_STORAGE_ERROR'), variant: 'destructive' });
      return false;
    } finally {
      saveInFlight.current = false;
      setIsSaving(false);
    }
  };

  const handleDeleteQuiz = async () => {
    if (!quizToDelete || isDeletingQuiz) return;
    setIsDeletingQuiz(true);
    try {
      if (quizToDelete.persisted) {
        const response = await fetch(`/api/quizzes/${quizToDelete.id}`, { method: 'DELETE' });
        // 404 just means it's already gone server-side - the local removal below still applies.
        if (!response.ok && response.status !== 404) throw new Error('QUIZ_STORAGE_ERROR');
      }
      setQuizzes(previous => previous.filter(quiz => quiz.id !== quizToDelete.id));
      toast({ title: t('success'), description: t('quiz_deleted') });
      setQuizToDelete(null);
    } catch {
      toast({ title: t('error'), description: t('error_deleting_quiz'), variant: 'destructive' });
    } finally {
      setIsDeletingQuiz(false);
    }
  };

  const handleToggleShare = async (quiz: Quiz) => {
    if (!quiz.persisted || sharePending) return;
    setSharePending(quiz.id);
    try {
      const nextValue = !quiz.isPublic;
      const response = await fetch(`/api/quizzes/${quiz.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isPublic: nextValue }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error('QUIZ_STORAGE_ERROR');
      setQuizzes(previous => previous.map(item => item.id === quiz.id ? { ...item, isPublic: data.is_public } : item));
      toast({ title: t('success'), description: t(data.is_public ? 'quiz_share_enabled' : 'quiz_share_disabled') });
    } catch {
      toast({ title: t('error'), description: t('error_sharing_quiz'), variant: 'destructive' });
    } finally {
      setSharePending(null);
    }
  };

  const publicQuizUrl = (quizId: string) => typeof window === 'undefined' ? '' : `${window.location.origin}/quiz/${quizId}`;

  const handleCopyLink = async (quizId: string) => {
    try {
      await navigator.clipboard.writeText(publicQuizUrl(quizId));
      toast({ title: t('link_copied') });
    } catch {
      toast({ title: t('error'), description: t('error_sharing_quiz'), variant: 'destructive' });
    }
  };

  const handleOpenAttempts = async (quizId: string) => {
    setAttemptsQuizId(quizId);
    setAttempts(null);
    setAttemptsError('');
    setIsAttemptsLoading(true);
    try {
      const response = await fetch(`/api/quizzes/${quizId}/attempts`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error('QUIZ_STORAGE_ERROR');
      setAttempts(data);
    } catch {
      setAttemptsError(t('error_loading_attempts'));
    } finally {
      setIsAttemptsLoading(false);
    }
  };

  const attemptsQuiz = quizzes.find(quiz => quiz.id === attemptsQuizId) ?? null;

  const filteredQuizzes = useMemo(() => quizzes
    .filter((quiz) => quiz.title.toLowerCase().includes(quizSearch.trim().toLowerCase()))
    .filter((quiz) => quizFilter === 'all' || (quizFilter === 'saved' ? quiz.persisted : !quiz.persisted))
    .sort((a, b) => {
      if (quizSort === 'title') return a.title.localeCompare(b.title, language === 'zh-TW' ? 'zh-Hant' : 'en');
      const difference = (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
      return quizSort === 'oldest' ? difference : -difference;
    }), [language, quizFilter, quizSearch, quizzes, quizSort]);

  // If we're viewing a specific quiz
  if (currentQuiz) {
    return (
      <QuizResults
        key={currentQuiz.id}
        quiz={currentQuiz}
        onBack={() => setCurrentQuiz(null)}
        onSave={handleSaveQuiz}
        isSaving={isSaving}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader heading={t('ai_quiz_generator')} text={t('create_custom_quizzes')} />
      {libraryError && <div role="alert" className="app-panel flex flex-wrap items-center gap-3 border-destructive/30 p-4 text-sm">
        <p className="flex-1">{libraryError}</p>
        <Button variant="outline" size="sm" onClick={() => void loadSavedQuizzes()}>{language === 'zh-TW' ? '重試' : 'Retry'}</Button>
      </div>}
          {isGenerating && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="status" aria-live="polite">
              <div className="flex w-full max-w-md flex-col items-center rounded-2xl bg-card p-8 shadow-xl">
                <Loader2 className="h-12 w-12 text-indigo-600 animate-spin mb-4" />
                <h3 className="text-xl font-semibold mb-2">{t('generating')}</h3>
                <p className="text-gray-500 text-center mb-4">
                  {t('generating_description')}
                </p>
                <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                  <div className="bg-indigo-600 h-2 rounded-full animate-pulse" style={{ width: '90%' }}></div>
                </div>
                <p className="text-xs text-gray-400">{t('powered_by')}</p>
              </div>
            </div>
          )}
          
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div id="quiz-creator" className="min-w-0">
          <QuizCreator
            inputContent={inputContent}
            setInputContent={setInputContent}
            questionType={questionType}
            setQuestionType={setQuestionType}
            numQuestions={numQuestions}
            setNumQuestions={setNumQuestions}
            additionalInstructions={additionalInstructions}
            setAdditionalInstructions={setAdditionalInstructions}
            outputLanguage={outputLanguage}
            setOutputLanguage={setOutputLanguage}
            level={level}
            setLevel={setLevel}
            isGenerating={isGenerating}
            onGenerateQuiz={handleGenerateQuiz}
            selectedFiles={selectedFiles}
            setSelectedFiles={setSelectedFiles}
          />
          </div>

          <section className="app-panel min-w-0 space-y-4 p-4 xl:sticky xl:top-6" aria-labelledby="my-quizzes-title">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="my-quizzes-title" className="font-semibold">{language === 'zh-TW' ? '測驗資料庫' : 'Quiz library'}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{language === 'zh-TW' ? `共 ${quizzes.length} 份測驗` : `${quizzes.length} quizzes`}</p>
              </div>
              <Button asChild size="sm" className="xl:hidden"><a href="#quiz-creator"><Plus className="mr-1 h-4 w-4" />{language === 'zh-TW' ? '建立' : 'Create'}</a></Button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={quizSearch} onChange={(event) => setQuizSearch(event.target.value)} placeholder={t('quiz_search_placeholder')} aria-label={t('quiz_search_placeholder')} className="pl-9" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select value={quizFilter} onValueChange={(value) => setQuizFilter(value as typeof quizFilter)}>
                <SelectTrigger aria-label={language === 'zh-TW' ? '篩選測驗' : 'Filter quizzes'}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{language === 'zh-TW' ? '全部狀態' : 'All statuses'}</SelectItem>
                  <SelectItem value="saved">{language === 'zh-TW' ? '已儲存' : 'Saved'}</SelectItem>
                  <SelectItem value="draft">{language === 'zh-TW' ? '未儲存' : 'Unsaved'}</SelectItem>
                </SelectContent>
              </Select>
              <Select value={quizSort} onValueChange={(value) => setQuizSort(value as typeof quizSort)}>
                <SelectTrigger aria-label={language === 'zh-TW' ? '排序測驗' : 'Sort quizzes'}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">{language === 'zh-TW' ? '最新建立' : 'Newest'}</SelectItem>
                  <SelectItem value="oldest">{language === 'zh-TW' ? '最早建立' : 'Oldest'}</SelectItem>
                  <SelectItem value="title">{language === 'zh-TW' ? '依名稱' : 'By title'}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isLibraryLoading ? (
              <p role="status" className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{language === 'zh-TW' ? '正在載入已儲存測驗…' : 'Loading saved quizzes…'}</p>
            ) : quizzes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t('no_saved_quizzes_yet')}</p>
            ) : filteredQuizzes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t('no_quizzes_match_search')}</p>
            ) : (
              <div className="max-h-[620px] space-y-3 overflow-y-auto pr-1" aria-label={language === 'zh-TW' ? '測驗清單' : 'Quiz list'}>
                      {filteredQuizzes.map((quiz) => (
                        <div key={quiz.id} className="overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/30">
                          <button
                            type="button"
                            className="group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                            onClick={() => setCurrentQuiz(quiz)}
                          >
                            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-3.5 text-white">
                              <h3 className="line-clamp-2 font-semibold">{quiz.title}</h3>
                              <p className="text-sm text-white/80">{t('questions_count', { count: quiz.questions.length })} · {quiz.persisted ? (language === 'zh-TW' ? '已儲存' : 'Saved') : (language === 'zh-TW' ? '未儲存' : 'Unsaved')}</p>
                            </div>
                            <div className="flex items-center justify-between gap-3 p-3">
                              <p className="text-xs text-muted-foreground">
                                {t('created_on', { date: quiz.createdAt?.toLocaleDateString() || '-' })}
                              </p>
                              <span className="flex shrink-0 items-center text-sm font-medium text-primary transition-transform group-hover:translate-x-1">
                                {t('view_quiz')} <ArrowRight className="ml-1 h-4 w-4" />
                              </span>
                            </div>
                          </button>
                          <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border/70 px-2 py-1">
                            {quiz.persisted ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 text-muted-foreground"
                                onClick={() => void handleOpenAttempts(quiz.id)}
                              >
                                <Share2 className="h-3.5 w-3.5" />
                                {t('manage_sharing')}
                              </Button>
                            ) : <span />}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 text-muted-foreground hover:text-destructive"
                              onClick={() => setQuizToDelete(quiz)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {t('delete_quiz')}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
            )}
          </section>
          </div>

          <DeleteConfirmation
            name={quizToDelete?.title ?? null}
            busy={isDeletingQuiz}
            onCancel={() => { if (!isDeletingQuiz) setQuizToDelete(null); }}
            onConfirm={() => void handleDeleteQuiz()}
          />

          <Dialog open={attemptsQuizId !== null} onOpenChange={open => { if (!open) setAttemptsQuizId(null); }}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{t('manage_sharing')}</DialogTitle>
                <DialogDescription>{attemptsQuiz?.title}</DialogDescription>
              </DialogHeader>

              {attemptsQuiz && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant={attemptsQuiz.isPublic ? 'outline' : 'default'} size="sm" disabled={sharePending === attemptsQuiz.id} onClick={() => void handleToggleShare(attemptsQuiz)}>
                      {sharePending === attemptsQuiz.id ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Share2 className="mr-2 h-3.5 w-3.5" />}
                      {attemptsQuiz.isPublic ? t('unshare_quiz') : t('share_quiz')}
                    </Button>
                  </div>

                  {attemptsQuiz.isPublic && (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">{t('public_link_label')}</Label>
                      <div className="flex gap-2">
                        <Input readOnly value={publicQuizUrl(attemptsQuiz.id)} onFocus={event => event.target.select()} className="text-xs" />
                        <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyLink(attemptsQuiz.id)}>
                          <LinkIcon className="mr-2 h-3.5 w-3.5" />{t('copy_link')}
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">{t('quiz_attempts_title')}</h3>
                    {isAttemptsLoading && <p role="status" className="text-sm text-muted-foreground">{t('public_quiz_loading')}</p>}
                    {attemptsError && <p role="alert" className="text-sm text-destructive">{attemptsError}</p>}
                    {!isAttemptsLoading && !attemptsError && attempts?.length === 0 && (
                      <p className="text-sm text-muted-foreground">{t('no_attempts_yet')}</p>
                    )}
                    {!isAttemptsLoading && attempts && attempts.length > 0 && (
                      <div className="max-h-64 space-y-1 overflow-y-auto">
                        {attempts.map(attempt => (
                          <div key={attempt.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                            <div>
                              <p className="font-medium">{attempt.student_name}</p>
                              <p className="text-xs text-muted-foreground">{t('submitted_on', { date: new Date(attempt.submitted_at).toLocaleString() })}</p>
                            </div>
                            <span className="font-semibold text-primary">{t('attempt_score', { score: attempt.score, total: attempt.total })}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
    </div>
  );
}

