# Supabase 資料庫結構說明

專案：MindAiTutor（`vuibtitfdhzoxsytzrjo`）。以下依功能分組列出 `public` schema 目前的所有資料表，說明每張表儲存什麼、由誰寫入/讀取，以及跟哪些表關聯。

> 最後對照正式資料庫：2026-11-30（39 張資料表、3 個檢視表）。新增或移除資料表、改變誰能讀寫時請一併更新。整體權限模型見 [`architecture.md`](./architecture.md)。

## 帳號與團隊

### `profiles`
每個 Supabase Auth 使用者（老師/管理員）對應一筆個人資料。`role`（`admin` / `teacher` / `student`）是全站權限判斷的核心欄位——`is_admin()` 這個 function 就是查這張表，`/admin` 頁面、老師後台的存取控制都靠它。`plan`（`free` / `pro` / `enterprise`）決定是否享有無限 AI 點數（`has_unlimited_ai_points()` = 管理員或 `plan = 'enterprise'`）。`role`、`plan` 這兩個欄位都由 `profiles_prevent_role_escalation` 觸發器保護，一般使用者無法透過前端直接把自己改成管理員或企業方案。

### `teams` / `team_members`
團隊工作區功能。一個 `teams` 有一個 `owner_id`；`team_members` 記錄誰屬於哪個團隊、角色是 `owner` 還是 `member`。`events`、`lessons`、`feedback`、`digital_games` 都有 `team_id` 欄位，讓同團隊成員可以共用這些資料，而不是各自獨立。

## 老師教學管理（主站 mindaitutor.com）

### `students`
老師的學生名冊。`external_id` 保存學校既有的學號或研究編號；學生從班級專屬活動網址進入後，輸入這個自己已知的編號即可連結身分，不需要註冊網站帳號。`login_code` 保留作為忘記編號或特殊狀況使用的備用登入碼。`email` 為選填欄位。

### `classrooms` / `classroom_students`
老師建立的正式班級與班級名單。學生與班級是多對多關係，同一位學生可以加入不同學期或不同研究群組。`study_label` 用來標示同一項實驗，`study_arm` 可填「實驗組」、「對照組」或其他分組名稱；這兩個欄位只負責研究標記，不會改變學生權限。

日常操作以封存為主；封存會保留名單、活動與報告並可重新啟用。永久移除只允許用於已封存班級：刪除班級、名單關係及活動指派，但學生與學習紀錄保留，紀錄上的 `game_assignment_id` 會因外鍵 `ON DELETE SET NULL` 而失去班級分類。

### `game_assignments`
把一款數位遊戲指派給特定班級的教學活動。每次指派都有獨立 `id`，班級專屬網址會帶入 `?assignment=<id>`。因此同一個 `digital_games.id` 同時提供給兩個班級時，學習紀錄與排行榜仍可依 `game_assignment_id` 分開分析。若學生從一般遊戲網址登入，系統只會在該學生對這款遊戲恰好有一個有效班級活動時自動補上 assignment；沒有符合活動時保持未分類，同時符合多個活動時則要求使用班級專屬連結，避免誤歸班級。既有歷史資料不會被回填猜測。

### `lessons`
老師建立的課程內容：標題、教學內容、練習題（題目、答案、解析）、Genially 連結等。數位遊戲的關卡內容就來自這張表。

學生端不能直接讀這張表（`lessons_select_anon` 已由 migration `20261129150000` 移除）。學生只能透過 `get_public_game_manifest`／`get_public_lesson` 讀到**啟用中遊戲**的關卡，而且練習題只有題目；答案由 `check_lesson_answer` 在伺服器比對。

### `events`
老師個人的看板/行事曆任務（課程、工作坊、培訓、會議等），有狀態（待辦/進行中/完成）與優先度。

### `feedback`
學生對課程的意見回饋，含 1-5 星評分。

### `assignments`
指派給個別學生的作業（科目、標題、截止日、分數、狀態）。

### `attendance`
學生每日出缺席記錄（出席/缺席/遲到）。

### `progress`
單一學生在某科目的分數/備註記錄，是較簡易的進度追蹤（跟下面數位遊戲用的 `learning_records`是不同機制，這個較像傳統成績登記）。

## AI 測驗

### `ai_quizzes`
老師建立的 AI 測驗題組（標題、題目陣列、是否公開）。

### `ai_quiz_attempts`
學生作答某份公開測驗的紀錄（姓名、得分、總分、提交時間）。

## 數位遊戲（game-engine，`mindaitutor.com/games/*`）

