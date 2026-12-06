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
