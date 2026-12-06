import type { LessonOverride } from "@/components/lessons/LessonOrderManager";
import type { GameVisualTemplate } from "@/game-engine/src/types/game";

export interface Lesson {
  id: string;
  title: string;
  description: string;
  duration: number;
  level: string;
}

export interface DigitalGame {
  id: string;
  title: string;
  description: string;
  url: string;
  thumbnail_url?: string;
  lesson_ids?: string[];
  created_at: string;
  user_id: string;
  is_active?: boolean;
  settings?: {
    theme?: { template?: GameVisualTemplate; [key: string]: unknown };
    lessonOverrides?: Record<string, LessonOverride>;
    [key: string]: unknown;
  };
}
