# 文件索引

## 先看這幾份（描述系統現況，改功能時要一起更新）

| 文件 | 內容 |
| --- | --- |
| [`architecture.md`](./architecture.md) | 系統架構：主站、game-engine、Supabase、Gemini 怎麼串起來；權限模型；資料庫變更與部署流程 |
| [`database-schema.md`](./database-schema.md) | 每張資料表存什麼、誰讀寫；學生端可呼叫的函式；Storage |
| [`../game-engine/README.md`](../game-engine/README.md) | 數位遊戲引擎：路由、遊戲設定、作答、進度、AI 助教 |
| [`../game-engine/visual/README.md`](../game-engine/visual/README.md) | 樣板畫面比對（CI 的 Template snapshots） |

## 功能說明與設定步驟

| 文件 | 內容 |
| --- | --- |
| [`team-workspace-design.md`](./team-workspace-design.md) | 工作區共編的資料模型與權限 |
| [`live-presentation-flow.md`](./live-presentation-flow.md) | 即時課堂的雙螢幕投影、投票階段、問答顯示 |
| [`game-covers.md`](./game-covers.md) | 遊戲封面上傳與 `game-covers` 儲存桶設定 |
| [`ai-game-cover.md`](./ai-game-cover.md) | AI 遊戲封面的啟用步驟、額度與安全 |
| [`email-templates/`](./email-templates/README.md) | Supabase Auth 寄出的信件樣板 |

## 歷史紀錄（`history/`）

當時的改版紀錄與驗收報告，**內容停在寫的那一天**，裡面提到的測試數、未完成事項、檔案路徑不一定是現況。要查某個設計為什麼這樣做時再看。

| 文件 | 日期 | 內容 |
| --- | --- | --- |
| [`acceptance-report-2026-08-30.md`](./history/acceptance-report-2026-08-30.md) | 2026-08-30 | 全站驗收紀錄 |
| [`admin-overview.md`](./history/admin-overview.md) | 2026-08-30 | `/admin` 載入問題修正 |
| [`lesson-workspace-redesign.md`](./history/lesson-workspace-redesign.md) | 2026-08-30 | 遊戲關卡頁 UI 重構 |
| [`live-session-design.md`](./history/live-session-design.md) | 2026-08-31 | 即時課堂介面調整與投影工具 |
| [`classroom-experience-followup.md`](./history/classroom-experience-followup.md) | 2026-09-01 | 活動紀錄、課程編輯、emoji 回應、刪除場次 |
| [`game-engine-mission-redesign.md`](./history/game-engine-mission-redesign.md) | 2026-09 | 遊戲任務模板改版 |
| [`lesson_order_implementation.md`](./history/lesson_order_implementation.md) | 早期 | `lesson_order_mappings` 關卡排序（**資料表已於 2026-12 刪除**，關卡順序以 `digital_games.lesson_ids` 為準） |
