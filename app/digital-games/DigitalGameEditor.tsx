"use client";

import { useState, useEffect, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PlusCircle, Clock, Book, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { useTranslation } from "@/lib/translations";
import { LessonOrderManager, type LessonOverride } from "@/components/lessons/LessonOrderManager";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import {
  createMappingFromOrder,
  updateLessonOrderMapping,
} from "@/lib/lessonOrderUtils";
import { EditorWorkspace } from '@/components/layout/EditorWorkspace';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { GameCoverInput } from '@/components/GameCoverInput';
import { normalizeLessonOverrides, serializeLessonOverrides } from "@/lib/game-lesson-settings";
import { GAME_VISUAL_TEMPLATES, type GameVisualTemplate } from "@/game-engine/src/types/game";
import { coverErrorMessage } from '@/lib/game-cover';
import { GameCoverSaveRejected, saveWithGameCover } from '@/lib/game-cover-storage';
import type { DigitalGame, Lesson } from './types';

const visualTemplateOf = (value: unknown): GameVisualTemplate =>
  GAME_VISUAL_TEMPLATES.includes(value as GameVisualTemplate) ? value as GameVisualTemplate : 'discovery';

const visualTemplates = [
  { id: 'discovery', zh: '探索基地', en: 'Discovery', zhDescription: '沉穩、清楚，適合一般課程與較長教材。', enDescription: 'Calm and clear for general courses and longer materials.', artwork: '/games/template-art/discovery-hero.webp' },
  { id: 'neo-brutal', zh: '玩色積木', en: 'Neo Blocks', zhDescription: '粗框、硬陰影與高彩度，適合活潑的闖關活動。', enDescription: 'Bold borders and vivid colors for playful challenges.', artwork: '/games/template-art/neo-blocks-hero.webp' },
  { id: 'arcade', zh: '午夜電玩', en: 'Midnight Arcade', zhDescription: '深色霓虹介面，適合競賽、科技與遊戲化課程。', enDescription: 'A dark neon interface for competitions and game-driven lessons.', artwork: '/games/template-art/arcade-hero.webp' },
  { id: 'forest-camp', zh: '森林營地', en: 'Forest Camp', zhDescription: '溫暖自然與柔和木質感，適合低壓探索及生活化課程。', enDescription: 'Warm, natural surfaces for calm exploration and everyday learning.', artwork: '/games/template-art/forest-camp-hero.webp' },
  { id: 'arcane-archive', zh: '魔法典藏', en: 'Arcane Archive', zhDescription: '羊皮紙、寶石與章節感，適合故事、語文與知識冒險。', enDescription: 'Parchment and jewel tones for stories, language and knowledge quests.', artwork: '/games/template-art/arcane-archive-hero.webp' },
  { id: 'orbital-lab', zh: '星際艙室', en: 'Orbital Lab', zhDescription: '深色星艦控制艙與任務遙測介面，適合科學、資料與未來主題課程。', enDescription: 'A dark starship console with mission telemetry for science, data and future-focused courses.', artwork: '/games/template-art/orbital-lab-hero.webp' },
  { id: 'city-district', zh: '城市街區', en: 'City District', zhDescription: '沿著現代都市路線探索交通站、圖書館和市政中心，適合情境實作與公共議題。', enDescription: 'Follow a modern city route past transit stops, libraries, and civic spaces in applied lessons and public affairs.', artwork: '/games/template-art/city-district-hero.webp' },
  { id: 'story-gallery', zh: '故事展館', en: 'Story Gallery', zhDescription: '走進暖色展館，從展品找線索、比較觀點，適合個案討論、歷史與閱讀課程。', enDescription: 'Read evidence and compare perspectives in warmly lit museum galleries for case studies, history, and reading lessons.', artwork: '/games/template-art/story-gallery-hero.webp' },
] satisfies Array<{ id: GameVisualTemplate; zh: string; en: string; zhDescription: string; enDescription: string; artwork: string }>;

function TemplatePreview({ template }: { template: (typeof visualTemplates)[number] }) {
  const surfaces: Record<GameVisualTemplate, string> = {
    discovery: 'border-[#5acddd] bg-[#102e4b]',
    'neo-brutal': 'border-black bg-[#ffde59] shadow-[4px_4px_0_#111]',
    arcade: 'border-[#7c5cff] bg-[#100c2f] shadow-[inset_0_0_18px_#7c5cff66]',
    'forest-camp': 'border-[#78935c] bg-[#eef0d9] shadow-[inset_0_0_20px_#94a86d33]',
    'arcane-archive': 'border-[#a88143] bg-[#2c1b42] shadow-[inset_0_0_20px_#d5ad6144]',
    'orbital-lab': 'border-[#5ca8d7] bg-[#eaf7ff] shadow-[inset_0_0_20px_#71cce844]',
    'city-district': 'border-[#68b8e9] bg-[#123f5f]',
    'story-gallery': 'border-[#c69470] bg-[#4c2530]',
  };
  const surface = surfaces[template.id];
  return (
    <span className={`block h-28 overflow-hidden rounded-lg border-2 ${surface}`} aria-hidden="true">
      {/* Generated decorative preview; native img avoids routing it through the admin app image proxy. */}
      <img src={template.artwork} alt="" className="h-full w-full object-contain p-1.5" />
    </span>
  );
}

interface DigitalGameEditorProps {
  editingGame: DigitalGame | null;
  lessons: Lesson[];
  onSaved: (savedGame: DigitalGame, isNew: boolean) => void;
  onClose: () => void;
}

export default function DigitalGameEditor({
  editingGame,
  lessons,
  onSaved,
  onClose,
}: DigitalGameEditorProps) {
  const [lessonSearch, setLessonSearch] = useState("");
  const [selectedLessons, setSelectedLessons] = useState<string[]>([]);
  const [lessonOverrides, setLessonOverrides] = useState<Record<string, LessonOverride>>({});
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverEditing, setCoverEditing] = useState(false);
  const [openSection, setOpenSection] = useState("game-basics");
  const [visualTemplate, setVisualTemplate] = useState<GameVisualTemplate>('discovery');
  const { toast } = useToast();
  const { language } = useLanguage();
  const { t } = useTranslation(language);

  const digitalGameFormSchema = z.object({
    title: z.string().min(1, t("title") + " " + t("exercise_required")),
    description: z
      .string()
      .min(1, t("description") + " " + t("exercise_required")),
    url: z.string().url(t("enter_url")),
    thumbnailUrl: coverFile ? z.string().optional() : z
      .union([z.string().url(t("enter_thumbnail_url")), z.string().length(0)])
      .optional(),
    lessonIds: z
      .array(z.string())
      .optional(),
  });

  const translatedLevels = useMemo(
    () => ({
      beginner: t("beginner"),
      intermediate: t("intermediate"),
      advanced: t("advanced"),
    }),
    [t],
  );

  const translateLevel = (level: string) => {
    const lowerLevel = level.toLowerCase();
    return lowerLevel === "beginner"
      ? translatedLevels.beginner
      : lowerLevel === "intermediate"
        ? translatedLevels.intermediate
        : lowerLevel === "advanced"
          ? translatedLevels.advanced
          : level;
  };

  const form = useForm<z.infer<typeof digitalGameFormSchema>>({
    resolver: zodResolver(digitalGameFormSchema),
    defaultValues: {
      title: "",
      description: "",
      url: "",
      thumbnailUrl: "",
      lessonIds: [],
    },
  });

  useEffect(() => {
    setCoverFile(null);
    setCoverEditing(false);
    setOpenSection("game-basics");
    if (editingGame) {
      form.reset({
        title: editingGame.title,
        // Nullable columns: a null would make these controlled inputs
        // uncontrolled (React warning) and break dirty tracking.
        description: editingGame.description ?? "",
        url: editingGame.url ?? "",
        thumbnailUrl: editingGame.thumbnail_url || "",
        lessonIds: editingGame.lesson_ids || [],
      });
      setSelectedLessons(editingGame.lesson_ids || []);
      setLessonOverrides(normalizeLessonOverrides(
        editingGame.lesson_ids || [],
        editingGame.settings?.lessonOverrides || {},
        lessons,
      ));
      setVisualTemplate(visualTemplateOf(editingGame.settings?.theme?.template));
    } else {
      form.reset({
        title: "",
        description: "",
        url: "",
        thumbnailUrl: "",
        lessonIds: [],
      });
      setSelectedLessons([]);
      setLessonOverrides({});
      setVisualTemplate('discovery');
    }
  }, [editingGame, form, lessons]);

  const pathDirty = JSON.stringify({ ids: selectedLessons, overrides: lessonOverrides, template: visualTemplate }) !== JSON.stringify({
    ids: editingGame?.lesson_ids || [],
    overrides: normalizeLessonOverrides(editingGame?.lesson_ids || [], editingGame?.settings?.lessonOverrides || {}, lessons),
    template: visualTemplateOf(editingGame?.settings?.theme?.template),
  });
  const confirmLeave = useUnsavedChanges(
    form.formState.isDirty || pathDirty || Boolean(coverFile) || coverEditing,
    form.formState.isSubmitting,
  );
  const closeEditor = () => {
    if (!confirmLeave()) return;
    onClose();
  };

  const onSubmit = async (values: z.infer<typeof digitalGameFormSchema>) => {
    if (coverEditing) return;
    try {
      const { supabase } = await import("@/lib/supabase");
      const supabaseClient = supabase();
      const supabaseWithTypes = supabaseClient as any;

      const {
        data: { user },
        error: userError,
      } = await supabaseWithTypes.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("User not authenticated");

      const currentEditingGameId = editingGame?.id;

      const normalizedOverrides = serializeLessonOverrides(normalizeLessonOverrides(selectedLessons, lessonOverrides, lessons));
      const gameData = {
        title: values.title,
        description: values.description,
        url: values.url,
        thumbnail_url: values.thumbnailUrl,
        lesson_ids: selectedLessons,
        user_id: user.id,
        is_active: true,
        settings: {
          ...(editingGame?.settings || {}),
          theme: { ...(editingGame?.settings?.theme || {}), template: visualTemplate },
          lessonOverrides: normalizedOverrides,
        },
      };

      const currentMapping = createMappingFromOrder(selectedLessons);
      const savedGame = await saveWithGameCover(
        supabaseClient, user.id, coverFile, values.thumbnailUrl || '',
        async thumbnailUrl => {
          const payload = { ...gameData, thumbnail_url: thumbnailUrl };
          const query = currentEditingGameId
            ? supabaseClient.from('digital_games').update(payload).eq('id', currentEditingGameId).eq('user_id', user.id)
            : supabaseClient.from('digital_games').insert([payload]);
          const { data, error } = await query.select().single();
          if (error) {
            // Only confirmed database rejections permit removing the new upload.
            const Rejection = /^(?:[0-9A-Z]{5}|PGRST116)$/.test(error.code || '') ? GameCoverSaveRejected : Error;
            throw new Rejection(error.message);
          }
          if (!data) throw new Error(t('error_save_game'));
          return data as DigitalGame;
        },
      );
      setCoverFile(null);
      setCoverEditing(false);
      if (selectedLessons.length > 0) {
        await updateLessonOrderMapping(supabaseWithTypes, user.id, savedGame.id, currentMapping);
      }
      toast({ title: t('success'), description: currentEditingGameId ? t('game_updated') : t('game_created') });
      onSaved(savedGame, !currentEditingGameId);
    } catch (error: any) {
      toast({
        title: t("error"),
        description: error instanceof Error && error.message.startsWith('COVER_')
          ? coverErrorMessage(error, language === 'zh-TW')
          : error.message || t("error_save_game"),
        variant: "destructive",
      });
      console.error("Error saving game:", error);
    }
  };

  const handleLessonSelection = (lessonId: string) => {
    const newSelection = selectedLessons.includes(lessonId)
      ? selectedLessons.filter(id => id !== lessonId)
      : [...selectedLessons, lessonId];
    setSelectedLessons(newSelection);
    setLessonOverrides(previous => {
      const next = { ...previous };
      if (selectedLessons.includes(lessonId)) {
        delete next[lessonId];
      } else {
        const lesson = lessons.find(item => item.id === lessonId);
        next[lessonId] = {
          role: 'standard',
          cardDescription: lesson?.description ?? '',
        };
      }
      return normalizeLessonOverrides(newSelection, next, lessons);
    });
  };

  const handleLessonOverrideChange = (lessonId: string, override: Partial<LessonOverride>) => {
    setLessonOverrides(previous => {
      const next = { ...previous };

      if (override.role === 'intro' || override.role === 'final') {
        Object.entries(next).forEach(([id, existing]) => {
          if (id !== lessonId && existing.role === override.role) {
            next[id] = { ...existing, role: 'standard' };
          }
        });
      }

      next[lessonId] = { ...next[lessonId], ...override };
      return normalizeLessonOverrides(selectedLessons, next, lessons);
    });
  };

  const handleLessonReorder = (reorderedLessons: string[]) => {
    setSelectedLessons(reorderedLessons);
    setLessonOverrides(previous => normalizeLessonOverrides(reorderedLessons, previous, lessons));
  };

  return (
    <>
      <EditorWorkspace
        title={editingGame ? t("edit_game") : t("create_game")}
        description={language === 'zh-TW' ? '先完成遊戲資料，再安排學習路線與各關卡顯示內容。' : 'Complete the game details, then arrange the learning path and level content.'}
        sections={[
          { id: 'game-basics', label: language === 'zh-TW' ? '遊戲資料' : 'Game details' },
          { id: 'game-style', label: language === 'zh-TW' ? '視覺樣板' : 'Visual template' },
          { id: 'game-lessons', label: language === 'zh-TW' ? '學習路線' : 'Learning path' },
        ]}
        actions={<Button
          variant="outline"
          size="sm"
          disabled={form.formState.isSubmitting}
          onClick={closeEditor}
        >
          {t("cancel")}
        </Button>}
      />

      <Card className="shadow-none">
        <CardContent className="pt-5 md:pt-6">
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4"
              aria-busy={form.formState.isSubmitting}
            >
              <fieldset disabled={form.formState.isSubmitting} className="min-w-0">
                <Accordion type="single" collapsible value={openSection} onValueChange={value => setOpenSection(value)} className="space-y-4">
                  <AccordionItem value="game-basics" id="game-basics" className="scroll-mt-24 lg:scroll-mt-64">
                    <AccordionTrigger>
                      <div className="text-left">
                        <h3 className="font-semibold">{language === 'zh-TW' ? '遊戲資料' : 'Game details'}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{language === 'zh-TW' ? '設定名稱、入口網址與列表顯示內容。' : 'Set the name, launch URL and listing content.'}</p>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="grid md:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="title"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("title")}</FormLabel>
                              <FormControl>
                                <Input
                                  placeholder={t("enter_game_title")}
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="url"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{t("url")}</FormLabel>
                              <FormControl>
                                <Input placeholder={t("enter_url")} {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t("description")}</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder={t("enter_game_description")}
                                className="min-h-24"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="thumbnailUrl"
                        render={({ field }) => (
                          <FormItem>
                            <GameCoverInput
                              key={editingGame?.id || 'new-game'}
                              context={{ title: form.watch('title') || '', description: form.watch('description') || '', topics: selectedLessons.map(id => {
                                const lesson = lessons.find(item => item.id === id);
                                if (!lesson) return '';
                                const objective = lessonOverrides[id]?.mission?.objective || lesson.description || '';
                                return `${lesson.title}${objective ? `：${objective}` : ''}`;
                              }).filter(Boolean) }}
                              value={field.value || ''}
                              file={coverFile}
                              onChange={field.onChange}
                              onFileChange={setCoverFile}
                              onEditingChange={setCoverEditing}
                              disabled={form.formState.isSubmitting}
                              chinese={language === 'zh-TW'}
                            />
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="game-style" id="game-style" className="scroll-mt-24 lg:scroll-mt-64">
                    <AccordionTrigger>
                      <div className="text-left">
                        <h3 className="font-semibold">{language === 'zh-TW' ? '視覺樣板' : 'Visual template'}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{language === 'zh-TW' ? '只改變遊戲外觀；關卡內容、作答、進度與資料紀錄保持相同。' : 'Changes presentation only. Lessons, answers, progress and tracking stay the same.'}</p>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <fieldset>
                        <legend className="sr-only">{language === 'zh-TW' ? '選擇視覺樣板' : 'Choose a visual template'}</legend>
                        <div className="grid gap-3 md:grid-cols-3">
                          {visualTemplates.map(template => {
                            const selected = visualTemplate === template.id;
                            return <label key={template.id} className={`cursor-pointer rounded-xl border-2 p-3 transition-colors ${selected ? 'border-primary ring-2 ring-primary/20' : 'border-border hover:border-foreground/30'}`}>
                              <input className="sr-only" type="radio" name="visual-template" value={template.id} checked={selected} onChange={() => setVisualTemplate(template.id)} />
                              <TemplatePreview template={template} />
                              <span className="mt-3 block font-semibold">{language === 'zh-TW' ? template.zh : template.en}</span>
                              <span className="mt-1 block text-xs leading-5 text-muted-foreground">{language === 'zh-TW' ? template.zhDescription : template.enDescription}</span>
                              {selected && <Badge className="mt-2">{language === 'zh-TW' ? '已選擇' : 'Selected'}</Badge>}
                            </label>;
                          })}
                        </div>
                      </fieldset>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="game-lessons" id="game-lessons" className="scroll-mt-24 lg:scroll-mt-64">
                    <AccordionTrigger>
                      <div className="text-left">
                        <h3 className="font-semibold">{language === 'zh-TW' ? '學習路線' : 'Learning path'}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{language === 'zh-TW' ? '選取並排序課程，直接套用任務地圖。課程名稱與教材保持原樣；可另填這款遊戲專用的摘要與任務情境。' : 'Choose and order lessons to build the mission map. Original lesson names and materials stay intact; summaries and optional mission stories apply only to this game.'}</p>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-2">
                        <FormLabel>
                          {t("associated_lessons")}
                        </FormLabel>
                        <div className="grid gap-2 border rounded-md p-4 bg-muted/20">
                          {selectedLessons.length > 0 && (
                            <div className="mb-3">
                              <LessonOrderManager
                                disabled={form.formState.isSubmitting}
                                selectedLessons={selectedLessons}
                                onLessonsReordered={handleLessonReorder}
                                onLessonRemoved={handleLessonSelection}
                                lessons={lessons}
                                lessonOverrides={lessonOverrides}
                                onLessonOverrideChange={handleLessonOverrideChange}
                              />
                            </div>
                          )}

                          {lessons.length > 0 ? (
                            <>
                              <div className="relative">
                                <Input
                                  placeholder={t("search_lessons")}
                                  className="mb-2"
                                  value={lessonSearch}
                                  onChange={(e) => setLessonSearch(e.target.value)}
                                />
                              </div>

                              <div
                                id="lessons-container"
                                className="space-y-2 max-h-[300px] overflow-y-auto pr-1"
                              >
                                {lessons
                                  .filter(
                                    (lesson) =>
                                      !selectedLessons.includes(lesson.id)
                                      && (!lessonSearch.trim()
                                        || lesson.title.toLowerCase().includes(lessonSearch.trim().toLowerCase())
                                        || lesson.description?.toLowerCase().includes(lessonSearch.trim().toLowerCase())),
                                  )
                                  .map((lesson) => (
                                    <button
                                      type="button"
                                      key={lesson.id}
                                      className="flex w-full items-start space-x-2 rounded-md border border-transparent px-2 py-2 text-left hover:border-muted-foreground/20 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      onClick={() => handleLessonSelection(lesson.id)}
                                    >
                                      <div className="flex-1">
                                        <div className="font-medium">
                                          {lesson.title}
                                        </div>
                                        <div className="text-muted-foreground text-xs mt-1 line-clamp-1">
                                          {lesson.description}
                                        </div>
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                                          <Clock className="h-3 w-3" />
                                          <span>
                                            {lesson.duration}
                                            {t("minutes")}
                                          </span>
                                          <Badge
                                            variant="outline"
                                            className="text-xs"
                                          >
                                            {translateLevel(lesson.level)}
                                          </Badge>
                                        </div>
                                      </div>
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-background" aria-hidden="true">
                                        <PlusCircle className="h-3 w-3" />
                                      </span>
                                    </button>
                                  ))}
                              </div>
                            </>
                          ) : (
                            <div className="text-center py-4 text-muted-foreground">
                              <Book className="h-8 w-8 mx-auto mb-2 opacity-50" />
                              <p>{t("no_lessons_available")}</p>
                              <p className="text-xs mt-1">
                                {t("create_lessons_first")}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>

                <div className="flex justify-end space-x-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeEditor}
                  >
                    {t("cancel")}
                  </Button>
                  <Button type="submit" disabled={form.formState.isSubmitting || coverEditing}>
                    {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {form.formState.isSubmitting ? (language === 'zh-TW' ? '儲存中…' : 'Saving…') : editingGame ? t("update_game") : t("create_game")}
                  </Button>
                </div>
              </fieldset>
            </form>
          </Form>
        </CardContent>
      </Card>
    </>
  );
}
