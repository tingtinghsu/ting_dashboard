# 每日複利 · 個人儀表板 (Daily Compounding Dashboard)

一個極簡的個人每日儀表板:用「番茄鐘 + 時間軸 + 時間預算 + 四方向 check-in + 長期軌跡圖」幫自己把每天的時間投入到對的方向,累積複利。

> 核心理念:今天不是要完美執行,而是確認**健康 / 公司 / 諮商所準備 / 做產品**四個方向都前進一點,這天就有複利。

## ✨ 功能

- 🍅 **番茄鐘** — 25/5 → 20/10 交替循環,自動累計今日完成顆數與專注分鐘
- 📅 **今日時間軸** — 七個時段一鍵打勾,支援「公司事務 ⇄ 準備諮商所」對調
- ⚖️ **時間預算 vs 目標** — 各類別(含子分類:身/心/靈、Psy/Couns/Stats、EP/HP/CP/P)精確記錄實際時間
- ✅ **四方向 Check-in** — 每天確認四個方向是否前進,加一句反思
- 🔥 **連續打卡天數** — 自動計算 streak
- 📈 **時間軌跡** — 近兩週 / 近一月 / 近半年的堆疊長條圖
- ⬇️ **CSV 匯出** — 每天一列,含各類別、子分類、四方向、番茄鐘、反思,方便進一步統計分析
- 🎓 **里程碑倒數** — 諮商所推甄、研究所考試

## 🏗️ 架構

同一份前端,可在兩種環境運作(前端會自動偵測):

| 環境 | 後端 | 資料儲存 | 跨裝置 |
|------|------|----------|--------|
| **本機開發** | `server.js`(Node 內建 http,零依賴) | `data/store.json` 檔案 | 同一台機器 |
| **Vercel 部署** | `api/` Serverless Functions | Upstash Redis(雲端) | ✅ 手機/電腦共用 |
| **純靜態(備援)** | 無 | 瀏覽器 `localStorage` | ❌ 各瀏覽器獨立 |

前端 `app.js` 開頁時先試 `GET /api/days`:連得到 → **server 模式**(走後端、可跨裝置);連不到 → 自動退回 **localStorage 離線模式**。

```
.
├── index.html / styles.css / app.js   # 靜態前端(Vercel 自動當網站根目錄)
├── server.js                          # 本機開發後端(node server.js)
├── api/                               # Vercel Serverless Functions
│   ├── days/index.js                  #   GET    /api/days
│   ├── days/[date].js                 #   GET/PUT/DELETE /api/days/:date
│   ├── import.js                      #   POST   /api/import
│   └── _lib/store.js                  #   Upstash Redis 儲存層
├── data/store.json                    # 本機資料(git 忽略)
└── DEPLOY.md                          # Vercel 部署步驟
```

## 🚀 本機開發

```bash
npm install          # 安裝相依套件(Vercel 函式用的 @upstash/redis)
npm start            # = node server.js,預設 http://localhost:3000
# 連接埠被占用時:
PORT=4000 npm start
```

> `server.js` 本身只用 Node 內建模組,不裝任何套件也能跑;`npm install` 是為了之後部署 Vercel 函式。

## ☁️ 部署到 Vercel(跨裝置同步)

完整步驟見 [`DEPLOY.md`](./DEPLOY.md)。摘要:

1. 把 repo 連到 Vercel(Import Git Repository),每次 push 自動部署
2. 在專案 **Storage** 建立 **Upstash for Redis** 並 Connect,Vercel 會注入
   `KV_REST_API_URL`、`KV_REST_API_TOKEN`
3. 重新部署後,手機與電腦打開同一個網址即共用同一份資料
4. 在原本的瀏覽器開啟,前端會自動把舊 `localStorage` 資料搬上雲端

## 🔌 API

| Method | 路徑 | 說明 |
|--------|------|------|
| `GET` | `/api/days` | 取全部天數資料 `{ "YYYY-MM-DD": {...} }` |
| `GET` | `/api/days/:date` | 取單日資料 |
| `PUT` | `/api/days/:date` | 寫入/覆蓋單日資料(body = JSON) |
| `DELETE` | `/api/days/:date` | 刪除單日資料 |
| `POST` | `/api/import` | 批次匯入(只補尚未有的天數,不覆蓋) |

### 單日資料結構

```jsonc
{
  "blocks":  { "b1": true },              // 時間軸各時段是否完成
  "dirs":    { "health": true },          // 四方向 check-in
  "logged":  { "company": 120 },          // 無子分類的類別:實際分鐘
  "sub":     { "health": { "body": 60 } },// 有子分類的類別:各子項分鐘
  "reflection": "今天的一句反思",
  "pomos":   3,                            // 今日完成番茄鐘數
  "focusMin": 70,                          // 今日專注分鐘
  "swap":    false                         // 是否對調 公司/諮商所
}
```

## 🛠️ 技術

純前端 HTML / CSS / 原生 JavaScript(無框架)、Node.js、Vercel Serverless Functions、Upstash Redis。

## 🔒 隱私

- 本機模式:資料只在你的電腦(`data/store.json`)或瀏覽器(localStorage)。
- Vercel 模式:資料存在你自己的 Upstash Redis;此專案無任何第三方追蹤。
