export interface PracticeExercise {
  question: string;
  answer: string;
  explanation: string;
}

export interface Lesson {
  id: string;
  title: string;
  description: string;
  duration: number;
  level: string;
  topics: string[];
  genially_link: string;
  teaching_content: string;
  practice_exercises: PracticeExercise[];
  created_at: string;
  markdown_content?: string; // 新增 markdown_content 欄位
  metadata?: Record<string, unknown>;
}