### `digital_games`
老師建立的「數位遊戲」活動本身，`id` 就是遊戲網址列的 `gameId`。`lesson_ids` 是關卡成員與順序的唯一來源。`settings`（jsonb）裡包含：
- `theme.template`：8 種視覺樣板（discovery / neo-brutal / arcade / forest-camp / arcane-archive / orbital-lab / city-district / story-gallery）。
- `tutorPrompt`：AI 助教的提示詞。
- `rewards`：獎勵設定。
- `lessonOverrides`：各關在這款遊戲裡的編號、角色（前導／一般／最終挑戰）、短摘要與任務情境。

**切換樣板只是改 `settings.theme.template`，同一個 `digital_games.id` 不會變**，所以下面所有以 `game_id` 追蹤的資料，換樣板不會被拆散成不同遊戲的紀錄。

### `learning_records`（檢視表 `learning_records_view`）
**已連結身份**的學生完成某一關的紀錄（開始/完成時間、花費秒數、提交答案次數）。只在完成關卡時寫入，前導課程不寫入；還在做的關卡沒有紀錄。報告頁讀的是 `learning_records_view`（附台北時間欄位）。學生可在班級專屬連結輸入學號／研究編號，或使用備用登入碼來連結名冊；訪客模式完全不會寫進來。從班級專屬連結進入時會一併保存 `game_assignment_id`，資料庫觸發器會驗證遊戲與班級相符，而且學生仍是該班級的有效成員。

### `leaderboard`（檢視表 `leaderboard_view`、`leaderboard_best_scores`）
遊戲排行榜，同樣只有已連結身份的學生完成整個遊戲後才會寫入。學生端透過 `get_public_*_leaderboard`、`get_*_player_rank` 讀取。

### `chat_messages`
已連結身份的學生與 Ellis AI 助教的對話。**每則訊息送出時就寫入**，這時 `learning_record_id` 是 null。學生完成該關卡後，`attach_lesson_chat_messages` 會把這位學生在該關卡（同遊戲、同班級）尚未連結的訊息，連到新的學習紀錄，並累加 `question_counts`。所以還沒完成關卡的學生，老師也看得到他問了什麼，報告會標上「這關還沒完成」。

只傳圖片的提問會存成「（傳送了一張圖片）」，圖片本身不保存；超過 10,000 字的訊息會截短。

### `guest_chat_messages`
訪客模式（沒有連結身份）的對話，去識別化：只記錄遊戲、關卡、內容，不含學生資訊。只有遊戲建立者看得到。

### `question_counts`
已連結身份的學生在某次學習記錄裡，向 AI 助教提問的次數統計。

### `guest_play_stats`
**訪客模式（沒有登入代碼）**的匿名遊戲統計，不含學生姓名/ID，只有遊戲建立者（老師）看得到，是 `learning_records`/`leaderboard` 的匿名對應版本。

### `lesson_order_mappings`
**舊版**的關卡順序對照表（JSON），只給最早的 Excel Master 入口相容用。新遊戲的關卡與順序以 `digital_games.lesson_ids` 為準，各關設定在 `digital_games.settings.lessonOverrides`。

### `game_chat_device_usage`
Ellis AI 助教的**每裝置每日提問上限**防濫用計數，用瀏覽器產生的裝置 UUID 當 key，跟學生身份完全無關，單純防止單一瀏覽器洗版。上限數字存在 `game_chat_config`（見下方）。

### `game_chat_config`
單一設定列，存放 `game_chat_device_usage` 的每日上限數字，可在主站 `/admin` 頁面直接調整。

## AI 用量與防濫用（老師端）

### `teacher_ai_usage`
老師使用 AI 生成功能（測驗/練習題/學習分析）的每日次數與冷卻時間計數器，純防爆量閘門，不限制總量。

### `teacher_ai_points`
每月 AI 點數帳本（餘額、當期月份），疊加在 `teacher_ai_usage` 之上，讓免費方案老師每月有固定點數額度可用（測驗/練習題/分析/遊戲封面各有不同點數成本）。管理員帳號或 `profiles.plan = 'enterprise'` 的帳號完全不會用到這張表——`deduct_ai_points()`/`get_ai_points_balance()` 會先呼叫 `has_unlimited_ai_points()`，是的話直接跳過扣點，前端顯示「無限」而不是點數進度條。

### `game_cover_ai_usage`
AI 生成遊戲封面圖片的每日次數/冷卻限制，並記錄已處理過的 request id 避免重複扣點。

### `learning_analysis_reports`
報告頁「AI 學習分析」產生的報告（分析內容、語言、範圍說明、根據幾筆紀錄），讓老師之後可以再看，不用重新扣點產生。

## 課堂即時模式（Live Session）

