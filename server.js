"use strict";
/**
 * 每日複利儀表板 — 後端
 * 零依賴:Node 內建 http / fs。
 *   - 提供 public/ 靜態檔
 *   - REST API:
 *       GET    /api/days          → 全部資料 { "YYYY-MM-DD": {...}, ... }
 *       GET    /api/days/:date    → 單日資料
 *       PUT    /api/days/:date    → 寫入/覆蓋單日資料 (body = JSON)
 *       DELETE /api/days/:date    → 刪除單日資料
 *       POST   /api/import        → 批次匯入 { date: {...}, ... }
 *                                   (僅補上後端尚未有的天數,不覆蓋既有資料)
 * 資料存於 data/store.json
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;            // 靜態檔與 server.js 同層(與 Vercel 版面一致)
const DATA_DIR = path.join(ROOT, "data");
const STORE = path.join(DATA_DIR, "store.json");
// 本機靜態伺服器不要把這些後端/設定檔當靜態檔送出去
const BLOCK_TOP = new Set([
  "api", "data", "node_modules", ".git", ".vercel",
  "server.js", "package.json", "package-lock.json", "vercel.json", ".gitignore", ".env",
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

/* ---------------- data store ---------------- */
function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE)) fs.writeFileSync(STORE, "{}");
}
function readStore() {
  try { return JSON.parse(fs.readFileSync(STORE, "utf8")) || {}; }
  catch { return {}; }
}
function writeStore(obj) {
  fs.writeFileSync(STORE, JSON.stringify(obj, null, 2));
}

/* ---------------- helpers ---------------- */
function sendJSON(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 1e6) reject(new Error("payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

/* ---------------- static files ---------------- */
function serveStatic(req, res) {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const top = urlPath.split("/").filter(Boolean)[0] || "";
  if (BLOCK_TOP.has(top) || top.startsWith(".")) {
    res.writeHead(404); return res.end("Not found");
  }
  const filePath = path.join(ROOT, path.normalize(urlPath));
  // prevent path traversal outside project root
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); return res.end("Forbidden");
  }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
}

/* ---------------- API ---------------- */
async function handleApi(req, res, dateKey) {
  // /api/days  (collection)
  if (!dateKey) {
    if (req.method === "GET") return sendJSON(res, 200, readStore());
    res.writeHead(405); return res.end("Method Not Allowed");
  }
  // /api/days/:date
  if (!DATE_RE.test(dateKey)) return sendJSON(res, 400, { error: "invalid date" });
  const store = readStore();
  if (req.method === "GET") {
    return sendJSON(res, 200, store[dateKey] || null);
  }
  if (req.method === "PUT") {
    let body;
    try { body = await readBody(req); }
    catch { return sendJSON(res, 400, { error: "invalid JSON" }); }
    store[dateKey] = body;
    writeStore(store);
    return sendJSON(res, 200, { ok: true });
  }
  if (req.method === "DELETE") {
    delete store[dateKey];
    writeStore(store);
    return sendJSON(res, 200, { ok: true });
  }
  res.writeHead(405); res.end("Method Not Allowed");
}

/* 批次匯入:把 localStorage 舊資料搬進來,只補後端尚未有的天數 */
async function handleImport(req, res) {
  if (req.method !== "POST") { res.writeHead(405); return res.end("Method Not Allowed"); }
  let body;
  try { body = await readBody(req); }
  catch { return sendJSON(res, 400, { error: "invalid JSON" }); }
  if (!body || typeof body !== "object") return sendJSON(res, 400, { error: "expected object" });
  const store = readStore();
  let imported = 0, skipped = 0;
  for (const [date, day] of Object.entries(body)) {
    if (!DATE_RE.test(date)) continue;
    if (store[date]) { skipped++; continue; }   // 不覆蓋既有資料
    store[date] = day; imported++;
  }
  writeStore(store);
  sendJSON(res, 200, { ok: true, imported, skipped });
}

/* ---------------- server ---------------- */
ensureStore();
const server = http.createServer((req, res) => {
  const urlPath = req.url.split("?")[0];
  if (urlPath === "/api/import") {
    handleImport(req, res).catch((e) => {
      console.error(e);
      sendJSON(res, 500, { error: "server error" });
    });
    return;
  }
  if (urlPath === "/api/days" || urlPath.startsWith("/api/days/")) {
    const dateKey = urlPath.replace(/^\/api\/days\/?/, "");
    handleApi(req, res, dateKey).catch((e) => {
      console.error(e);
      sendJSON(res, 500, { error: "server error" });
    });
    return;
  }
  if (req.method === "GET") return serveStatic(req, res);
  res.writeHead(404); res.end("Not found");
});
server.listen(PORT, () => {
  console.log(`每日複利儀表板 running → http://localhost:${PORT}`);
  console.log(`資料檔:${STORE}`);
});
