'use client';

import { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { PlusCircle, Book, Clock, Grid, List, Pencil, ExternalLink, Trash2, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { useTranslation } from '@/lib/translations';
import { EmptyState, PageLoader } from '@/components/ui/page-state';
import { DeleteConfirmation } from '@/components/ui/delete-confirmation';
import type { Lesson } from './types';

const LessonEditor = dynamic(() => import('./LessonEditor'), {
  ssr: false,
  loading: () => <PageLoader />,
});

// Simple UUID v4/standard validator (accepts hyphenated 36-char string)
function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

function getLevelColor(level: string) {
  switch (level.toLowerCase()) {
    case 'beginner':
      return 'bg-green-50 text-green-700 border-green-200';
    case 'intermediate':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'advanced':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    default:
      return 'bg-gray-50 text-gray-700 border-gray-200';
  }
}

export default function LessonsPage() {
  const [deleteTarget, setDeleteTarget] = useState<Lesson | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [lessonSearch, setLessonSearch] = useState('');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { language } = useLanguage();
  const { t } = useTranslation(language);

  const { data: lessons = [], isLoading } = useQuery<Lesson[]>({
    queryKey: ['lessons-list'],
    queryFn: async () => {
      try {
        const { supabase } = await import('@/lib/supabase');
        const supabaseWithTypes = supabase() as any;

        const { data, error } = await supabaseWithTypes
          .from('lessons')
          .select('*');

        if (error) throw error;
        if (!data || data.length === 0) return [];

        return data.map((lesson: any) => ({
          ...lesson,
          topics: Array.isArray(lesson.topics)
            ? lesson.topics
            : typeof lesson.topics === 'string'
              ? JSON.parse(lesson.topics || '[]')
              : [],
          duration: lesson.duration || 0,
          level: lesson.level || 'Beginner',
          genially_link: lesson.genially_link || '',
          teaching_content: lesson.teaching_content || '',
          practice_exercises: Array.isArray(lesson.practice_exercises)
            ? lesson.practice_exercises
            : typeof lesson.practice_exercises === 'string' && lesson.practice_exercises
              ? JSON.parse(lesson.practice_exercises)
              : [],
        })) as Lesson[];
      } catch (error) {
        toast({
          title: t('lesson_error'),
          description: t('lesson_error_fetch'),
          variant: 'destructive',
        });
        console.error('Error fetching lessons:', error);
        return [];
      }
    },
  });

  const setLessons = (updater: Lesson[] | ((prev: Lesson[]) => Lesson[])) => {
    queryClient.setQueryData<Lesson[]>(['lessons-list'], (prev) => {
      const current = prev ?? [];
      return typeof updater === 'function' ? updater(current) : updater;
    });
  };

  const translatedLevels = useMemo(() => ({
    beginner: t('beginner'),
    intermediate: t('intermediate'),
    advanced: t('advanced'),
  }), [t]);

  function translateLevel(level: string) {
    const lowerLevel = level.toLowerCase();
    return lowerLevel === 'beginner' ? translatedLevels.beginner
      : lowerLevel === 'intermediate' ? translatedLevels.intermediate
        : lowerLevel === 'advanced' ? translatedLevels.advanced
          : level;
  }

  const deleteLesson = async (lessonId: string) => {
    if (isDeleting) return;
    try {
      setIsDeleting(true);

      const { supabase } = await import('@/lib/supabase');
      const supabaseClient = supabase();
      const supabaseWithTypes = supabaseClient as any;

      // Never guess a destructive target using non-unique titles.
      if (!isUuid(lessonId)) throw new Error('Invalid lesson ID; refresh the list before deleting.');

      const { error } = await supabaseWithTypes
        .from('lessons')
        .delete()
        .eq('id', lessonId);

      if (error) {
        throw new Error(error.message || JSON.stringify(error));
      }

      setLessons(lessons.filter(lesson => lesson.id !== lessonId));
      setDeleteTarget(null);

      toast({
        title: t('lesson_deleted'),
        description: t('lesson_delete_success'),
      });
    } catch (error: any) {
      toast({
        title: t('lesson_error_delete'),
        description: (error && (error.message || error.hint || error.details)) || t('lesson_error_delete_msg'),
        variant: 'destructive',
      });
      try {
        console.error('Error deleting lesson:', error?.message || error, error);
      } catch {
        console.error('Error deleting lesson (stringified):', String(error));
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const normalizedLessonSearch = lessonSearch.trim().toLowerCase();
  const visibleLessons = lessons.filter((lesson) =>
    !normalizedLessonSearch
    || lesson.title.toLowerCase().includes(normalizedLessonSearch)
    || lesson.description?.toLowerCase().includes(normalizedLessonSearch)
    || lesson.topics?.some((topic) => topic.toLowerCase().includes(normalizedLessonSearch))
  );

  return (
    <div className="space-y-6">
      <DeleteConfirmation name={deleteTarget?.title ?? null} busy={isDeleting} onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget) void deleteLesson(deleteTarget.id); }} />
      <PageHeader
        heading={t('lessons')}
        text={t('manage_lessons')}
        actions={
          <div className="flex space-x-2">
            <div className="bg-muted rounded-md p-1 flex">
              <Button
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="sm"
                className="h-8 px-2.5"
                onClick={() => setViewMode('grid')}
              >
                <Grid className="h-4 w-4" />
                <span className="sr-only">{t('grid_view')}</span>
              </Button>
              <Button
                variant={viewMode === 'list' ? 'default' : 'ghost'}
                size="sm"
                className="h-8 px-2.5"
                onClick={() => setViewMode('list')}
              >
                <List className="h-4 w-4" />
                <span className="sr-only">{t('list_view')}</span>
              </Button>
            </div>
            {!showEditForm && (
              <Button
                onClick={() => {
                  setEditingLesson(null);
                  setShowEditForm(true);
                }}
              >
                <PlusCircle className="mr-2 h-4 w-4" />
                {t('create_lesson')}
              </Button>
            )}
          </div>
        }
      />

      {!showEditForm && !isLoading && (
        <div className="app-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={lessonSearch}
              onChange={(event) => setLessonSearch(event.target.value)}
              placeholder={language === 'zh-TW' ? '搜尋課程、摘要或主題' : 'Search lessons, summaries or topics'}
              className="pl-9"
            />
          </div>
          <span className="text-sm text-muted-foreground">
            {language === 'zh-TW' ? `顯示 ${visibleLessons.length} / ${lessons.length} 堂課程` : `Showing ${visibleLessons.length} of ${lessons.length} lessons`}
          </span>
        </div>
      )}

      {isLoading ? (
        <PageLoader />
      ) : (
        <div className="content-transition">
          {showEditForm ? (
            <LessonEditor
              editingLesson={editingLesson}
              onSaved={(savedLesson, isNew) => {
                setLessons((prev) =>
                  isNew
                    ? [...prev, savedLesson]
                    : prev.map((lesson) => (lesson.id === savedLesson.id ? savedLesson : lesson)),
                );
                setShowEditForm(false);
                setEditingLesson(null);
              }}
              onClose={() => {
                setShowEditForm(false);
                setEditingLesson(null);
              }}
            />
          ) : (
            <div>
              {visibleLessons.length === 0 && (
                <EmptyState
                  title={lessons.length === 0
                    ? (language === 'zh-TW' ? '尚未建立課程' : 'No lessons yet')
                    : t('no_results_found')}
                  description={lessons.length === 0
                    ? (language === 'zh-TW' ? '建立第一堂課程，開始安排教學內容與練習。' : 'Create your first lesson to start organizing content and exercises.')
                    : (language === 'zh-TW' ? '請調整搜尋關鍵字後再試一次。' : 'Adjust your search and try again.')}
                  icon={Book}
                  action={lessons.length > 0 ? (
                    <Button variant="outline" onClick={() => setLessonSearch('')}>{language === 'zh-TW' ? '清除搜尋' : 'Clear search'}</Button>
                  ) : undefined}
                />
              )}
              {/* Grid View */}
              {visibleLessons.length > 0 && viewMode === 'grid' && (
                <div className="grid min-h-[60vh] gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visibleLessons.map((lesson) => (
                    <Card key={lesson.id} className="flex min-h-[15rem] h-full flex-col shadow-none transition-colors hover:border-foreground/25">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-xl">{lesson.title}</CardTitle>
                        <CardDescription className="line-clamp-2">
                          {lesson.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex-grow">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                          <Clock className="h-4 w-4" />
                          <span>{lesson.duration}{t('minutes')}</span>
                        </div>
                        <div className="flex flex-wrap gap-2 mb-4">
                          {Array.isArray(lesson.topics) ? lesson.topics.map((topic) => (
                            <Badge key={topic} variant="outline" className="bg-muted/50">
                              {topic}
                            </Badge>
                          )) : null}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline" className={getLevelColor(lesson.level)}>{translateLevel(lesson.level)}</Badge>
                        </div>
                        {lesson.genially_link && (
                          <div className="mt-3 text-sm text-blue-600">
                            <a href={lesson.genially_link} target="_blank" rel="noopener noreferrer" className="flex items-center hover:underline">
                              <ExternalLink className="h-3 w-3 mr-1" />
                              {t('view_presentation')}
                            </a>
                          </div>
                        )}
                      </CardContent>
                      <CardFooter className="bg-muted/50 pt-3 mt-auto">
                        <div className="flex w-full justify-between">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteTarget(lesson)}
                          >
                            <Trash2 className="h-4 w-4 mr-1" />
                            {t('delete')}
                          </Button>
                          <div className="flex space-x-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingLesson(lesson);
                                setShowEditForm(true);
                              }}
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              {t('edit')}
                            </Button>
                          </div>
                        </div>
                      </CardFooter>
                    </Card>
                  ))}
                </div>
              )}

              {/* List View */}
              {visibleLessons.length > 0 && viewMode === 'list' && (
                <div className="min-h-[60vh] space-y-3">
                  {visibleLessons.map((lesson) => (
                    <Card key={lesson.id} className="min-h-[6rem] shadow-none transition-colors hover:border-foreground/25">
                      <div className="p-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-medium mr-2">{lesson.title}</h3>
                              <Badge variant="outline" className={getLevelColor(lesson.level)}>
                                {translateLevel(lesson.level)}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground line-clamp-2">
                              {lesson.description}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <div className="flex items-center text-sm text-muted-foreground">
                              <Clock className="h-4 w-4 mr-1" />
                              <span>{lesson.duration}{t('minutes')}</span>
                            </div>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingLesson(lesson);
                                setShowEditForm(true);
                              }}
                            >
                              <Pencil className="h-4 w-4 mr-1" />
                              {t('edit')}
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-destructive/10"
                              onClick={() => setDeleteTarget(lesson)}
                            >
                              <Trash2 className="h-4 w-4 mr-1" />
                              {t('delete')}
                            </Button>
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
