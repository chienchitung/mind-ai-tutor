# game-engine（數位遊戲引擎）

學生玩的數位遊戲。這是一個獨立的 Next.js 專案，在 Vercel 上是另一個 Project：Root Directory 指向 `game-engine/`，`basePath` 為 `/games`。主站把 `mindaitutor.com/games/*` 轉發過來，所以學生看到的是同一個網域。整體架構見 [`docs/architecture.md`](../docs/architecture.md)。

所有遊戲共用這一套引擎。遊戲名稱、關卡內容與順序、AI 助教提示詞、獎勵、視覺樣板都由老師在主站「數位遊戲」頁設定，存在資料庫，不用改這裡的程式。

## 路由

| 路徑 | 用途 |
| --- | --- |
| `/games/<gameId>` | 遊戲首頁：3D 島嶼地圖（瀏覽器不支援 WebGL 或關卡數超出島嶼能排的範圍時，改用路線圖）、等級與星星、排行榜 |
| `/games/<gameId>/lessons/<lessonId>` | 關卡：任務挑戰、學習資料、AI 助教 Ellis |
| `?assignment=<id>` | 班級專屬連結：學習紀錄與排行榜歸到該班級（`game_assignments`） |
| `/games/api/chat` | AI 助教的伺服器端 API（Gemini），有來源檢查與每台裝置每日提問上限 |
| `/games`、`/games/lessons/<id>` | 最早的 Excel Master 舊版入口，保留相容 |
| `/games/visual-qa` | 只在 `VISUAL_QA=1` 時存在，給 CI 截圖用 |

## 遊戲設定

- **關卡內容與順序**：讀 `get_public_game_manifest(gameId)`。
  - 只有 `digital_games.is_active = true` 的遊戲讀得到。
  - 關卡與順序以 `digital_games.lesson_ids` 為準。
  - 練習題只有題目，不含答案和解析。
- **`digital_games.settings` 可以設定**：

```json
{
  "tutorPrompt": "你是這款遊戲的繁體中文學習助教……",
  "theme": {
    "template": "discovery",
    "brandLabel": "第二款遊戲",
    "logoUrl": "https://…"
  },
  "rewards": {
    "starsPerLesson": 10,
    "xpPerLesson": 20,
    "claimCost": 50,
    "completionUrl": "https://example.com/complete"
  },
  "lessonOverrides": {
    "<lesson-id>": {
      "number": 0,
      "role": "intro",
      "cardDescription": "學習路線圖上的短摘要",
      "mission": { "scenario": "…", "objective": "…", "mentorMessage": "…", "completionMessage": "…" }
    }
  }
}
```

- **各關角色（`role`）**：
  - `intro`（前導課程，不需作答、不寫學習紀錄）、`standard`、`final`（最終挑戰）。
  - 沒有設定時，依序看 `lessons.metadata.game_role`、`game_number`、`card_description`。
  - 沒有任何一關是 `final` 時，最後一關就是最終挑戰。
- **視覺樣板（`theme.template`）**：
  - 八種樣板各有專屬的 3D 地圖配樂。關卡、評分、進度、紀錄都不受影響。
  - 未知的值會退回 `discovery`（`gameVisualTemplate()`）。
  - 樣板的 CSS 都限定在 `.quest-shell` 底下。

## 3D 地圖配樂

點「配樂」才會下載並循環播放當前樣板的曲目。初始音量為 35%，之後沿用這台裝置上次設定的音量。切到背景會暫停，回到分頁會接續播放。手動暫停後必須再次點選才會播放。切換路線圖或進入關卡會停止音樂。

| 樣板 | `theme.template` | 曲名 | 編曲 |
| --- | --- | --- | --- |
| 探索基地 | `discovery` | 海風領航 | 木管與木琴輪流帶出旋律，吉他在弱拍伴奏 |
| 玩色積木 | `neo-brutal` | 拼拼跳跳 | 切分貝斯、木塊敲擊和短促的撥弦 |
| 午夜電玩 | `arcade` | 霓虹接力 | 方波主旋律、快速琶音和半速鼓點間奏 |
| 森林營地 | `forest-camp` | 松針小徑 | 三拍子指彈吉他與長笛 |
| 魔法典藏 | `arcane-archive` | 星圖密語 | 小調圓舞曲，鐘琴與豎琴交織 |
| 星際艙室 | `orbital-lab` | 失重軌道 | 長音合成器、玻璃音色和延遲回聲 |
| 城市街區 | `city-district` | 午後轉乘 | 電鋼琴、顫音琴與搖擺節奏 |
| 故事展館 | `story-gallery` | 畫框裡的信 | 柔和鋼琴與低音弦樂 |

