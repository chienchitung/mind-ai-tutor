# 系統架構

MindAiTutor 的整體架構：有哪些部分、資料怎麼流動、誰能讀寫什麼。這份文件描述**目前**的系統；個別功能的設計細節見 [`docs/README.md`](./README.md) 列出的文件。

最後整理：2026-11-30。改動架構（新增服務、資料表群組、權限模型、部署方式）時請一併更新。

## 全貌

```mermaid
flowchart LR
  subgraph Browser["瀏覽器"]
    T["老師<br/>mindaitutor.com"]
    S["學生<br/>mindaitutor.com/games/…<br/>/live/… /quiz/…"]
  end

  subgraph Vercel
    M["主站（Next.js）<br/>專案根目錄"]
    G["game-engine（Next.js）<br/>game-engine/ ・ basePath /games"]
  end

  subgraph Supabase
    A["Auth"]
    DB[("Postgres<br/>RLS + RPC")]
    RT["Realtime"]
    ST["Storage<br/>game-covers ・ live-decks ・ live-recordings"]
  end

  GM["Google Gemini"]

  T --> M
  S -->|"/games/* 由主站 rewrite 轉發"| M
  M -->|rewrite| G
  M --> A & DB & RT & ST
  G -->|"公開金鑰 + RPC"| DB
  M -->|伺服器端| GM
  G -->|"伺服器端 /games/api/chat"| GM
```

| 部分 | 位置 | 負責 |
| --- | --- | --- |
| 主站 | 專案根目錄（`app/`、`lib/`） | 老師端所有功能、即時課堂的學生頁、公開測驗頁、所有需要登入的 API |
| game-engine | `game-engine/` | 學生玩的數位遊戲：3D 島嶼地圖、關卡、AI 助教 Ellis |
| Supabase | 雲端（專案 `vuibtitfdhzoxsytzrjo`） | 帳號、資料庫、權限（RLS）、即時通訊、檔案 |
| Gemini | Google | 出題、練習題、學習分析、遊戲封面、遊戲內 AI 助教 |

兩個 Next.js 專案在 Vercel 上是**兩個獨立的 Project**，各自建置、各自的環境變數。主站 `next.config.ts` 的 `rewrites()` 把 `mindaitutor.com/games/*` 轉發到 game-engine（`GAME_ENGINE_ORIGIN`），所以學生看到的是同一個網域。兩邊都從 GitHub `master` 自動部署。

## 主站

- **頁面**（`app/`）：`dashboard`、`students`、`classrooms`、`lessons`、`digital-games`、`ai-quiz`、`events`、`feedback`、`activities`、`reports`、`live`、`classroom-tools`、`settings`、`profile`、`subscription`、`admin`。
- **登入守門**：`proxy.ts` 的 `PROTECTED_PATHS` 列出需要登入的頁面，沒登入會被導到登入頁。清單以外的頁面刻意開放給匿名使用者，例如 `/live/[code]` 加入頁、`/quiz/[id]` 公開測驗。新增需要登入的頁面時，要同時加進這份清單和 `config.matcher`。
- **API**（`app/api/`）：
  - `gemini/*`：出題、練習題、學習分析，會在伺服器端驗證登入並扣 AI 點數（`claim_teacher_ai_generation`、`deduct_ai_points`）。
  - `game-covers/generate`：AI 遊戲封面，見 [`ai-game-cover.md`](./ai-game-cover.md)。
  - `live-sessions/*`、`live-decks`、`live-recordings/*`：老師端課堂操作。`live/[code]/*` 是學生端：加入、投票、提問、反應。
  - `quizzes/*`（老師）、`public/quizzes/*`（學生作答）。
  - `team/invite`：邀請成員，用 service role key 寄 Supabase 邀請信。
  - `webhooks/systeme/[token]`：Systeme.io 課程事件，用 service role key 寫入。
- **共用邏輯**：`lib/`，例如 Supabase client、Gemini、翻譯字串（`lib/translations.ts`，繁中／英文）、匯出、即時課堂相關。

## game-engine（數位遊戲）

- **路由**：
  - `/games/[gameId]`：遊戲首頁，3D 島嶼地圖或路線圖。
  - `/games/[gameId]/lessons/[lessonId]`：關卡。
  - `?assignment=<id>`：班級專屬連結，學習紀錄會歸到那個班級。
  - `/games` 與 `/games/lessons/[id]`：最早的 Excel Master 舊版入口，保留相容。
- **遊戲內容**：讀 `get_public_game_manifest(gameId)`，只回傳啟用中遊戲的關卡，順序依 `digital_games.lesson_ids`。練習題只有題目，**不含答案和解析**。
- **作答**：送出時呼叫 `check_lesson_answer`，在伺服器上比對答案。答對才回傳解析；答錯後學生要求看解答時也會給，但最終挑戰永遠不給。答案從不離開資料庫。
- **學生身分**：
  - 學生用學號或研究編號登入，備用方式是登入碼，由 `verify_student_*_login_code` 驗證。
  - 連結身分後，學習紀錄才會寫進資料庫。
  - 沒登入就是訪客模式，只寫入匿名的 `guest_*` 統計。
- **進度**：
  - 存在瀏覽器 localStorage，用 `gameStorageKey()` 依「遊戲 →（班級）→ 學生」分開存放。
  - 換電腦時，用 `get_student_completed_lessons` 從資料庫補回已完成的關卡。
