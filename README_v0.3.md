# PikminWish Rebuild v0.3 — 匿名身分／LINE 顯示名稱

本版取消 Google OAuth，改用 Supabase Anonymous Sign-In。使用者不必註冊、不必輸入密碼，只需輸入 LINE 顯示名稱。

## 1. Supabase 必要設定（重要）
進入 Supabase Dashboard → Authentication → Sign In / Providers（或 Sign-in methods）→ Anonymous Sign-Ins，將 Anonymous Sign-Ins 開啟並儲存。

不同版本的 Dashboard 可能將開關放在 Authentication → Providers → Anonymous。

**不用再設定 Google Cloud OAuth。** Google Provider 可以保持關閉；已建立的 Google OAuth Client 可留著，不影響本網站。

## 2. 資料庫
你已經成功執行：
- `supabase/schema.sql`
- `supabase/upgrade_v0.2.sql`

本版不需要再執行 SQL。v0.2 已補上 profiles 的 own-row insert policy，匿名登入後建立 profile 需要這項權限。

## 3. 部署
1. 解壓縮 ZIP。
2. 將 `PikminWish_Rebuild_v0.1` 資料夾內的所有檔案上傳到 GitHub Pages 專案根目錄。
3. 確認 `js/config.js` 仍有你的 Supabase URL 與 anon/public key。
4. 等 GitHub Pages 部署完成後，以無痕視窗測試第一次開啟。
5. 第一次進入會自動建立匿名身分，接著要求輸入 LINE 顯示名稱。之後同一瀏覽器會沿用同一個匿名身分。

## 4. 身分與資料限制
- LINE 顯示名稱只是暱稱，不會向 LINE 驗證真實身分。
- 同一瀏覽器通常會保留登入 session。
- 換手機、換瀏覽器、清除網站資料或遺失 session，可能無法取回舊匿名帳號；重新進入會建立新身分。
- 因匿名身分可大量建立，正式公開前建議加上 CAPTCHA／防濫用措施及合理的資料庫限制。
- 管理員權限仍須由資料庫中 `profiles.is_admin` 明確指定；不能讓使用者自行選擇管理員。

## 5. 重要安全提醒
- `js/config.js` 只放 Supabase anon/public key。
- 絕不可將 service_role／secret key 放進前端或 GitHub。
- 不要把匿名登入視為實名或 LINE 身分驗證。
