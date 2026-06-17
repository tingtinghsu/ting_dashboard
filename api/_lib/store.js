"use strict";
/**
 * 雲端儲存層(Vercel Serverless 用)。
 * 以一個 Redis hash 儲存所有天數:key = "compounding:days",field = 日期,value = 當日資料。
 * 讀取 KV / Upstash 的環境變數(Vercel 接上 Upstash 整合後會自動注入):
 *   KV_REST_API_URL / KV_REST_API_TOKEN   (Vercel KV / Marketplace)
 *   或 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 */
const { Redis } = require("@upstash/redis");

const HASH = "compounding:days";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
let _redis = null;

function client() {
  if (_redis) return _redis;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error("KV 尚未設定:請在 Vercel 接上 Upstash Redis,讓 KV_REST_API_URL 與 KV_REST_API_TOKEN 注入環境變數");
  }
  _redis = new Redis({ url, token });
  return _redis;
}

async function getAll() {
  return (await client().hgetall(HASH)) || {};
}
async function getDay(date) {
  const v = await client().hget(HASH, date);
  return v ?? null;
}
async function putDay(date, data) {
  await client().hset(HASH, { [date]: data });
}
async function delDay(date) {
  await client().hdel(HASH, date);
}
async function importDays(obj) {
  const existing = await getAll();
  const toSet = {};
  let imported = 0, skipped = 0;
  for (const [date, day] of Object.entries(obj || {})) {
    if (!DATE_RE.test(date)) continue;
    if (existing[date]) { skipped++; continue; }   // 不覆蓋既有資料
    toSet[date] = day; imported++;
  }
  if (imported) await client().hset(HASH, toSet);
  return { imported, skipped };
}

module.exports = { getAll, getDay, putDay, delDay, importDays, DATE_RE };
