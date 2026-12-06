'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ReceiptText } from 'lucide-react';
import { useLanguage } from '@/app/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/page-state';
import type { AiPointBalance, AiPointUsageEntry } from '@/app/settings/ai-points/AiPointUsage';

const PAGE_SIZE = 25;

const FEATURES: Record<string, { href: string; zh: [string, string]; en: [string, string] }> = {
  lesson_draft: { href: '/lessons', zh: ['課程管理', 'AI 起草教材'], en: ['Course management', 'Draft lesson materials'] },
  lesson_draft_pdf: { href: '/lessons', zh: ['課程管理', '從 PDF 建立教材'], en: ['Course management', 'Draft from PDF'] },
  practice: { href: '/lessons', zh: ['課程管理', '生成練習題'], en: ['Course management', 'Generate practice question'] },
  quiz: { href: '/ai-quiz', zh: ['AI 測驗', '生成測驗'], en: ['AI quizzes', 'Generate quiz'] },
  learning_analysis: { href: '/reports', zh: ['成效報表', 'AI 學習分析'], en: ['Reports', 'Analyze learning'] },
  game_cover: { href: '/digital-games', zh: ['數位遊戲', '生成遊戲封面'], en: ['Digital games', 'Generate game cover'] },
  transcription: { href: '/live/recordings', zh: ['即時課堂錄音', '錄音轉文字'], en: ['Lecture recordings', 'Transcribe audio'] },
  lesson_notes: { href: '/live/recordings', zh: ['即時課堂錄音', '整理課堂筆記'], en: ['Lecture recordings', 'Generate lecture notes'] },
};

export function PlanUsageSection() {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const [before, setBefore] = useState<number | undefined>(undefined);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['settings-ai-points-usage', before ?? 'latest'],
    queryFn: async () => {
      const { supabase } = await import('@/lib/supabase');
      const client = supabase() as any;

      let historyQuery = client
        .from('ai_point_usage_history')
        .select('id,feature,points,balance_after,created_at')
        .order('id', { ascending: false })
        .limit(PAGE_SIZE + 1);
      if (before) historyQuery = historyQuery.lt('id', before);

      const [history, summary] = await Promise.all([
        historyQuery,
        client.rpc('get_ai_points_balance'),
      ]);

      const rawEntries: AiPointUsageEntry[] = history.data ?? [];
      const balanceRow = Array.isArray(summary.data) ? summary.data[0] : summary.data;

      return {
        balance: (balanceRow ?? null) as AiPointBalance | null,
        entries: rawEntries.slice(0, PAGE_SIZE),
        olderThan: rawEntries.length > PAGE_SIZE ? rawEntries[PAGE_SIZE - 1].id : undefined,
        historyUnavailable: Boolean(history.error),
      };
    },
  });

  const formatNumber = new Intl.NumberFormat(language);
  const formatDate = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Taipei',
  });

  const balance = data?.balance ?? null;
  const entries = data?.entries ?? [];
  const olderThan = data?.olderThan;
  const historyUnavailable = data?.historyUnavailable ?? false;

  const monthlySummary =
    balance?.balance != null && balance.monthly_grant != null
      ? [
          { label: zh ? '本月額度' : 'Monthly allowance', value: balance.monthly_grant },
          { label: zh ? '本月已用' : 'Used this month', value: balance.monthly_grant - balance.balance },
          { label: zh ? '剩餘點數' : 'Remaining points', value: balance.balance },
        ]
      : [];

  return (
    <div className="space-y-6">
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle>{zh ? '本月 AI 點數用量' : 'Monthly AI credits'}</CardTitle>
          <CardDescription>
            {zh ? '每月初自動重置額度，用於 AI 出題、教材起草、學習分析與錄音整理。' : 'Allowance resets monthly and covers AI quizzes, lesson drafts, learning analysis, and lecture notes.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="h-20 animate-pulse rounded-xl bg-muted" />
          ) : monthlySummary.length > 0 ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-3 divide-x rounded-xl border bg-background">
                {monthlySummary.map(({ label, value }) => (
                  <div key={label} className="p-3 sm:p-4">
                    <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
                    <dd className="mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl">
                      {formatNumber.format(value)}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-foreground transition-[width]"
                  style={{
                    width: `${
                      balance!.monthly_grant! > 0
                        ? Math.min(100, Math.round((balance!.balance! / balance!.monthly_grant!) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border bg-background p-4 text-sm font-medium">
              {balance?.monthly_grant === null
                ? zh
                  ? '本月 AI 點數：無限'
                  : 'Monthly AI credits: Unlimited'
                : zh
                  ? '暫時無法取得本月餘額。'
                  : 'The monthly balance is temporarily unavailable.'}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle>{zh ? 'AI 點數使用明細' : 'AI point usage history'}</CardTitle>
          <CardDescription>
            {zh
              ? '從功能啟用日起記錄，時間以台灣時間顯示。'
              : 'History starts when tracking was enabled. Times are shown in Taipei time.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              <div className="h-12 animate-pulse rounded-lg bg-muted" />
              <div className="h-12 animate-pulse rounded-lg bg-muted" />
              <div className="h-12 animate-pulse rounded-lg bg-muted" />
            </div>
          ) : historyUnavailable ? (
            <div role="alert" className="space-y-3 rounded-lg border p-4 text-sm">
              <p>{zh ? '暫時無法取得使用紀錄。' : 'Usage history is temporarily unavailable.'}</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                {zh ? '重新載入' : 'Reload'}
              </Button>
            </div>
          ) : entries.length === 0 ? (
            <EmptyState
              compact
              icon={ReceiptText}
              title={zh ? '此頁尚無使用紀錄' : 'No usage on this page'}
            />
          ) : (
            <ul className="divide-y border-y">
              {entries.map((entry) => {
                const source = FEATURES[entry.feature];
                const [area, action] = source?.[zh ? 'zh' : 'en'] ?? ['', zh ? 'AI 功能' : 'AI feature'];
                const price = (entry.points > 0 ? '−' : '') + formatNumber.format(entry.points);
                return (
                  <li
                    key={entry.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-x-6"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{action}</p>
                      {source && (
                        <Link
                          className="mt-0.5 inline-block text-sm text-primary underline-offset-4 hover:underline focus-visible:underline"
                          href={source.href}
                        >
                          {area}
                        </Link>
                      )}
                    </div>
                    <time
                      dateTime={entry.created_at}
                      className="col-start-1 row-start-2 text-xs text-muted-foreground sm:col-start-2 sm:row-start-1 sm:text-sm"
                    >
                      {formatDate.format(new Date(entry.created_at))}
                    </time>
                    <div className="col-start-2 row-span-2 row-start-1 self-center text-right tabular-nums sm:col-start-3 sm:row-span-1">
                      <p className="text-sm font-semibold">
                        {price} {zh ? '點' : 'pts'}
                      </p>
                      {entry.balance_after !== null && (
                        <p className="text-xs text-muted-foreground">
                          {zh ? '當時剩餘' : 'Balance then'} {formatNumber.format(entry.balance_after)}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {(before || olderThan) && (
            <nav
              aria-label={zh ? '點數紀錄分頁' : 'Usage history pages'}
              className="mt-4 flex flex-wrap justify-end gap-2"
            >
              {before && (
                <Button variant="outline" size="sm" onClick={() => setBefore(undefined)}>
                  {zh ? '回到最新' : 'Latest usage'}
                </Button>
              )}
              {olderThan && (
                <Button variant="outline" size="sm" onClick={() => setBefore(olderThan)}>
                  {zh ? '較早紀錄' : 'Older usage'}
                </Button>
              )}
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
