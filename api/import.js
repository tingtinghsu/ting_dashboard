"use strict";
// POST /api/import  → 批次匯入舊 localStorage 資料(只補後端尚未有的天數)
const { importDays } = require("./_lib/store");

function parseBody(req) {
  if (req.body == null) return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body || "{}"); } catch { return {}; } }
  return req.body;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }
  try {
    const r = await importDays(parseBody(req));
    res.status(200).json({ ok: true, ...r });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err.message || err) });
  }
};
