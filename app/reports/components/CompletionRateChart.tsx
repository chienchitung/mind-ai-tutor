'use client';

import { useLanguage } from '@/app/contexts/LanguageContext';
import { useTranslation } from '@/lib/translations';
import type { GameCompletion } from '../lib/class-progress';
import { CHART, ChartEmpty } from './chart-kit';

// Done vs not-yet-done is one ratio, so it's shown as a number and a meter
// rather than a two-slice pie; the per-lesson rows below show which lessons
// are still ahead.
function Meter({ completed, total, height }: { completed: number; total: number; height: string }) {
  const done = total ? (completed / total) * 100 : 0;
  return (
    <div className={`flex w-full gap-[2px] ${height}`} aria-hidden="true">
      {completed > 0 && (
        <span className={completed === total ? 'flex-1 rounded-r-[4px]' : undefined} style={{ width: `${done}%`, background: CHART.series }} />
      )}
      {completed < total && (
        <span className="flex-1 rounded-r-[4px]" style={{ background: CHART.seriesSoft }} />
      )}
    </div>
  );
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} aria-hidden="true" />
      {label}
    </span>
  );
}

/**
 * How far the student got: lessons done out of each game's lessons. (Learning records are only
 * written for completed lessons, so a rate over records would always read 100%.)
 */
export function CompletionRateChart({ games }: { games: GameCompletion[] }) {
  const { language } = useLanguage();
  const { t } = useTranslation(language);
  const chinese = language === 'zh-TW';

  if (!games.length) return <ChartEmpty>{t('no_learning_data')}</ChartEmpty>;

  const total = games.reduce((sum, game) => sum + game.total, 0);
  const completed = games.reduce((sum, game) => sum + game.completed, 0);
  const rate = Math.round((completed / total) * 100);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <p className="text-sm text-muted-foreground">{chinese ? '整體完成率' : 'Overall completion'}</p>
            <p className="text-5xl font-semibold tracking-tight text-foreground">{rate}%</p>
          </div>
          <p className="pb-1 text-sm text-muted-foreground">
            {chinese ? `${total} 關中完成 ${completed} 關` : `${completed} of ${total} lessons completed`}
          </p>
        </div>
        <Meter completed={completed} total={total} height="h-3" />
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <LegendKey color={CHART.series} label={chinese ? `已完成 ${completed} 關` : `Completed ${completed}`} />
          <LegendKey color={CHART.seriesSoft} label={chinese ? `還沒完成 ${total - completed} 關` : `Not yet ${total - completed}`} />
        </div>
      </div>

      {games.map(game => (
        <div key={game.gameId}>
          <h4 className="app-kicker mb-3">
            {game.title}・{chinese ? `${game.completed}/${game.total} 關` : `${game.completed}/${game.total}`}
          </h4>
          <ul className="space-y-2">
            {game.lessons.map((lesson, index) => (
              <li key={lesson.lessonId} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto]">
                <span className="truncate text-foreground/85" title={lesson.label}>{index + 1}. {lesson.label}</span>
                <Meter completed={lesson.done ? 1 : 0} total={1} height="h-2.5" />
                <span className="text-right text-xs text-muted-foreground">
                  {lesson.done ? (chinese ? '已完成' : 'Done') : (chinese ? '還沒完成' : 'Not yet')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
