"use client";

import { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  PlusCircle,
  Gamepad2,
  ExternalLink,
  Pencil,
  Trash2,
  Search,
  Grid,
  List,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { useTranslation } from "@/lib/translations";
import { PageLoader } from '@/components/ui/page-state';
import { DeleteConfirmation } from '@/components/ui/delete-confirmation';
import type { DigitalGame, Lesson } from './types';

const DigitalGameEditor = dynamic(() => import('./DigitalGameEditor'), {
  ssr: false,
  loading: () => <PageLoader />,
});

export default function DigitalGamesPage() {
  const [deleteTarget, setDeleteTarget] = useState<DigitalGame | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingGame, setEditingGame] = useState<DigitalGame | null>(null);
  const [gameSearch, setGameSearch] = useState("");
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  // A thumbnail_url can point at a deleted/missing storage object - falls
  // back to the game icon placeholder instead of the browser's broken-image icon.
  const [brokenThumbnailIds, setBrokenThumbnailIds] = useState<Set<string>>(new Set());
  const markThumbnailBroken = (id: string) => setBrokenThumbnailIds((previous) => (previous.has(id) ? previous : new Set(previous).add(id)));
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { language } = useLanguage();
  const { t } = useTranslation(language);

  const { data: gamesData, isLoading } = useQuery({
    queryKey: ['digital-games-data'],
    queryFn: async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const supabaseWithTypes = supabase() as any;

        const [lessonsRes, gamesRes] = await Promise.all([
          supabaseWithTypes
            .from("lessons")
            .select("id, title, description, duration, level"),
          supabaseWithTypes
            .from("digital_games")
            .select("*"),
        ]);

        if (lessonsRes.error) throw lessonsRes.error;
        if (gamesRes.error) throw gamesRes.error;

        return {
          lessons: (lessonsRes.data || []) as Lesson[],
          digitalGames: (gamesRes.data || []) as DigitalGame[],
        };
      } catch (error: any) {
        toast({
          title: t("error"),
          description: error.message || t("error_fetch_data"),
          variant: "destructive",
        });
        console.error("Error fetching data:", error);
        return {
          lessons: [] as Lesson[],
          digitalGames: [] as DigitalGame[],
        };
      }
    },
  });

  const lessons = useMemo(() => gamesData?.lessons ?? [], [gamesData]);
  const digitalGames = useMemo(() => gamesData?.digitalGames ?? [], [gamesData]);
  const setDigitalGames = (
    updater: DigitalGame[] | ((prev: DigitalGame[]) => DigitalGame[])
  ) => {
    queryClient.setQueryData<{ lessons: Lesson[]; digitalGames: DigitalGame[] }>(
      ['digital-games-data'],
      (prev) => {
        const current = prev?.digitalGames ?? [];
        const next = typeof updater === 'function' ? updater(current) : updater;
        return { lessons: prev?.lessons ?? [], digitalGames: next };
      }
    );
  };

  const normalizedGameSearch = gameSearch.trim().toLowerCase();
  const visibleGames = digitalGames.filter((game) =>
    !normalizedGameSearch
    || game.title.toLowerCase().includes(normalizedGameSearch)
    || game.description?.toLowerCase().includes(normalizedGameSearch)
  );

  const getGameEngineUrl = (game: DigitalGame) => {
    const engineBaseUrl = process.env.NEXT_PUBLIC_GAME_ENGINE_URL?.replace(/\/$/, "");
    return engineBaseUrl ? `${engineBaseUrl}/games/${game.id}` : game.url;
  };

  const deleteGame = async (gameId: string) => {
    if (isDeleting) return;
    setIsDeleting(true);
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

      // 1. 刪除遊戲本身
      const { error } = await supabaseWithTypes
        .from("digital_games")
        .delete()
        .eq("id", gameId)
        .eq("user_id", user.id);

      if (error) {
        // 23503 = foreign_key_violation: learning_records/chat_messages/
        // question_counts/leaderboard all reference digital_games(id) with
        // no ON DELETE cascade, so a played game is intentionally blocked
        // from deletion rather than silently orphaning or wiping student data.
        if (error.code === "23503") throw new Error(t("error_delete_game_has_records"));
        throw error;
      }

      // 2. 同步刪除對應的 lesson_order_mapping 記錄
      const { error: mappingError } = await supabaseWithTypes
        .from("lesson_order_mappings")
        .delete()
        .eq("game_id", gameId)
        .eq("user_id", user.id);

      if (mappingError) {
        console.error("Error deleting lesson order mapping:", mappingError);
      }

      // 3. 更新本地狀態
      setDigitalGames((prev) => prev.filter((game) => game.id !== gameId));
      setDeleteTarget(null);

      toast({
        title: t("success"),
        description: t("game_deleted"),
      });
    } catch (error: any) {
      toast({
        title: t("error"),
        description: error.message || t("error_delete_game"),
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <DeleteConfirmation name={deleteTarget?.title ?? null} busy={isDeleting} onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget) void deleteGame(deleteTarget.id); }} />
      <PageHeader
        heading={t("digital_games")}
        text={t("manage_games")}
        actions={
          !showEditForm && (<>
            <div className="flex rounded-lg bg-muted p-1" aria-label={language === 'zh-TW' ? '檢視模式' : 'View mode'}>
              <Button
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="sm"
                className="h-8 px-2.5"
                onClick={() => setViewMode('grid')}
                aria-label={language === 'zh-TW' ? '卡片檢視' : 'Grid view'}
              >
                <Grid className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === 'list' ? 'default' : 'ghost'}
                size="sm"
                className="h-8 px-2.5"
                onClick={() => setViewMode('list')}
                aria-label={language === 'zh-TW' ? '列表檢視' : 'List view'}
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
            <Button
              onClick={() => {
                setEditingGame(null);
                setShowEditForm(true);
              }}
            >
              <PlusCircle className="mr-2 h-4 w-4" />
              {t("create_game")}
            </Button>
          </>)
        }
      />

      {!showEditForm && !isLoading && (
        <div className="app-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={gameSearch}
              onChange={(event) => setGameSearch(event.target.value)}
              placeholder={language === 'zh-TW' ? '搜尋遊戲名稱或說明' : 'Search games by name or description'}
              className="pl-9"
            />
          </div>
          <span className="text-sm text-muted-foreground">
            {language === 'zh-TW' ? `顯示 ${visibleGames.length} / ${digitalGames.length} 款遊戲` : `Showing ${visibleGames.length} of ${digitalGames.length} games`}
          </span>
        </div>
      )}

      {isLoading ? (
        <PageLoader />
      ) : (
        <>
          {showEditForm ? (
            <DigitalGameEditor
              editingGame={editingGame}
              lessons={lessons}
              onSaved={(savedGame, isNew) => {
                setDigitalGames((previous) =>
                  isNew
                    ? [...previous, savedGame]
                    : previous.map((game) => (game.id === savedGame.id ? savedGame : game)),
                );
                setShowEditForm(false);
                setEditingGame(null);
              }}
              onClose={() => {
                setShowEditForm(false);
                setEditingGame(null);
              }}
            />
          ) : (
            <>
              {visibleGames.length === 0 ? (
                <div className="text-center py-10">
                  <Gamepad2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium mb-2">
                    {digitalGames.length === 0 ? t("no_games_yet") : t('no_results_found')}
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    {digitalGames.length === 0
                      ? t("add_first_game")
                      : (language === 'zh-TW' ? '請調整搜尋關鍵字後再試一次。' : 'Adjust your search and try again.')}
                  </p>
                  <Button
                    onClick={() => {
                      if (digitalGames.length === 0) {
                        setEditingGame(null);
                        setShowEditForm(true);
                      } else {
                        setGameSearch('');
                      }
                    }}
                  >
                    {digitalGames.length === 0 && <PlusCircle className="mr-2 h-4 w-4" />}
                    {digitalGames.length === 0
                      ? t("create_game")
                      : (language === 'zh-TW' ? '清除搜尋' : 'Clear search')}
                  </Button>
                </div>
              ) : (
                <div className={viewMode === 'grid' ? "grid gap-4 md:grid-cols-2 xl:grid-cols-3" : "space-y-3"}>
                  {visibleGames.map((game) => (
                    viewMode === 'grid' ? <Card key={game.id} className="flex h-full flex-col overflow-hidden shadow-none transition-colors hover:border-foreground/25">
                      {game.thumbnail_url && !brokenThumbnailIds.has(game.id) ? (
                        <div className="relative w-full pt-[56.25%]">
                          <img
                            src={game.thumbnail_url}
                            alt={game.title}
                            className="absolute inset-0 h-full w-full object-cover"
                            onError={() => markThumbnailBroken(game.id)}
                          />
                        </div>
                      ) : (
                        <div className="flex h-40 items-center justify-center bg-foreground">
                          <Gamepad2 className="h-14 w-14 text-background/80" />
                        </div>
                      )}

                      <CardHeader className="pb-2">
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <Badge variant={game.is_active === false ? 'secondary' : 'default'}>
                            {game.is_active === false
                              ? (language === 'zh-TW' ? '草稿' : 'Draft')
                              : (language === 'zh-TW' ? '已發布' : 'Published')}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {language === 'zh-TW'
                              ? `${game.lesson_ids?.length || 0} 個關卡`
                              : `${game.lesson_ids?.length || 0} levels`}
                          </span>
                        </div>
                        <CardTitle className="text-xl">{game.title}</CardTitle>
                        <CardDescription className="line-clamp-2">
                          {game.description}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="flex-grow">
                        <div className="space-y-2">
                          {game.lesson_ids && game.lesson_ids.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-sm font-medium">
                                {t("associated_lessons")}:
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {game.lesson_ids.map((lessonId, index) => {
                                  const lesson = lessons.find(
                                    (l) => l.id === lessonId,
                                  );
                                  // Use the same ordered IDs and display overrides as the game manifest.
                                  const override = game.settings?.lessonOverrides?.[lessonId];
                                  const lessonNumber = override?.number ?? index + 1;
                                  return lesson ? (
                                    <Badge
                                      key={lessonId}
                                      variant="outline"
                                      className="text-xs"
                                    >
                                      {lessonNumber}. {lesson.title}
                                    </Badge>
                                  ) : null;
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>

                      <CardFooter className="pt-2">
                        <div className="flex justify-between items-center w-full">
                          <Button variant="outline" size="sm" asChild>
                            <a
                              href={getGameEngineUrl(game)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="mr-2 h-4 w-4" />
                              {t("play_game")}
                            </a>
                          </Button>
                          <div className="flex gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingGame(game);
                                setShowEditForm(true);
                              }}
                              aria-label={`${t("edit_game")}: ${game.title}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteTarget(game)}
                              aria-label={`${t("delete")}: ${game.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardFooter>
                    </Card> : (
                      <Card key={game.id} className="shadow-none transition-colors hover:border-foreground/25">
                        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-foreground">
                            {game.thumbnail_url && !brokenThumbnailIds.has(game.id) ? (
                              <img src={game.thumbnail_url} alt="" className="h-full w-full object-cover" onError={() => markThumbnailBroken(game.id)} />
                            ) : (
                              <Gamepad2 className="h-6 w-6 text-background/80" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold">{game.title}</h3>
                              <Badge variant={game.is_active === false ? 'secondary' : 'default'}>
                                {game.is_active === false
                                  ? (language === 'zh-TW' ? '草稿' : 'Draft')
                                  : (language === 'zh-TW' ? '已發布' : 'Published')}
                              </Badge>
                            </div>
                            <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{game.description}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {language === 'zh-TW' ? `${game.lesson_ids?.length || 0} 個關卡` : `${game.lesson_ids?.length || 0} levels`}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button variant="outline" size="sm" asChild>
                              <a href={getGameEngineUrl(game)} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="mr-2 h-4 w-4" />
                                {t("play_game")}
                              </a>
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => { setEditingGame(game); setShowEditForm(true); }}>
                              <Pencil className="mr-2 h-4 w-4" />{t("edit")}
                            </Button>
                            <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => setDeleteTarget(game)}>
                              <Trash2 className="mr-2 h-4 w-4" />{t("delete")}
                            </Button>
                          </div>
                        </div>
                      </Card>
                    )
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
