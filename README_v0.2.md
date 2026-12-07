# PikminWish Rebuild v0.2 — Database upgrade

此包保留 v0.1 專案與已設定的 Supabase 前端設定，另外新增 `supabase/upgrade_v0.2.sql`。

## 重要：不要重新執行 schema.sql
你已經成功建立 v0.1 資料表。這次只需要執行：
`supabase/upgrade_v0.2.sql`

步驟：
1. 解壓縮本 ZIP。
2. 開啟 Supabase Dashboard → SQL Editor → New query。
3. 貼上 `supabase/upgrade_v0.2.sql` 全文並執行。
4. 確認回覆 Success。

## 這次資料庫升級內容
- 補上使用者只能新增自己 profile 的 RLS policy。
- 修正取消權限：許願者只能取消待接單願望；接單花農只能取消已接單願望。
- 新增過期願望歸檔及完成分享逾時刪除函式。
- 收緊願望表的直接寫入權限，流程改由 RPC 執行。
- 提供 pg_cron 排程範例（需先啟用 pg_cron）。

## Google 登入與管理員設定
這個 SQL 不會自動把任何帳號設成管理員。
先完成 Google OAuth 並登入網站，再到 Supabase SQL Editor 執行下列語句，將 YOUR_GOOGLE_EMAIL 換成你的 Google 登入信箱：

```sql
update public.profiles p
set is_admin = true
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('YOUR_GOOGLE_EMAIL');
```

執行後可在 Table Editor → profiles 確認該帳號 `is_admin = true`。

## 注意
- 此包仍是重製開發版，不應直接視為與參考網站功能完全一致的正式版。
- `js/config.js` 內只使用 Supabase anon/public key；絕不可放入 service_role/secret key。
- v0.2 SQL 只升級資料庫權限及清理流程；前端管理員介面、個人庫存編輯與完整功能仍需下一階段完成。
