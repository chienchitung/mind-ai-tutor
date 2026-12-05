import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowRight, CheckCircle2, Lightbulb, RotateCcw } from 'lucide-react'
import { DISCUSSION_RESPONSE_MAX_LENGTH, type LessonStage } from '../lib/lesson-presentation'
import type { ChangeEvent } from 'react'

export function LessonMarkdown({ children }: { children: string }) {
  return <div className="lesson-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{
    table: ({ children }) => <div className="lesson-table-scroll" tabIndex={0} role="region" aria-label="題目資料表"><table>{children}</table></div>,
  }}>{children}</ReactMarkdown></div>
}

interface AnswerProps {
  answer: string
  submitted: boolean
  correct: boolean
  stage: LessonStage
  final?: boolean
  explanation?: string | null
  completionMessage?: string
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  onSubmit: () => void
  onContinue: () => void
  onHint: () => void
  onRevealAnswer?: () => void
  /** The answer is being checked on the server */
  checking?: boolean
  /** The last check could not reach the server */
  checkFailed?: boolean
}

export function LessonAnswer({ answer, submitted, correct, stage, final = false, explanation, completionMessage, onChange, onSubmit, onContinue, onHint, onRevealAnswer, checking = false, checkFailed = false }: AnswerProps) {
  const ready = submitted && correct
  const inputId = final ? 'final-lesson-answer' : 'lesson-answer'
  const feedbackId = final ? 'final-answer-feedback' : 'answer-feedback'
  // A miss doesn't hand over the worked answer immediately - it only
  // appears once the caller decides to reveal it (after a few misses, or
  // the student asking via the button below).
  const canRevealAnswer = submitted && !correct && !explanation && onRevealAnswer
  return <section className="lesson-answer" aria-label="你的解法">
    <div className="lesson-answer-heading"><label htmlFor={inputId}>{ready ? '你的作答' : '你的解法'}</label><span>{stage === 'review' ? '已完成 · 複習中' : '想好後，再檢查答案'}</span></div>
    <input id={inputId} className="lesson-answer-input" value={answer} onChange={onChange} disabled={ready || checking} placeholder={stage === 'review' && !answer ? '這一關已完成，未保留前次輸入' : final ? '輸入最終答案…' : '輸入你的答案…'} aria-describedby={submitted ? feedbackId : undefined} autoComplete="off" />
    {submitted && <div id={feedbackId} className={`lesson-feedback ${correct ? 'is-correct' : 'is-retry'}`} role="status">
      {correct ? <CheckCircle2 size={20} /> : <RotateCcw size={20} />}
      <div><strong>{stage === 'review' ? '這一關已完成，現在可以回顧解法。' : correct ? '答案正確！' : '再試一次，答案還不符合題目條件。'}</strong>
        {correct && stage !== 'review' && <p>{completionMessage || '回顧你的方法，想想為什麼這樣能解決問題。'}</p>}
        {!correct && <p>你的答案已保留。可以檢查條件，或請 AI 提醒方向。{canRevealAnswer && <> <button type="button" className="lesson-reveal-answer" onClick={onRevealAnswer}>直接看解答</button></>}</p>}
      </div>
    </div>}
    {submitted && explanation && <section className="lesson-explanation" aria-label="答案解析"><h3>答案解析</h3><LessonMarkdown>{explanation}</LessonMarkdown></section>}
    {checkFailed && <p className="lesson-feedback is-retry" role="alert">連線不穩，答案還沒檢查。請再按一次「檢查答案」。</p>}
    <div className="lesson-answer-actions"><button type="button" onClick={onHint} className="lesson-hint-button"><Lightbulb size={16} />請 AI 提醒方向</button><button type="button" className="quest-button" disabled={checking || (!ready && !answer.trim())} onClick={ready ? onContinue : onSubmit}>{ready ? final ? '查看旅程成果' : '前往下一關' : checking ? '檢查中…' : '檢查答案'}<ArrowRight size={16} /></button></div>
  </section>
}

interface DiscussionProps {
  response: string
  stage: LessonStage
  reference: string | null
  continueLabel: string
  saving: boolean
  saveFailed: boolean
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void
  onSubmit: () => void
  onContinue: () => void
  onHint: () => void
}

export function LessonDiscussion({ response, stage, reference, continueLabel, saving, saveFailed, onChange, onSubmit, onContinue, onHint }: DiscussionProps) {
  const completed = stage === 'complete' || stage === 'review'
  return <section className="lesson-answer" aria-label="討論回覆">
    <div className="lesson-answer-heading"><label htmlFor="lesson-discussion-response">你的觀點</label>
      {!completed && <span>提交後完成這一關</span>}
    </div>
    <textarea id="lesson-discussion-response" className="lesson-answer-input lesson-discussion-input"
      value={response} onChange={onChange} readOnly={saving || completed}
      rows={4} maxLength={DISCUSSION_RESPONSE_MAX_LENGTH}
      placeholder={completed ? '可回顧本關的討論題。' : '寫下你的觀點，並說明理由。'} />
    {completed && <div className="lesson-feedback is-correct" role="status">
      <CheckCircle2 size={20} aria-hidden="true" />
      <strong>{stage === 'review' ? '這一關已完成。' : '已提交討論，完成這一關。'}</strong>
    </div>}
    {completed && reference && <section className="lesson-explanation" aria-label="討論參考">
      <h3>討論參考</h3><LessonMarkdown>{reference}</LessonMarkdown>
    </section>}
    {saveFailed && <p className="lesson-feedback is-retry" role="alert">提交未完成，內容已保留。請再試一次。</p>}
    <div className="lesson-answer-actions">
      <button type="button" onClick={onHint} className="lesson-hint-button"><Lightbulb size={16} />請 AI 協助整理想法</button>
      <button type="button" className="quest-button" disabled={saving || (!completed && !response.trim())} onClick={completed ? onContinue : onSubmit}>
        {completed ? continueLabel : saving ? '提交中…' : '提交討論'}<ArrowRight size={16} aria-hidden="true" />
      </button>
    </div>
  </section>
}

export function ChallengeHeading({ final = false, discussion = false, stage, stars, xp, kicker, title }: { final?: boolean; discussion?: boolean; stage: LessonStage; stars: number; xp: number; kicker?: string; title?: string }) {
  const label = { working: discussion ? '等待提交' : '等待作答', retry: '再試一次', complete: discussion ? '已提交討論' : '本次已完成', review: '已完成 · 複習中' }[stage]
  return <header className="lesson-challenge-heading"><div><span className="quest-kicker">{kicker || (final ? 'FINAL MISSION' : 'YOUR CHALLENGE')}</span><h2>{title || (final ? '綜合任務' : '任務挑戰')}</h2></div><div className="lesson-challenge-meta"><span className={`lesson-state is-${stage}`}>{label}</span>{(stars > 0 || xp > 0) && <span className="lesson-reward-note">首次完成 +{stars} 星星 · +{xp} XP</span>}</div></header>
}
