# 培英國中領獎登記

靜態 HTML 前端搭配 Convex HTTP Actions 與資料庫。

## 已指定的 Convex 專案
- Cloud URL：`https://adorable-hedgehog-863.convex.cloud`
- HTTP Actions URL：`https://adorable-hedgehog-863.convex.site`

## 部署步驟
1. 安裝依賴：`npm install`
2. 使用 `npx convex dev` 將本機專案連結到上述 Convex 專案。
3. 在 Convex Dashboard → Settings → Environment Variables 設定 `ADMIN_PASSWORD`。
4. 執行 `npm run deploy:convex` 部署後端。
5. Cloudflare Pages 連接此 GitHub Repository，Build command 留空，Build output directory 設為根目錄。

管理員密碼不應提交到 GitHub。未設定 `ADMIN_PASSWORD` 時，管理員登入會被拒絕。


## Cloudflare Pages

已建立 Pages 專案：`ig1`。正式網址：`https://ig1-153.pages.dev`。GitHub `main` 分支已連接；此靜態網站不需要前端建置指令，輸出目錄為根目錄。
