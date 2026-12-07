# PikminWish Rebuild v0.4

本版新增單一管理員花種後台、月份草稿與手動發布；新增願望表單移除「訂單來源」選擇，建立時固定記錄為 LINE。既有訂單來源篩選仍保留。

## 更新內容
- 管理後台只對 `profiles.is_admin = true` 的登入帳號顯示。
- 花種可新增、編輯、刪除（已有訂單的花種改為停用，避免破壞訂單關聯）。
- 新花／副花需指定月份，儲存後先作為草稿。
- 管理員選擇月份並按「發布此月份」後，該月份花種才會出現在前台圖鑑與許願花種選單。
- 之前月份的資料保留在資料庫，但不會繼續顯示為當月新花／副花。
- 一般花種不綁月份，持續顯示。

## 部署步驟
1. 先備份 GitHub `flower` Repository 目前內容。
2. 解壓本 ZIP，將 `PikminWish_Rebuild_v0.1` 資料夾內的檔案與資料夾（`index.html`、`css`、`js`、`supabase`、`manifest.webmanifest` 等）放到 Repository 根目錄並覆蓋同名檔案。不要把外層資料夾本身再包一層上傳。
3. 到 Supabase → SQL Editor，執行 `supabase/upgrade_v0.4_admin_monthly_flowers.sql`。這是增量升級，不要重新執行最初的 `schema.sql`。
4. 開啟網站，以你自己的匿名帳號登入，先設定並儲存 LINE 顯示名稱。
5. 到 Supabase → Authentication → Users，找到剛才登入的匿名使用者，複製其 User UID。
6. 回到 SQL Editor，將下方 SQL 的 UID 換成剛才複製的值，執行一次：

```sql
update public.profiles
set is_admin = true
where id = '貼上你的匿名帳號 UID';
```

7. 重新整理網站。導覽列應出現「管理後台」。

## 每月操作
1. 進入「管理後台」。
2. 新增本月新花／副花，填寫花種名稱、顏色、精華、花瓣及所屬月份。
3. 儲存後，這些月份花種仍是未發布草稿，一般使用者看不到。
4. 確認清單無誤後，在上方選擇月份，按「發布此月份」並確認。
5. 前台圖鑑及許願池花種選單會切換至該月份。

## 安全
- 管理員權限由 Supabase 資料庫中的 `profiles.is_admin` 驗證，前端隱藏按鈕不是安全邊界。
- 不要將 `service_role` 或 Secret key 放入 `js/config.js` 或 GitHub。
- 匿名登入帳號依賴目前瀏覽器的登入 session；清除網站資料或更換裝置可能失去原帳號管理權。管理員帳號務必保留目前瀏覽器 session。