### `live_sessions`
一場即時課堂的主表：加入代碼（6 碼）、狀態（開啟/暫停/關閉）、簡報 PDF 與目前頁碼、投影畫面狀態（`presentation`）、事先準備好的投票（`prepared_polls`）、課堂計時器（`timer`）、結束後是否分享簡報給學生。

### `live_polls`
某場即時課堂建立的投票（題目、選項陣列、階段：草稿/開放/關閉/顯示結果）。

### `live_poll_votes`
學生對某個投票的作答紀錄。

### `live_pulse`
即時課堂的「心情/理解度」溫度計，學生即時回報 1-5 的數值。

### `live_questions`
即時課堂的學生提問（文字、分類 lens：釐清/共鳴/銜接/收藏、是否公開、按讚數、是否已回答）。

### `live_question_votes`
對某則即時提問的按讚紀錄。

### `live_recordings` / `live_recording_segments`
課堂錄音：一場錄音（標題、長度、投影片切換時間點、AI 整理的課後筆記）與它的分段（每段的開始時間、長度、逐字稿、處理狀態）。音檔放在私有的 `live-recordings` 儲存桶。

## 外部串接（Integrations）

### `systeme_integrations`
每位老師一筆，儲存 Systeme.io 課程串接用的 `webhook_token`（放在 webhook 網址裡，識別是哪位老師）與 `webhook_secret`（驗證 `x-systeme-signature` HMAC 簽章）。老師在 `/settings` 的「串接」分頁取得自己的網址與金鑰，貼到 Systeme.io 的 Workflow「Send Webhook」動作裡。

### `systeme_course_events`
Systeme.io 課程事件的原始紀錄（學生註冊課程／完成一堂課／完成模組／完成整門課程），由 `app/api/webhooks/systeme/[token]/route.ts` 寫入，一律用 service role key（略過 RLS，因為外部 webhook 沒有登入 session）。`student_id` 是用事件裡的 email 去比對該老師的 `students.email`，比對不到就先留 null（之後老師把學生加進名冊，也不會回頭補連過去的紀錄，跟 `login_code` 的設計是同一個原則）。`raw_payload` 存完整原始 JSON，方便之後需要更細的欄位時回頭解析。

---

## 學生端可呼叫的函式（RPC）

學生和訪客用公開金鑰，不能直接讀老師的資料表，只能呼叫這些 `SECURITY DEFINER` 函式。每支函式自己檢查範圍：

| 用途 | 函式 |
| --- | --- |
| 讀遊戲 | `get_public_game_manifest`（啟用中遊戲的關卡，題目不含答案）、`get_public_lesson`（舊版入口用，同樣不含答案） |
| 作答 | `check_lesson_answer`（伺服器比對；答對或要求看解答時才回傳解析，最終挑戰不給） |
| 學生身分 | `verify_student_login_code`、`verify_student_game_login_code`、`verify_student_assignment_login_code` |
| 進度、紀錄 | `get_student_completed_lessons`、`get_latest_learning_record_id`、`get_latest_assignment_learning_record_id`、`increment_game_question_count`、`attach_lesson_chat_messages` |
| 排行榜 | `get_public_game_leaderboard`、`get_public_assignment_leaderboard`、`get_game_player_rank`、`get_assignment_player_rank` |
| AI 助教上限 | `claim_game_chat_message`、`get_game_chat_daily_limit` |
| 即時課堂 | `get_live_session_by_code`、`get_live_presentation`、`get_live_questions`、`get_live_poll_tally`、`get_live_pulse_summary`、`get_live_timer`、`submit_live_question`、`upvote_live_question`、`cast_live_poll_vote`、`set_live_pulse`、`is_live_session_recording`、`live_session_shares_deck` |
| 公開測驗 | `get_public_quiz`、`submit_public_quiz_attempt` |

新增這類函式時，要 `revoke all ... from public` 再 `grant execute` 給需要的角色；只給其他函式內部使用的輔助函式（名稱以 `_` 開頭）不要開放給 `anon`。

## Storage

| 儲存桶 | 公開 | 內容 |
| --- | --- | --- |
| `game-covers` | 是 | 遊戲封面（見 [`game-covers.md`](./game-covers.md)） |
| `live-decks` | 是 | 即時課堂的簡報 PDF |
| `live-recordings` | 否 | 課堂錄音音檔，只有老師本人能讀 |

## 附註：切換樣板不影響資料追蹤

樣板（`digital_games.settings.theme.template`）只是同一列資料裡的一個欄位，**不會**產生新的 `game_id`。所以切換樣板後，`learning_records`、`leaderboard`、`chat_messages`、`question_counts` 仍會歸屬到同一個 `game_id`。
