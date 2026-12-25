// Generated from the production Supabase project (public schema) with the Supabase
// type generator (the same output as `supabase gen types typescript`). Regenerate it
// after applying a migration instead of editing it by hand.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      ai_point_usage_history: {
        Row: {
          balance_after: number | null
          created_at: string
          feature: string
          id: number
          points: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          created_at?: string
          feature: string
          id?: never
          points: number
          user_id: string
        }
        Update: {
          balance_after?: number | null
          created_at?: string
          feature?: string
          id?: never
          points?: number
          user_id?: string
        }
        Relationships: []
      }
      ai_quiz_attempts: {
        Row: {
          id: string
          quiz_id: string
          score: number
          student_name: string
          submitted_at: string
          total: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          quiz_id: string
          score: number
          student_name: string
          submitted_at?: string
          total: number
        }
        Update: {
          id?: string
          quiz_id?: string
          score?: number
          student_name?: string
          submitted_at?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "ai_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_quizzes: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          questions: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          questions: NonNullable<Json>
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          questions?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assignments: {
        Row: {
          created_at: string
          description: string | null
          due_date: string
          feedback: string | null
          id: string
          score: number | null
          status: string
          student_id: string
          subject: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          due_date: string
          feedback?: string | null
          id?: string
          score?: number | null
          status?: string
          student_id: string
          subject: string
          title: string
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          due_date?: string
          feedback?: string | null
          id?: string
          score?: number | null
          status?: string
          student_id?: string
          subject?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          created_at: string
          date: string
          id: string
          notes: string | null
          status: string
          student_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          status: string
          student_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          status?: string
          student_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          created_at: string
          game_assignment_id: string | null
          game_id: string | null
          id: string
          is_user: boolean
          learning_record_id: string | null
          lesson_id: string
          message_content: string
          student_id: string
          student_ref_id: string | null
          timestamp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          is_user: boolean
          learning_record_id?: string | null
          lesson_id: string
          message_content: string
          student_id: string
          student_ref_id?: string | null
          timestamp?: string
        }
        Update: {
          created_at?: string
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          is_user?: boolean
          learning_record_id?: string | null
          lesson_id?: string
          message_content?: string
          student_id?: string
          student_ref_id?: string | null
          timestamp?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_game_assignment_id_fkey"
            columns: ["game_assignment_id"]
            isOneToOne: false
            referencedRelation: "game_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_student_ref_id_fkey"
            columns: ["student_ref_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      classroom_students: {
        Row: {
          classroom_id: string
          joined_at: string
          left_at: string | null
          student_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          classroom_id: string
          joined_at?: string
          left_at?: string | null
          student_id: string
          user_id?: string
        }
        Update: {
          classroom_id?: string
          joined_at?: string
          left_at?: string | null
          student_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "classroom_students_classroom_id_user_id_fkey"
            columns: ["classroom_id", "user_id"]
            isOneToOne: false
            referencedRelation: "classrooms"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "classroom_students_student_id_user_id_fkey"
            columns: ["student_id", "user_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      classrooms: {
        Row: {
          academic_year: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          study_arm: string | null
          study_label: string | null
          term: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          study_arm?: string | null
          study_label?: string | null
          term?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          academic_year?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          study_arm?: string | null
          study_label?: string | null
          term?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      digital_games: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          lesson_ids: string[] | null
          settings: NonNullable<Json>
          team_id: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          lesson_ids?: string[] | null
          settings?: NonNullable<Json>
          team_id?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          url?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          lesson_ids?: string[] | null
          settings?: NonNullable<Json>
          team_id?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "digital_games_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string | null
          description: string | null
          end_date: string
          id: string
          position: number
          priority: string
          start_date: string
          status: string
          tags: Json | null
          team_id: string | null
          title: string
          type: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          end_date: string
          id?: string
          position?: number
          priority: string
          start_date: string
          status: string
          tags?: Json | null
          team_id?: string | null
          title: string
          type: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          end_date?: string
          id?: string
          position?: number
          priority?: string
          start_date?: string
          status?: string
          tags?: Json | null
          team_id?: string | null
          title?: string
          type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      game_assignments: {
        Row: {
          assigned_at: string
          classroom_id: string
          created_at: string
          due_at: string | null
          game_id: string
          id: string
          status: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          classroom_id: string
          created_at?: string
          due_at?: string | null
          game_id: string
          id?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          assigned_at?: string
          classroom_id?: string
          created_at?: string
          due_at?: string | null
          game_id?: string
          id?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_assignments_classroom_id_user_id_fkey"
            columns: ["classroom_id", "user_id"]
            isOneToOne: false
            referencedRelation: "classrooms"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "game_assignments_game_id_user_id_fkey"
            columns: ["game_id", "user_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      game_chat_config: {
        Row: {
          daily_limit: number
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_limit?: number
          id?: boolean
          updated_at?: string
        }
        Update: {
          daily_limit?: number
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      game_chat_device_usage: {
        Row: {
          device_id: string
          last_message_at: string
          message_count: number
          usage_day: string
        }
        ComputedFields: never
        Insert: {
          device_id: string
          last_message_at?: string
          message_count?: number
          usage_day: string
        }
        Update: {
          device_id?: string
          last_message_at?: string
          message_count?: number
          usage_day?: string
        }
        Relationships: []
      }
      game_cover_ai_usage: {
        Row: {
          attempts: number
          last_attempt: string | null
          request_ids: string[]
          usage_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          last_attempt?: string | null
          request_ids?: string[]
          usage_day: string
          user_id: string
        }
        Update: {
          attempts?: number
          last_attempt?: string | null
          request_ids?: string[]
          usage_day?: string
          user_id?: string
        }
        Relationships: []
      }
      guest_chat_messages: {
        Row: {
          created_at: string
          game_id: string
          id: string
          is_user: boolean
          lesson_id: string
          message_content: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          is_user: boolean
          lesson_id: string
          message_content: string
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          is_user?: boolean
          lesson_id?: string
          message_content?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_chat_messages_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_play_stats: {
        Row: {
          answer_attempts: number
          completed_at: string
          created_at: string
          game_id: string
          id: string
          is_final_lesson: boolean
          lesson_id: string
          started_at: string
          time_spent_seconds: number
        }
        ComputedFields: never
        Insert: {
          answer_attempts?: number
          completed_at: string
          created_at?: string
          game_id: string
          id?: string
          is_final_lesson?: boolean
          lesson_id: string
          started_at: string
          time_spent_seconds: number
        }
        Update: {
          answer_attempts?: number
          completed_at?: string
          created_at?: string
          game_id?: string
          id?: string
          is_final_lesson?: boolean
          lesson_id?: string
          started_at?: string
          time_spent_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "guest_play_stats_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
        ]
      }
      leaderboard: {
        Row: {
          completed_at: string
          completion_time_seconds: number
          completion_time_string: string
          game_assignment_id: string | null
          game_id: string | null
          id: string
          stars_earned: number
          started_at: string
          student_id: string
          student_name: string
          student_ref_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completion_time_seconds: number
          completion_time_string: string
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          stars_earned?: number
          started_at?: string
          student_id: string
          student_name: string
          student_ref_id?: string | null
        }
        Update: {
          completed_at?: string
          completion_time_seconds?: number
          completion_time_string?: string
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          stars_earned?: number
          started_at?: string
          student_id?: string
          student_name?: string
          student_ref_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leaderboard_game_assignment_id_fkey"
            columns: ["game_assignment_id"]
            isOneToOne: false
            referencedRelation: "game_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leaderboard_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leaderboard_student_ref_id_fkey"
            columns: ["student_ref_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_analysis_reports: {
        Row: {
          analysis: string
          created_at: string
          id: string
          language: string
          record_count: number
          scope_label: string | null
          student_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis: string
          created_at?: string
          id?: string
          language: string
          record_count?: number
          scope_label?: string | null
          student_id: string
          user_id?: string
        }
        Update: {
          analysis?: string
          created_at?: string
          id?: string
          language?: string
          record_count?: number
          scope_label?: string | null
          student_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_analysis_reports_student_id_user_id_fkey"
            columns: ["student_id", "user_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      learning_records: {
        Row: {
          answer_attempts: number
          completed_at: string
          discussion_response: string | null
          game_assignment_id: string | null
          game_id: string | null
          id: string
          lesson_id: string
          started_at: string
          student_id: string
          student_name: string
          student_ref_id: string | null
          time_spent_seconds: number
        }
        ComputedFields: never
        Insert: {
          answer_attempts?: number
          completed_at: string
          discussion_response?: string | null
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          lesson_id: string
          started_at: string
          student_id: string
          student_name: string
          student_ref_id?: string | null
          time_spent_seconds: number
        }
        Update: {
          answer_attempts?: number
          completed_at?: string
          discussion_response?: string | null
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          lesson_id?: string
          started_at?: string
          student_id?: string
          student_name?: string
          student_ref_id?: string | null
          time_spent_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_records_game_assignment_id_fkey"
            columns: ["game_assignment_id"]
            isOneToOne: false
            referencedRelation: "game_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_records_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_records_student_ref_id_fkey"
            columns: ["student_ref_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_order_mappings: {
        Row: {
          created_at: string | null
          game_id: string
          id: string
          mapping: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          game_id: string
          id?: string
          mapping?: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string | null
          game_id?: string
          id?: string
          mapping?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      lessons: {
        Row: {
          created_at: string | null
          description: string
          duration: number
          genially_link: string | null
          id: string
          level: string
          markdown_content: string | null
          metadata: Json | null
          practice_exercises: Json | null
          teaching_content: string | null
          team_id: string | null
          title: string
          topics: NonNullable<Json>
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description: string
          duration?: number
          genially_link?: string | null
          id?: string
          level?: string
          markdown_content?: string | null
          metadata?: Json | null
          practice_exercises?: Json | null
          teaching_content?: string | null
          team_id?: string | null
          title: string
          topics?: NonNullable<Json>
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string | null
          description?: string
          duration?: number
          genially_link?: string | null
          id?: string
          level?: string
          markdown_content?: string | null
          metadata?: Json | null
          practice_exercises?: Json | null
          teaching_content?: string | null
          team_id?: string | null
          title?: string
          topics?: NonNullable<Json>
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      live_class_survey_responses: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          id: number
          participant_id: string
          survey_id: string
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          created_at?: string
          id?: never
          participant_id: string
          survey_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: never
          participant_id?: string
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_class_survey_responses_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "live_class_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      live_class_surveys: {
        Row: {
          created_at: string
          id: string
          kind: string
          questions: NonNullable<Json>
          session_id: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          questions: NonNullable<Json>
          session_id: string
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          questions?: NonNullable<Json>
          session_id?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_class_surveys_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_poll_votes: {
        Row: {
          created_at: string
          id: string
          option_index: number
          participant_id: string
          poll_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          option_index: number
          participant_id: string
          poll_id: string
        }
        Update: {
          created_at?: string
          id?: string
          option_index?: number
          participant_id?: string
          poll_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "live_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      live_polls: {
        Row: {
          created_at: string
          id: string
          options: NonNullable<Json>
          phase: string
          question: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          options: NonNullable<Json>
          phase?: string
          question: string
          session_id: string
        }
        Update: {
          created_at?: string
          id?: string
          options?: NonNullable<Json>
          phase?: string
          question?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_polls_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_pulse: {
        Row: {
          participant_id: string
          session_id: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          participant_id: string
          session_id: string
          updated_at?: string
          value: number
        }
        Update: {
          participant_id?: string
          session_id?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "live_pulse_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_question_votes: {
        Row: {
          created_at: string
          participant_id: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          participant_id: string
          question_id: string
        }
        Update: {
          created_at?: string
          participant_id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_question_votes_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "live_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_questions: {
        Row: {
          answered: boolean
          created_at: string
          id: string
          lens: string
          participant_id: string
          session_id: string
          text: string
          upvotes: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          answered?: boolean
          created_at?: string
          id?: string
          lens: string
          participant_id: string
          session_id: string
          text: string
          upvotes?: number
          visibility?: string
        }
        Update: {
          answered?: boolean
          created_at?: string
          id?: string
          lens?: string
          participant_id?: string
          session_id?: string
          text?: string
          upvotes?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_questions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_recording_segments: {
        Row: {
          duration_seconds: number
          error: string | null
          idx: number
          recording_id: string
          start_seconds: number
          status: string
          transcript: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          duration_seconds: number
          error?: string | null
          idx: number
          recording_id: string
          start_seconds: number
          status: string
          transcript?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          duration_seconds?: number
          error?: string | null
          idx?: number
          recording_id?: string
          start_seconds?: number
          status?: string
          transcript?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_recording_segments_recording_id_fkey"
            columns: ["recording_id"]
            isOneToOne: false
            referencedRelation: "live_recordings"
            referencedColumns: ["id"]
          },
        ]
      }
      live_recordings: {
        Row: {
          created_at: string
          duration_seconds: number
          id: string
          notes: Json | null
          notes_generated_at: string | null
          session_id: string | null
          slide_marks: NonNullable<Json>
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number
          id?: string
          notes?: Json | null
          notes_generated_at?: string | null
          session_id?: string | null
          slide_marks?: NonNullable<Json>
          status?: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number
          id?: string
          notes?: Json | null
          notes_generated_at?: string | null
          session_id?: string | null
          slide_marks?: NonNullable<Json>
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_recordings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      live_sessions: {
        Row: {
          active_poll_id: string | null
          created_at: string
          deck_page: number
          deck_url: string | null
          id: string
          join_code: string
          prepared_polls: NonNullable<Json>
          presentation: NonNullable<Json>
          share_deck_after_close: boolean
          status: string
          timer: Json | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_poll_id?: string | null
          created_at?: string
          deck_page?: number
          deck_url?: string | null
          id?: string
          join_code: string
          prepared_polls?: NonNullable<Json>
          presentation?: NonNullable<Json>
          share_deck_after_close?: boolean
          status?: string
          timer?: Json | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_poll_id?: string | null
          created_at?: string
          deck_page?: number
          deck_url?: string | null
          id?: string
          join_code?: string
          prepared_polls?: NonNullable<Json>
          presentation?: NonNullable<Json>
          share_deck_after_close?: boolean
          status?: string
          timer?: Json | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_sessions_active_poll_fkey"
            columns: ["active_poll_id"]
            isOneToOne: false
            referencedRelation: "live_polls"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          plan: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          plan?: string
          role?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          plan?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      progress: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          score: number
          student_id: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          score: number
          student_id: string
          subject: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          score?: number
          student_id?: string
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      question_counts: {
        Row: {
          created_at: string
          game_assignment_id: string | null
          game_id: string | null
          id: string
          learning_record_id: string
          lesson_id: string
          question_count: number
          student_id: string
          student_ref_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          learning_record_id: string
          lesson_id: string
          question_count?: number
          student_id: string
          student_ref_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          game_assignment_id?: string | null
          game_id?: string | null
          id?: string
          learning_record_id?: string
          lesson_id?: string
          question_count?: number
          student_id?: string
          student_ref_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_counts_game_assignment_id_fkey"
            columns: ["game_assignment_id"]
            isOneToOne: false
            referencedRelation: "game_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_counts_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_counts_student_ref_id_fkey"
            columns: ["student_ref_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          created_at: string
          email: string | null
          external_id: string | null
          grade: number | null
          id: string
          last_login: string | null
          login_code: string | null
          name: string
          status: string
          subjects: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          external_id?: string | null
          grade?: number | null
          id?: string
          last_login?: string | null
          login_code?: string | null
          name: string
          status?: string
          subjects?: string[]
          user_id?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          external_id?: string | null
          grade?: number | null
          id?: string
          last_login?: string | null
          login_code?: string | null
          name?: string
          status?: string
          subjects?: string[]
          user_id?: string
        }
        Relationships: []
      }
      teacher_ai_points: {
        Row: {
          balance: number
          period: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          period?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          period?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      teacher_ai_usage: {
        Row: {
          last_attempt_at: string
          request_count: number
          usage_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_attempt_at?: string
          request_count?: number
          usage_day?: string
          user_id: string
        }
        Update: {
          last_attempt_at?: string
          request_count?: number
          usage_day?: string
          user_id?: string
        }
        Relationships: []
      }
      team_members: {
        Row: {
          created_at: string
          invited_by: string | null
          role: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invited_by?: string | null
          role?: string
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          role?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      leaderboard_best_scores: {
        Row: {
          completed_at: string | null
          completion_time_seconds: number | null
          completion_time_string: string | null
          rank: number | null
          stars_earned: number | null
          started_at: string | null
          student_id: string | null
          student_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      leaderboard_view: {
        Row: {
          completed_at: string | null
          completion_time_seconds: number | null
          completion_time_string: string | null
          id: string | null
          rank: number | null
          stars_earned: number | null
          started_at: string | null
          student_id: string | null
          student_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      learning_records_view: {
        Row: {
          answer_attempts: number | null
          completed_at_taipei: string | null
          discussion_response: string | null
          game_id: string | null
          id: string | null
          lesson_id: string | null
          started_at_taipei: string | null
          student_id: string | null
          student_name: string | null
          student_ref_id: string | null
          time_spent_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          answer_attempts?: number | null
          completed_at_taipei?: never
          discussion_response?: string | null
          game_id?: string | null
          id?: string | null
          lesson_id?: string | null
          started_at_taipei?: never
          student_id?: string | null
          student_name?: string | null
          student_ref_id?: string | null
          time_spent_seconds?: number | null
        }
        Update: {
          answer_attempts?: number | null
          completed_at_taipei?: never
          discussion_response?: string | null
          game_id?: string | null
          id?: string | null
          lesson_id?: string | null
          started_at_taipei?: never
          student_id?: string | null
          student_name?: string | null
          student_ref_id?: string | null
          time_spent_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_records_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "digital_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_records_student_ref_id_fkey"
            columns: ["student_ref_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _first_exercise: { Args: { p_exercises: Json }; Returns: Json }
      _is_final_lesson: {
        Args: { p_game_id: string; p_lesson_id: string }
        Returns: boolean
      }
      _js_trim: { Args: { p_value: string }; Returns: string }
      _live_poll_tally: {
        Args: { p_option_count: number; p_poll_id: string }
        Returns: number[]
      }
      _public_exercises: { Args: { p_exercises: Json }; Returns: Json }
      add_team_member_by_id: {
        Args: { p_user_id: string }
        Returns: {
          role: string
          user_id: string
        }[]
      }
      ai_points_monthly_grant: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      attach_lesson_chat_messages: {
        Args: { p_learning_record_id: string; p_student_ref_id: string }
        Returns: number
      }
      cast_live_poll_vote: {
        Args: {
          p_option_index: number
          p_participant_id: string
          p_poll_id: string
        }
        Returns: {
          vote_counts: number[]
          vote_total: number
        }[]
      }
      charge_ai_points_with_history: {
        Args: { p_cost: number; p_feature: string; p_user: string }
        Returns: boolean
      }
      check_lesson_answer: {
        Args: {
          p_answer: string
          p_game_id: string
          p_lesson_id: string
          p_reveal?: boolean
        }
        Returns: Json
      }
      claim_game_chat_message: {
        Args: { p_device_id: string }
        Returns: string
      }
      claim_game_cover_generation: {
        Args: { p_request_id: string }
        Returns: string
      }
      claim_teacher_ai_generation: { Args: { p_kind: string }; Returns: string }
      clear_live_session_activity: {
        Args: { p_pulse: boolean; p_questions: boolean; p_session_id: string }
        Returns: undefined
      }
      control_live_presentation: {
        Args: { p_command: Json; p_session_id: string }
        Returns: Json
      }
      create_team: { Args: { p_name?: string }; Returns: string }
      current_team_id: { Args: Record<PropertyKey, never>; Returns: string }
      deduct_ai_points: {
        Args: { p_cost: number; p_user: string }
        Returns: number
      }
      get_ai_points_balance: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          monthly_grant: number
          period: string
        }[]
      }
      get_assignment_player_rank: {
        Args: {
          p_game_assignment_id?: string
          p_game_id: string
          p_student_ref_id: string
        }
        Returns: number
      }
      get_game_chat_daily_limit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_game_player_rank: {
        Args: { p_game_id?: string; p_student_ref_id: string }
        Returns: number
      }
      get_latest_assignment_learning_record_id: {
        Args: {
          p_game_assignment_id?: string
          p_game_id: string
          p_lesson_id: string
          p_student_ref_id: string
        }
        Returns: string
      }
      get_latest_learning_record_id: {
        Args: {
          p_game_id?: string
          p_lesson_id: string
          p_student_ref_id: string
        }
        Returns: string
      }
      get_live_poll_tally: {
        Args: { p_poll_id: string }
        Returns: {
          vote_counts: number[]
          vote_total: number
        }[]
      }
      get_live_presentation: { Args: { p_code: string }; Returns: Json }
      get_live_pulse_summary: {
        Args: { p_session_id: string }
        Returns: {
          pulse_average: number
          pulse_counts: number[]
          pulse_total: number
        }[]
      }
      get_live_questions: {
        Args: { p_participant_id?: string; p_session_id: string }
        Returns: {
          created_at: string
          id: string
          is_mine: boolean
          lens: string
          text: string
          upvotes: number
          visibility: string
        }[]
      }
      get_live_questions_for_owner: {
        Args: { p_session_id: string }
        Returns: {
          created_at: string
          id: string
          lens: string
          text: string
          upvotes: number
          visibility: string
        }[]
      }
      get_live_session_by_code: {
        Args: { p_code: string }
        Returns: {
          active_poll_id: string
          deck_page: number
          deck_url: string
          poll_options: Json
          poll_question: string
          pulse_average: number
          pulse_counts: number[]
          pulse_total: number
          session_id: string
          status: string
          title: string
          vote_counts: number[]
          vote_total: number
        }[]
      }
      get_live_timer: { Args: { p_code: string }; Returns: Json }
      get_my_guest_play_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          avg_time_seconds: number
          game_id: string
          play_count: number
          total_time_seconds: number
        }[]
      }
      get_open_live_class_surveys: {
        Args: { p_code: string }
        Returns: {
          id: string
          title: string
        }[]
      }
      get_public_assignment_leaderboard: {
        Args: { p_game_assignment_id?: string; p_game_id: string }
        Returns: {
          completion_time_seconds: number
          completion_time_string: string
          game_id: string
          rank: number
          student_id: string
          student_name: string
        }[]
      }
      get_public_game_leaderboard: {
        Args: { p_game_id?: string }
        Returns: {
          completion_time_seconds: number
          completion_time_string: string
          game_id: string
          rank: number
          student_id: string
          student_name: string
        }[]
      }
      get_public_game_manifest: { Args: { p_game_id: string }; Returns: Json }
      get_public_lesson: { Args: { p_lesson_id: string }; Returns: Json }
      get_public_live_class_survey: {
        Args: { p_code: string; p_survey_id: string }
        Returns: {
          id: string
          questions: Json
          title: string
        }[]
      }
      get_public_quiz: {
        Args: { p_quiz_id: string }
        Returns: {
          id: string
          questions: Json
          title: string
        }[]
      }
      get_student_completed_lessons: {
        Args: {
          p_game_assignment_id?: string
          p_game_id: string
          p_student_ref_id: string
        }
        Returns: string[]
      }
      has_unlimited_ai_points: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      increment_game_question_count: {
        Args: {
          p_increment?: number
          p_learning_record_id: string
          p_student_ref_id: string
        }
        Returns: number
      }
      invite_team_member: {
        Args: { p_email: string }
        Returns: {
          role: string
          user_id: string
        }[]
      }
      is_active_game: { Args: { p_game_id: string }; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_live_session_recording: { Args: { p_code: string }; Returns: boolean }
      is_team_member: { Args: { p_team_id: string }; Returns: boolean }
      list_team_members: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          joined_at: string
          member_user_id: string
          role: string
        }[]
      }
      live_session_shares_deck: { Args: { p_code: string }; Returns: boolean }
      live_survey_questions_valid: {
        Args: { questions: Json }
        Returns: boolean
      }
      moderate_live_question: {
        Args: { p_question_id: string; p_visibility: string }
        Returns: {
          id: string
          visibility: string
        }[]
      }
      remove_live_poll: { Args: { p_session_id: string }; Returns: undefined }
      remove_team_member: { Args: { p_user_id: string }; Returns: undefined }
      resolve_game_id_for_lesson: {
        Args: { p_lesson_id: string }
        Returns: string
      }
      set_game_chat_daily_limit: { Args: { p_limit: number }; Returns: number }
      set_live_pulse: {
        Args: {
          p_participant_id: string
          p_session_id: string
          p_value: number
        }
        Returns: {
          pulse_average: number
          pulse_counts: number[]
          pulse_total: number
        }[]
      }
      share_my_digital_games_with_team: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      share_my_events_with_team: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      share_my_feedback_with_team: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      share_my_lessons_with_team: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      submit_live_class_survey: {
        Args: {
          p_answers: Json
          p_code: string
          p_participant_id: string
          p_survey_id: string
        }
        Returns: string
      }
      submit_live_question: {
        Args: {
          p_lens: string
          p_participant_id: string
          p_session_id: string
          p_text: string
        }
        Returns: {
          created_at: string
          id: string
          lens: string
          text: string
          upvotes: number
          visibility: string
        }[]
      }
      submit_public_quiz_attempt: {
        Args: { p_answers: Json; p_quiz_id: string; p_student_name: string }
        Returns: {
          score: number
          total: number
        }[]
      }
      upvote_live_question: {
        Args: { p_participant_id: string; p_question_id: string }
        Returns: {
          upvotes: number
        }[]
      }
      verify_student_assignment_login_code: {
        Args: { p_assignment_id: string; p_code: string; p_game_id: string }
        Returns: {
          classroom_name: string
          grade: number
          student_id: string
          student_name: string
        }[]
      }
      verify_student_game_login_code: {
        Args: { p_assignment_id?: string; p_code: string; p_game_id: string }
        Returns: {
          assignment_count: number
          classroom_name: string
          game_assignment_id: string
          grade: number
          student_display_name: string
          student_id: string
          student_name: string
        }[]
      }
      verify_student_login_code: {
        Args: { p_code: string }
        Returns: {
          grade: number
          student_id: string
          student_name: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
