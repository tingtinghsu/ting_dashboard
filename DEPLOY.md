# 部署到 Vercel(方案 B:跨裝置同步)

架構:靜態前端(根目錄 `index.html` / `styles.css` / `app.js`)+ Serverless API(`api/`)+ Upstash Redis 雲端儲存。
本機開發仍可用 `npm start`(走 `server.js` + `data/store.json` 檔案儲存)。

## 一、安裝並登入 Vercel CLI
```bash
npm i -g vercel       # 或每次用 npx vercel
vercel login          # 用 email 登入,照終端機指示點信件連結
```

## 二、第一次部署(在專案資料夾執行)
```bash
cd "00_2026.06.17-Ting dashboard"
vercel                # 互動式:選 scope、專案名,其餘預設 Enter 即可
```
完成後會給一個預覽網址。此時資料庫還沒接,前端會自動以「離線模式(localStorage)」運作。

## 三、接上 Upstash Redis(關鍵:讓多裝置共用資料)
1. 打開 https://vercel.com → 進入剛建立的專案
2. 上方分頁 **Storage** → **Create Database** → 選 **Upstash for Redis**(或 KV)
3. 建立後按 **Connect Project** 連到本專案 → Vercel 會自動注入環境變數
   `KV_REST_API_URL`、`KV_REST_API_TOKEN`

## 四、重新部署到正式環境(讓函式讀到新環境變數)
```bash
vercel --prod
```
拿到正式網址(`https://你的專案.vercel.app`),手機和電腦打開同一個網址即可共用同一份資料。

## 五、把舊資料搬上雲端
在「原本那台、原本那個瀏覽器」打開正式網址 → 前端會偵測舊 localStorage 並自動
`POST /api/import` 搬到雲端(只補雲端尚未有的天數,不覆蓋),完成跳出提示。

---
### 之後更新
- 改完程式碼:`vercel --prod` 再部署一次。
- 或改用 GitHub:把專案推到 GitHub repo,在 Vercel「Import Project」綁定,之後 push 自動部署。
