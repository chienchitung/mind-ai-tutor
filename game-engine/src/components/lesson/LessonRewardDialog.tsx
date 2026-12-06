"use client"

import Link from 'next/link'
import { CheckCircle, Gift, Star, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface LeaderboardStats {
  total_participants: number
  fastest_time: string
  average_time: string
}

// Shown after the final challenge: the lessons completed, the (optional) time record, and the
// star reward the student can claim
export function LessonRewardDialog({
  open, onOpenChange, completionMessage, completedLessons, completionTime, playerRank,
  leaderboardStats, claimCost, stars, homeHref, homeLabel, onClaim,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  completionMessage?: string
  completedLessons: Array<{ lesson_id: string; title: string }>
  completionTime: string | null
  playerRank: number | null
  leaderboardStats: LeaderboardStats
  claimCost: number
  stars: number
  homeHref: string
  homeLabel: string
  onClaim: () => void
}) {
  const canClaim = stars >= claimCost
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Gift className="h-6 w-6 text-[#FF9900]" />
            學習旅程成果
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-4 text-base text-muted-foreground">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                <p className="font-semibold text-emerald-900">每一步探索，都留下了足跡。</p>
                <p className="mt-2 text-sm text-slate-600">{completionMessage || '本次任務已完成。回顧這些課程，試著說明你使用過的方法。'}</p>
                <ul className="quest-result-list">{completedLessons.map(item => <li key={item.lesson_id}><CheckCircle size={16} /><span>{item.title}</span></li>)}</ul>
                <p className="mt-3 text-xs text-slate-500">以上為課程完成紀錄，不等同於獨立技能評量。</p>
              </div>
              {completionTime && (
                <details className="space-y-2"><summary className="cursor-pointer text-sm text-slate-600">查看時間紀錄（不代表學習能力）</summary>
                  <div className="flex items-center gap-2">
                    <span className="text-[#2B4EFF] font-semibold">
                      完成時間：{completionTime}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#F5F7FF] rounded-lg">
                      <Trophy className="h-4 w-4 text-[#2B4EFF]" />
                      <span className="text-sm font-medium text-[#2B4EFF]">
                        第 {playerRank || '...'} 名
                      </span>
                    </span>
                  </div>
                  <div className="bg-gray-50 p-4 rounded-xl space-y-3">
                    <h3 className="font-semibold text-gray-900">完成時間排行榜</h3>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="text-center">
                        <div className="text-sm text-gray-500">參與人數</div>
                        <div className="font-bold text-[#2B4EFF]">{leaderboardStats.total_participants}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-sm text-gray-500">最快紀錄</div>
                        <div className="font-bold text-[#58CC02]">{leaderboardStats.fastest_time}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-sm text-gray-500">平均時間</div>
                        <div className="font-bold text-[#FF9900]">{leaderboardStats.average_time}</div>
                      </div>
                    </div>
                  </div>
                </details>
              )}
              <div>您可以使用 {claimCost} 顆星星兌換特別獎勵。</div>
            </div>
          </DialogDescription>
        </DialogHeader>
        <Link href={homeHref} className="quest-button">{homeLabel}</Link>
        <div className="p-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-[#FFF5E5] rounded-xl">
              <div className="flex items-center gap-2">
                <Star className="h-5 w-5 text-[#FF9900] fill-[#FF9900]" />
                <span className="font-semibold">所需星星</span>
              </div>
              <span className="text-lg font-bold text-[#FF9900]">{claimCost}</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
              <div className="flex items-center gap-2">
                <Star className="h-5 w-5 text-[#FF9900] fill-[#FF9900]" />
                <span className="font-semibold">您的星星</span>
              </div>
              <span className="text-lg font-bold text-[#FF9900]">{stars}</span>
            </div>
            <Button
              onClick={onClaim}
              disabled={!canClaim}
              className={`w-full py-4 text-lg font-semibold rounded-xl transition-transform hover:scale-105
                ${canClaim
                  ? 'bg-[#FF9900] hover:bg-[#E68A00]'
                  : 'bg-gray-300'
                } text-white`}
            >
              {canClaim ? '兌換獎勵' : '星星不足'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
