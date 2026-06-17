"use strict";
// GET / PUT / DELETE  /api/days/:date  → 單日資料
const { getDay, putDay, delDay, DATE_RE } = require("../_lib/store");

function parseBody(req) {
  if (req.body == null) return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body || "{}"); } catch { return {}; } }
  return req.body;
}

module.exports = async (req, res) => {
  const date = req.query.date;
  if (!DATE_RE.test(date)) return res.status(400).json({ error: "invalid date" });
  try {
    if (req.method === "GET") return res.status(200).json(await getDay(date));
    if (req.method === "PUT") { await putDay(date, parseBody(req)); return res.status(200).json({ ok: true }); }
    if (req.method === "DELETE") { await delDay(date); return res.status(200).json({ ok: true }); }
    res.setHeader("Allow", "GET, PUT, DELETE");
    res.status(405).json({ error: "Method Not Allowed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err.message || err) });
  }
};
