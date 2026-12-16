// Vercel serverless function. Keeps Airtable credentials server-side.
// Airtable table fields: Date (date), Emails (number), LoadedToQB (number), Remain (number).
import { timingSafeEqual } from "node:crypto";

const env = () => ({
  token: process.env.AIRTABLE_TOKEN,
  base: process.env.AIRTABLE_BASE_ID,
  table: process.env.AIRTABLE_TABLE || "Invoice Daily Counts",
  entryPassword: process.env.ENTRY_PASSWORD,
});

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

async function atFetch(cfg, path, init = {}) {
  const url = `https://api.airtable.com/v0/${cfg.base}/${encodeURIComponent(cfg.table)}${path}`;
  return fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
  });
}

async function listRows(cfg) {
  const rows = [];
  let offset;
  do {
    const q = new URLSearchParams({ pageSize: "100", "sort[0][field]": "Date", "sort[0][direction]": "asc" });
    if (offset) q.set("offset", offset);
    const r = await atFetch(cfg, `?${q}`);
    if (!r.ok) throw new Error(`Airtable ${r.status}`);
    const json = await r.json();
    for (const rec of json.records) {
      const f = rec.fields;
      if (!f.Date) continue;
      rows.push({
        date: String(f.Date).slice(0, 10),
        emails: Number(f.Emails) || 0,
        loaded: Number(f.LoadedToQB) || 0,
        remain: Number(f.Remain) || 0,
      });
    }
    offset = json.offset;
  } while (offset);
  return rows;
}

export default async function handler(req, res) {
  const cfg = env();
  if (!cfg.token || !cfg.base) return res.status(503).json({ error: "Airtable is not configured" });
  res.setHeader("Cache-Control", "no-store");

  try {
    if (req.method === "GET") {
      return res.status(200).json({ rows: await listRows(cfg) });
    }

    if (req.method === "POST") {
      if (!cfg.entryPassword) return res.status(503).json({ error: "Entry password is not configured" });
      const { date, emails, loaded, remain, password } = req.body || {};
      if (!password || !safeEqual(password, cfg.entryPassword)) {
        return res.status(401).json({ error: "Incorrect entry password" });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || Number.isNaN(Date.parse(date))) {
        return res.status(400).json({ error: "Enter a valid date" });
      }
      const nums = [emails, loaded, remain].map(Number);
      if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 1000000)) {
        return res.status(400).json({ error: "Counts must be whole numbers of 0 or more" });
      }
      const fields = { Date: date, Emails: nums[0], LoadedToQB: nums[1], Remain: nums[2] };

      // Update the row for this date if it exists, otherwise create it.
      const q = new URLSearchParams({ maxRecords: "1", filterByFormula: `IS_SAME({Date}, '${date}', 'day')` });
      const found = await atFetch(cfg, `?${q}`);
      if (!found.ok) throw new Error(`Airtable ${found.status}`);
      const existing = (await found.json()).records[0];

      const w = existing
        ? await atFetch(cfg, `/${existing.id}`, { method: "PATCH", body: JSON.stringify({ fields }) })
        : await atFetch(cfg, "", { method: "POST", body: JSON.stringify({ fields }) });
      if (!w.ok) throw new Error(`Airtable ${w.status}`);
      return res.status(200).json({ ok: true, updated: Boolean(existing) });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    return res.status(502).json({ error: "Unable to reach Airtable" });
  }
}
