# PikminWish Rebuild v0.1.0

此專案是獨立重製的起始版本，採 GitHub Pages + Supabase。沒有沿用原網站的 Firebase 專案、帳號或資料。

## 目前包含
- 響應式頁面骨架：許願池、待完成、已完成、歷史、花朵圖鑑、AI JSON 匯入
- Supabase Google OAuth 登入入口
- Supabase schema、RLS、原子化接單 RPC、取消與完成分享 RPC
- 許願三天到期、完成分享一小時清除的 Cron SQL 範例

## 部署前必做

### 1. 建立 Supabase
1. 建立全新 Supabase project。
2. 打開 SQL Editor，執行 `supabase/schema.sql`。
3. Authentication > Providers 啟用 Google。
4. Google Cloud OAuth 設定 Supabase callback URL。
5. Authentication > URL Configuration 加入 GitHub Pages 網址（Site URL / Redirect URLs）。
6. 在 `profiles` 表中將自己的使用者 `is_admin` 改成 `true`，才可執行圖鑑 AI 匯入。
7. Database > Extensions 啟用 `pg_cron`，再依 schema.sql 最後的註解建立排程。

### 2. 設定前端
編輯 `js/config.js`：
- `SUPABASE_URL`：Supabase Project URL
- `SUPABASE_ANON_KEY`：Supabase anon/public key

只可使用 anon/public key。禁止把 `service_role` key 放進 GitHub Pages 或任何前端檔案。

### 3. GitHub Pages
將專案檔案放到新 GitHub repository 的根目錄，Settings > Pages > Deploy from a branch > main / root。

## 重要：版本狀態
這是第一階段的可部署骨架，不應視為已完成的正式產品。正式公開前仍需補齊：
- 管理員後台、花朵庫存編輯、圖鑑批次匯入管理
- 重複許願偵測與 30 秒送單節流
- 願望卡修改、接單取消規則與完整審計
- 完成分享的編輯、撤回、分享分類、座標格式辨識
- 更完整的 RLS / RPC 權限測試與多使用者競態測試
- 更新日誌後台、服務條款頁、DC/LINE 社群連結
- PWA icons、離線快取策略、iOS Safari / Chrome / Android 實機測試

## 安全注意
目前前端使用 anon key，資料存取由 RLS 控制。管理員權限不可透過前端自行指定；必須在 Supabase 後台設定。任何 service_role key 都不能公開。


## v0.3 登入方式
本版改用 Supabase 匿名登入及 LINE 顯示名稱，請優先閱讀 `README_v0.3.md`。不再需要 Google OAuth。