曲目為原創合成音樂。更換曲目時，請更新 `public/island/music/<template>.mp3` 與 `src/components/island/IslandMusic.tsx` 的曲名。音檔需可循環，建議整體響度約 −18 LUFS，以維持各樣板的音量一致。

## 學生身分、作答與紀錄

- **連結身分**：
  - 學生在遊戲裡輸入學號或研究編號，備用方式是登入碼，由 `verify_student_*_login_code` 驗證。
  - 連結後，完成關卡會寫入 `learning_records`，完成整個遊戲會寫入 `leaderboard`。
  - 沒登入就是訪客模式，只寫匿名的 `guest_play_stats`、`guest_chat_messages`。
- **作答**：
  - 送出時呼叫 `check_lesson_answer`，在伺服器比對答案：去掉前後空白、不分大小寫。
  - 答對才回傳解析。答錯後按「直接看解答」或答錯 3 次也會給，但最終挑戰永遠不給。
  - 解析會暫存在瀏覽器，供學生回來複習已完成的關卡。
  - migration `20261129150000` 套用前，這支函式還不存在，遊戲會退回在瀏覽器比對答案（`checkAnswer()`）。
- **進度**：
  - 存在 localStorage。key 由 `gameStorageKey()` 產生：`game:<gameId>[:assignment:<id>]:<key>`，每位學生的進度再分開存。
  - 換電腦登入時，用 `get_student_completed_lessons` 從資料庫補回已完成的關卡（`mergeCompletedLessons()`）。
  - 同一個瀏覽器開著不同班級連結時，分頁回到前景會重新指定自己的班級（`claimAssignment()`）。
- **AI 助教對話**：
  - 已連結身分的學生，訊息一送出就存進 `chat_messages`（`lib/chat-log.ts`）。
  - 完成關卡時，`attach_lesson_chat_messages` 把對話連到這次的學習紀錄，並累加提問數。

## 程式結構

```
src/
├── app/
│   ├── [gameId]/            # 遊戲首頁與關卡（共用 app/page.tsx、app/lessons/[id]/page.tsx）
│   ├── lessons/[id]/        # 關卡頁本體（也是舊版入口）：狀態、作答、AI 對話的傳送與儲存
│   ├── api/chat/            # AI 助教 API
│   └── visual-qa/           # CI 截圖用的示範頁
├── components/
│   ├── island/              # 3D 島嶼（React Three Fiber）
│   ├── lesson/              # 關卡頁的畫面：課程內容、AI 助教面板與訊息、完成獎勵視窗、Markdown 樣式
│   ├── QuestHome.tsx        # 首頁版面
│   └── LessonChallenge.tsx  # 作答區
├── lib/
│   ├── game-manifest.ts     # 讀遊戲設定、決定各關角色
│   ├── supabase.ts          # 所有資料庫呼叫（RPC 與寫入）
│   ├── progress.ts          # 進度、星星、等級，跨電腦補回進度
│   ├── game-storage.ts      # localStorage key 與班級切換
│   ├── chat-log.ts          # AI 對話即時儲存
│   ├── lesson-format.ts     # 題目與解析的文字整理、AI 助教回覆的錯誤訊息
│   └── island/              # 島嶼排版、角色移動、鍵盤操作、解鎖慶祝
└── types/
```

## 開發

```bash
cd game-engine
npm ci
npm run dev          # http://localhost:3000/games/<gameId>
npx vitest run       # 測試
npx tsc --noEmit -p .
npm run build
```

`.env.local` 需要：

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
GEMINI_API_KEY=             # AI 助教（只在伺服器端使用）
GEMINI_MODEL=               # 選填，未設定則用程式內建預設值
GAME_ALLOWED_ORIGINS=       # 選填，AI 助教 API 允許的來源，預設為正式網域
```

`npm run lint` 目前跑不起來，因為 ESLint 10 和 React 的檢查外掛不相容，CI 也還沒檢查這一項。

改動 `game-engine/` 的 PR 會跑樣板畫面比對，見 [`visual/README.md`](./visual/README.md)。

## 授權

MIT
