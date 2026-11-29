'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MapPinned, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { classRoute, type ProgressRecord, type RouteStudent } from '../lib/class-progress';
import { CHART } from './chart-kit';

const REFRESH_SECONDS = 30;
const PAGE = 1000;

interface ClassRouteCardProps {
  gameId: string;
  gameTitle: string;
  lessonIds: string[];
  /** The game's intro lessons: they write no learning record, so they are left off the route. */
  introIds?: string[];
  /** The students in the report's class scope. */
  students: RouteStudent[];
  titleOf: (lessonId: string) => string;
  chinese: boolean;
}

/** Every record of one game: who completed which lesson. Read in pages (the API returns at most 1000 rows). */
async function loadGameRecords(gameId: string): Promise<ProgressRecord[]> {
  const { supabase } = await import('../../../lib/supabase');
  const client = supabase();
  const rows: ProgressRecord[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from('learning_records_view')
      .select('student_id, student_ref_id, lesson_id')
      .eq('game_id', gameId)
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as ProgressRecord[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/**
 * Where the class is on one game's route: how many students stand on each lesson now, who has
 * finished and who has not started. Built for use during class too, with an automatic refresh.
 */
export function ClassRouteCard({ gameId, gameTitle, lessonIds, introIds, students, titleOf, chinese }: ClassRouteCardProps) {
  const [records, setRecords] = useState<ProgressRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // A slow response for a game the teacher has since switched away from is dropped
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    try {
      const rows = await loadGameRecords(gameId);
      if (id !== request.current) return;
      setRecords(rows);
      setFailed(false);
      setUpdatedAt(new Date());
    } catch (error) {
      console.error('Error loading class progress:', error);
      if (id === request.current) setFailed(true);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    setRecords(null);
    setOpen(null);
    void load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      // Don't poll a tab nobody is looking at
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, load]);

  const route = useMemo(
    () => (records ? classRoute(lessonIds, students, records, titleOf, introIds) : null),
    [records, lessonIds, students, titleOf, introIds],
  );

  const most = route ? Math.max(1, ...route.stops.map(stop => stop.students.length), route.finished.length) : 1;
  const inProgress = route ? route.stops.reduce((sum, stop) => sum + stop.students.length, 0) : 0;
  const time = updatedAt?.toLocaleTimeString(chinese ? 'zh-TW' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const row = (key: string, label: string, list: RouteStudent[], tone: 'stop' | 'busiest' | 'finished') => {
    const expanded = open === key;
    const color = tone === 'busiest' ? '#c2410c' : tone === 'finished' ? '#1f6f6b' : CHART.series;
    return (
      <li key={key} className="space-y-2">
        <button
          type="button"
          className="grid w-full grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1 py-1 text-left text-sm hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:hover:bg-transparent sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto]"
          aria-expanded={list.length ? expanded : undefined}
          disabled={!list.length}
          onClick={() => setOpen(expanded ? null : key)}
        >
          <span className={`truncate ${tone === 'busiest' ? 'font-semibold text-foreground' : 'text-foreground/85'}`} title={label}>{label}</span>
          <span className="h-3 w-full rounded-r-[4px] bg-muted/50" aria-hidden="true">
            <span className="block h-full rounded-r-[4px]" style={{ width: `${(list.length / most) * 100}%`, background: color }} />
          </span>
          <span className={`text-right text-xs tabular-nums ${tone === 'busiest' ? 'font-semibold text-[#9a3412]' : 'text-muted-foreground'}`}>
            {chinese ? `${list.length} 人` : `${list.length}`}
            {tone === 'busiest' && (chinese ? '・最多人' : ' · most')}
          </span>
        </button>
        {expanded && (
          <ul className="flex flex-wrap gap-1.5 pl-1" aria-label={chinese ? `${label}的學生` : `Students at ${label}`}>
            {list.map(student => (
              <li key={student.id} className="rounded-full border px-2.5 py-0.5 text-xs text-foreground/85">{student.name}</li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <Card className="shadow-none print:break-inside-avoid">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <MapPinned className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            {chinese ? '全班目前停在哪一關' : 'Where the class is now'}
          </CardTitle>
          <CardDescription>
            {chinese
              ? `${gameTitle}・依每位學生完成的最後一關推算；點長條看名單`
              : `${gameTitle} · worked out from each student's last completed lesson; select a bar for names`}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {time && (
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {chinese ? `更新於 ${time}` : `Updated ${time}`}
            </span>
          )}
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            {chinese ? '重新整理' : 'Refresh'}
          </Button>
          <Button
            variant={autoRefresh ? 'default' : 'outline'}
            size="sm"
            aria-pressed={autoRefresh}
            onClick={() => setAutoRefresh(value => !value)}
          >
            {chinese ? `每 ${REFRESH_SECONDS} 秒自動更新` : `Auto-refresh every ${REFRESH_SECONDS}s`}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {failed && !route ? (
          <p className="text-sm text-destructive" role="alert">
            {chinese ? '全班進度載入失敗，請按「重新整理」再試一次。' : 'Could not load class progress. Try Refresh.'}
          </p>
        ) : !route ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {chinese ? '正在載入全班進度…' : 'Loading class progress…'}
          </p>
        ) : students.length === 0 ? (
          <p className="text-sm text-muted-foreground">{chinese ? '這個範圍沒有學生。' : 'No students in this scope.'}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {chinese
                ? `共 ${students.length} 人：${inProgress} 人還在路上、${route.finished.length} 人全部完成` + (route.noneCompleted ? `（其中 ${route.noneCompleted} 人還沒完成任何一關）` : '')
                : `${students.length} students: ${inProgress} on the route, ${route.finished.length} finished` + (route.noneCompleted ? ` (${route.noneCompleted} with no lesson completed yet)` : '')}
            </p>
            <ul className="space-y-1">
              {route.stops.map(stop => {
                // Nothing completed yet looks the same as working on the first lesson
                const label = `${stop.index + 1}. ${stop.label}` + (stop.index === 0 && route.noneCompleted ? (chinese ? '（含還沒開始）' : ' (incl. not started)') : '');
                return row(stop.lessonId, label, stop.students, stop.index === route.busiest ? 'busiest' : 'stop');
              })}
            </ul>
            <ul className="space-y-1 border-t pt-4">
              {row('finished', chinese ? '全部完成' : 'Finished', route.finished, 'finished')}
            </ul>
            {failed && (
              <p className="text-xs text-destructive" role="alert">
                {chinese ? '最近一次更新失敗，顯示的是上一次的資料。' : 'The last refresh failed; showing the previous data.'}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {chinese
                ? '學習紀錄在學生完成一關時才寫入，所以這裡看得到誰停在哪一關，但看不到他在這關已經做了多久；還沒完成任何一關的學生，也分不出是正在做第 1 關還是還沒開始。序章不寫紀錄，所以不列出。'
                : 'Records are written when a lesson is completed, so this shows where each student is, not how long they have been there; a student with nothing completed may be on the first lesson or not started yet. The intro writes no record and is not listed.'}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
