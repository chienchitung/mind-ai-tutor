# 壓力測試：模擬全班同時玩數位遊戲

`class-simulation.mjs` 模擬 N 個學生同時打開遊戲、進關卡、送出答案，回報每種請求的延遲（p50/p95/p99）和失敗數。

**只做讀取**：載入頁面、讀遊戲題目（`get_public_game_manifest`）、判斷答案（`check_lesson_answer`，送出錯誤答案並要求看解答）。不會寫入學習紀錄或對話，也不會呼叫 AI 助教（那會產生 Gemini 費用），可以安全地對正式站執行。

## 執行

```bash
export SUPABASE_URL=https://<project-ref>.supabase.co
export SUPABASE_ANON_KEY=<公開金鑰>          # 前端本來就公開的那把
node loadtest/class-simulation.mjs --game <digital_games.id> --students 50
```

| 參數 | 預設 | 說明 |
| --- | --- | --- |
| `--students` | 50 | 同時上線的學生數 |
| `--lessons` | 3 | 每人玩幾關 |
| `--think` | `1000-4000` | 每個動作之間停多久（毫秒）；`0` 代表不停頓（最壞情況） |
| `--spread` | 0 | 學生在多少毫秒內陸續進來；0 代表同一秒全部進來 |
| `--assets` | 關 | 也下載頁面 HTML 直接引用的程式檔與樣式（模擬第一次進站；每個學生各自快取，換頁不重複下載）。之後才動態載入的程式（例如 3D 島嶼）不在內，實際下載量會再多一些 |
| `--site` | `https://www.mindaitutor.com` | 遊戲網址 |

設定 `LOADTEST_JSON=<檔案>` 會另外輸出 JSON 結果。

常用組合：

```bash
# 最壞情況：全部同一秒開始、不停頓
node loadtest/class-simulation.mjs --game <id> --students 100 --think 0
# 接近真實上課：1 分鐘內陸續進來、每步想 2–8 秒
node loadtest/class-simulation.mjs --game <id> --students 100 --think 2000-8000 --spread 60000
```

## 解讀注意

- 延遲包含執行測試的機器到 Supabase（新加坡 `ap-southeast-1`）與 Vercel 的網路距離。請先跑 `--students 1` 當基準，再看人數增加時延遲變多少。
- 從單一機器發出時，所有請求共用同一條網路，人數很多時，測到的變慢可能有一部分來自測試機自己的頻寬。
- 寫入（完成關卡、AI 對話）和 AI 助教沒有測到，要另外評估。

## 2026-12-06 結果（正式站，Excel Master，測試機基準延遲約 260ms）

| 情境 | 失敗 | 讀題目 p95 | 判斷答案 p95 | 頁面 p95 |
| --- | --- | --- | --- | --- |
| 1 人 | 0 | 0.52s | 0.30s | 0.11s |
| 50 人同時、不停頓 | 0 / 850 | 1.03s | 0.31s | 0.85s |
| 100 人同時、不停頓 | 0 / 1700 | 2.87s | 0.57s | 0.51s |
| 200 人同時、不停頓 | 0 / 3400 | 4.66s | 0.70s | 3.43s |
| 100 人 1 分鐘內陸續進來、每步想 2–8 秒 | 0 / 1700 | 0.55s | 0.29s | 0.12s |

資料庫端：`get_public_game_manifest` 平均執行 8ms、`check_lesson_answer` 0.5ms（`pg_stat_statements`），延遲幾乎都在網路與傳輸。

## AI 助教與寫入：`class-ai-and-writes.mjs`

模擬訪客學生在同一關裡向 AI 助教提問、完成關卡。流程和關卡頁的訪客模式相同：
1. 存學生訊息（`guest_chat_messages`）。
2. 呼叫 `/games/api/chat`（Gemini，帶關卡內容）。
3. 存 AI 回覆。
4. 判斷一次答案，再存一筆完成紀錄（`guest_play_stats`）。

**這支會寫入正式資料庫，也會產生 Gemini 費用**，所以必須加上 `--confirm-writes`。加上 `--no-ai` 就只測寫入，不呼叫 Gemini。

```bash
# 50 人在 1 分鐘內陸續進來，每人問 3 題
node loadtest/class-ai-and-writes.mjs --game <id> --students 50 --questions 3 --spread 60000 --confirm-writes
# 只測寫入：200 人同時，不呼叫 AI
node loadtest/class-ai-and-writes.mjs --game <id> --students 200 --questions 3 --no-ai --confirm-writes
```

每筆測試資料都有標記。測完在 SQL Editor 執行以下指令刪除：

```sql
delete from public.guest_chat_messages where message_content like '[loadtest]%';
delete from public.guest_play_stats where started_at = '2000-01-01T00:00:00Z' and answer_attempts = 4242;
```

AI 測試也會在 `game_chat_device_usage` 為每個虛擬學生留下一列當天的提問計數。這些是隨機裝置代號，不影響真的學生，隔天就不再使用；要刪的話，依測試時間刪掉那幾列即可。

## 2026-12-06 結果：AI 助教（50 人，每人 3 題，1 分鐘內陸續進來）

| 請求 | 次數 | 失敗 | p50 | p95 | 最慢 |
| --- | --- | --- | --- | --- | --- |
| AI 助教回覆 | 150 | 0 | 9.9s | 11.7s | 13.9s |
| 判斷答案 | 50 | 0 | 0.27s | 0.30s | 0.78s |

- 沒有任何請求被限流，Gemini 也沒有回報額度不足。
- 只有 1 個人提問時，回覆也要約 14 秒，所以慢的是模型本身，不是同時人數。
- 這次測試發現訪客的寫入全部被權限規則擋下，由 `20261206090000_guest_writes_check_active_game.sql` 修正（已套用）。

## 2026-12-06 結果：寫入（200 人同一秒開始，每人 3 題，不呼叫 AI）

| 請求 | 次數 | 失敗 | p50 | p95 | 最慢 |
| --- | --- | --- | --- | --- | --- |
| 存學生訊息 | 600 | 0 | 0.27s | 1.09s | 2.75s |
| 存 AI 回覆 | 600 | 0 | 0.27s | 0.78s | 2.28s |
| 判斷答案 | 200 | 0 | 0.26s | 0.29s | 0.73s |
| 存完成紀錄 | 200 | 0 | 0.26s | 0.28s | 0.30s |

1,600 筆請求在 9.6 秒內完成，全部成功。真實上課時，每人每 10 秒左右才寫一次，負載遠低於這次測試。