- **AI 助教 Ellis**：
  - 對話經由 game-engine 的 `/games/api/chat` 在伺服器端呼叫 Gemini，每台裝置每天有提問上限（`claim_game_chat_message`）。
  - 已連結身分的學生，訊息一送出就存進 `chat_messages`；完成關卡時，`attach_lesson_chat_messages` 再把這些訊息連到該次學習紀錄。
- **視覺樣板**：`digital_games.settings.theme.template`，共 8 種：`discovery`、`neo-brutal`、`arcade`、`forest-camp`、`arcane-archive`、`orbital-lab`、`city-district`、`story-gallery`。換樣板只改外觀，不影響資料。

## 資料與權限模型

資料表分組與用途見 [`database-schema.md`](./database-schema.md)。權限有三種情況：

1. **老師（登入）**：RLS 限制只能讀寫自己的資料。加入工作區後，可以讀寫 `team_id` 屬於該工作區的資料，見 [`team-workspace-design.md`](./team-workspace-design.md)。管理員（`is_admin()`）能讀全部學習紀錄。
2. **學生和匿名訪客（公開金鑰）**：**不能直接讀任何老師的資料表**。只能透過 `SECURITY DEFINER` 函式（RPC）存取，每支函式自己檢查範圍，例如：
   - 讀遊戲：`get_public_game_manifest`、`get_public_lesson`（只回傳啟用中的遊戲，不含答案）。
   - 作答：`check_lesson_answer`。
   - 進度與排名：`get_student_completed_lessons`、`get_*_leaderboard`、`get_*_player_rank`（需要學生的名冊 ID）。
   - 即時課堂：`get_live_*`、`submit_live_question`、`cast_live_poll_vote`。
   - 公開測驗：`get_public_quiz`、`submit_public_quiz_attempt`。

   寫入學習紀錄和對話時，RLS 規則加上觸發器（`_validate_game_child_record`、`validate_game_assignment_context`）會檢查必須是名冊上的學生，而且班級和遊戲要相符。
3. **伺服器（service role key）**：只用在 `team/invite` 和 Systeme webhook，金鑰不會出現在瀏覽器。

Supabase 安全檢查會列出很多「匿名可執行的 SECURITY DEFINER 函式」，這是上面第 2 點刻意的設計：這些函式各自檢查範圍。新增這類函式時，要明確 `revoke all ... from public` 再 `grant execute` 給需要的角色。只給其他函式內部使用的輔助函式（名稱以 `_` 開頭）不開放給 `anon`。

## 資料流：一次遊戲關卡

```mermaid
sequenceDiagram
  participant B as 學生瀏覽器
  participant G as game-engine
  participant DB as Supabase
  B->>DB: get_public_game_manifest（題目，不含答案）
  B->>DB: verify_student_*_login_code（連結名冊身分）
  B->>G: /games/api/chat（向 Ellis 提問）
  G->>DB: claim_game_chat_message（每日上限）
  B->>DB: chat_messages（每則訊息立即存，尚未連到學習紀錄）
  B->>DB: check_lesson_answer（伺服器比對）
  DB-->>B: correct + 解析
  B->>DB: learning_records（完成紀錄）
  B->>DB: attach_lesson_chat_messages（對話連到這筆紀錄、累加提問數）
```

老師在 `/reports` 讀 `learning_records_view`、`chat_messages`、`question_counts`，並用遊戲 manifest 對齊關卡。報告會顯示全班停在哪一關、完成率、AI 對話；還沒完成的關卡，對話會標上「這關還沒完成」。

## 資料庫變更流程

- 新的 schema 變更一律寫在 `supabase/migrations/<時間戳記>_<名稱>.sql`。`supabase/scripts/` 是更早期的 SQL，只在重建環境時才需要。
- **正式資料庫由專案擁有者手動在 Supabase SQL Editor 套用 migration**，CI 和程式不會自動套用。
- 套用順序與部署順序：
  - **程式需要新函式**：先套用 migration 再部署；或者讓程式在函式不存在時退回舊行為（例如 `20261129150000` 的寫法）。
  - **migration 會移除舊程式依賴的東西**：先部署新程式，再套用 migration。
  - PR 說明裡要寫清楚是哪一種。
- SQL 改動可以用 PGlite（記憶體裡的 Postgres）測試，見 `supabase/scripts/*.test.ts`，不必連正式資料庫。

## CI 與部署

| 檢查 | 設定 | 內容 |
| --- | --- | --- |
| Main app | `.github/workflows/ci.yml` | 型別檢查、`npm test`、建置、`npm audit`（只回報） |
| game-engine | 同上 | 型別檢查、`vitest`、建置、`npm audit`（只回報） |
| Template snapshots | `.github/workflows/visual.yml`（有改 `game-engine/` 才跑） | 6 種樣板截圖，和 base 分支逐像素比對，見 [`game-engine/visual/README.md`](../game-engine/visual/README.md) |
| Vercel | Vercel GitHub App | 每個 PR 建兩個預覽站，`master` 自動部署正式站 |

PR 和 base 分支有合併衝突時，GitHub 不會跑 `pull_request` 的 CI，要先把 base 合併進來。

已知缺口：game-engine 的 `npm run lint` 目前跑不起來，因為 ESLint 10 和 React 的檢查外掛不相容，所以 CI 沒有檢查 game-engine 的程式碼風格。
