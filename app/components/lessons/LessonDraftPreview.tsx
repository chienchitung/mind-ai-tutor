"use client";
import { useWatch, type Control } from "react-hook-form";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, BookOpen, CheckCircle2, Gamepad2, Sparkles, Target } from "lucide-react";
import { interactiveMaterialUrl, lessonTabs, type LessonChallengeType, type LessonLearningFlow } from "@/game-engine/src/lib/lesson-presentation";
import { lessonCardSummary } from "@/lib/lesson-card-summary";

export interface LessonEditorValues {
  title: string;
  cardDescription: string;
  duration: number;
  level: string;
  topics: string;
  markdownContent: string;
  teachingContent: string;
  showInteractiveMaterial: boolean;
  geniallyLink: string;
  learningFlow: LessonLearningFlow;
  challengeType: LessonChallengeType;
  learningObjective: string;
  mentorMessage: string;
  practiceExercises: {
    question: string;
    answer: string;
    explanation: string;
  }[];
}

// This preview reflects the current draft rather than the stale saved lesson.
export function LessonDraftPreview({
  control,
  role,
}: {
  control: Control<LessonEditorValues>;
  role: 'intro' | 'standard' | 'final';
}) {
  const { language } = useLanguage();
  const [title, summary, markdown, duration, level, topics, objective, showInteractive, geniallyLink, flow, exercises, mentorMessage, challengeType] = useWatch({
    control,
    name: ["title", "cardDescription", "markdownContent", "duration", "level", "topics", "learningObjective", "showInteractiveMaterial", "geniallyLink", "learningFlow", "practiceExercises", "mentorMessage", "challengeType"],
  });
  const zh = language === "zh-TW";
  const cardSummary = summary.trim() || ((markdown.trim() || title.trim()) && lessonCardSummary(markdown, title.trim() || (zh ? '本課程' : 'this lesson'), zh));
  const levels: Record<string, string> = {
    Beginner: "初級",
    Intermediate: "中級",
    Advanced: "高級",
  };
  const interactiveUrl = interactiveMaterialUrl(geniallyLink);
  const hasInteractive = showInteractive && Boolean(interactiveUrl);
  const intro = role === 'intro';
  const final = role === 'final';
  const discussion = challengeType === 'discussion';
  const [firstTab] = lessonTabs({ intro, final, flow, interactive: hasInteractive, challengeType });
  const material = { icon: Gamepad2, text: zh ? '查看互動教材' : 'Open the interactive material' };
  const mission = { icon: Target, text: discussion
    ? (zh ? '先閱讀討論題' : 'Read the discussion question first')
    : (zh ? '先嘗試任務' : 'Try the mission first') };
  const readings = [
    { icon: BookOpen, text: zh ? '閱讀教材' : 'Read the materials' },
    ...(hasInteractive && !final ? [material] : []),
  ];
  const steps = [
    ...(firstTab === 'content'
      ? [...readings, ...(final && hasInteractive ? [material] : [])]
      : [firstTab === 'game' ? material : mission, ...readings]),
    {
      icon: CheckCircle2,
      text: discussion
        ? (zh ? '提交自己的觀點，完成關卡' : 'Submit your perspective to complete the mission')
        : intro
        ? (zh ? '確認完成前導課程' : 'Confirm completion of the introduction')
        : (zh ? `完成理解檢查（${exercises?.length || 0} 題）` : `Complete the check (${exercises?.length || 0})`),
    },
  ];
  return (
    <details className="rounded-xl border border-border/70 p-4 sm:p-5">
      <summary className="cursor-pointer text-sm font-medium">
        {zh
          ? "學生任務流程 · 即時預覽"
          : "Student mission flow · Live preview"}
      </summary>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.7fr)]">
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{Number.isFinite(duration) ? duration : "—"} {zh ? "分鐘" : "min"}</span>
            <Badge variant="outline">{zh ? (levels[level] ?? level) : level}</Badge>
            {String(topics || "").split(/[,，]/).map((topic) => topic.trim()).filter(Boolean).map((topic, i) => <Badge key={i} variant="secondary">{topic}</Badge>)}
          </div>
          <h3 className="break-words text-lg font-semibold">{title || (zh ? "課程名稱" : "Lesson title")}</h3>
          <p className="break-words text-sm leading-6 text-muted-foreground">{cardSummary || (zh ? "摘要會在加入教材後自動帶入。" : "A summary will appear after you add material.")}</p>
          {objective && <div className="flex gap-3 rounded-lg border border-primary/15 bg-primary/5 p-3 text-sm">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div><span className="text-xs font-medium text-muted-foreground">{zh ? "完成目標" : "Outcome"}</span><p className="mt-1 leading-6">{objective}</p></div>
          </div>}
          {mentorMessage && <div className="flex gap-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><Sparkles className="mt-0.5 h-4 w-4 shrink-0" /><p className="leading-6">AI 助教：{mentorMessage}</p></div>}
        </div>

        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{zh ? "學生操作順序" : "Student sequence"}</p>
          <ol className={`mt-4 space-y-2${interactiveUrl ? ' min-h-[11.5rem]' : ''}`}>
            {steps.map(({ icon: Icon, text }, index, items) => (
              <li key={text} className="flex min-h-10 items-center gap-3 text-sm">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted"><Icon className="h-3.5 w-3.5" /></span>
                <span className="flex-1">{text}</span>
                {index < items.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
              </li>
            ))}
          </ol>
          {discussion && exercises?.[0]?.question.trim() && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{exercises[0].question}</p>}
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {zh
          ? "預覽不會自動發布，完成後請儲存變更。"
          : "Preview does not publish changes. Save when ready."}
      </p>
    </details>
  );
}
