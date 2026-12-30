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

// Airtable error that carries its status and message (never the token).
class AirtableError extends Error {
  constructor(status, type, message) {
    super(message);
    this.status = status;
    this.type = type;
  }
}

async function atFetch(cfg, path, init = {}) {
  const url = `https://api.airtable.com/v0/${cfg.base}/${encodeURIComponent(cfg.table)}${path}`;
  const r = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
  });
  if (!r.ok) {
    let type = "", message = "";
    try {
      const j = await r.json();
      type = j?.error?.type || (typeof j?.error === "string" ? j.error : "");
      message = j?.error?.message || "";
    } catch { /* body was not JSON */ }
    console.error(`Airtable ${init.method || "GET"} ${path.split("?")[0] || "/"} -> ${r.status} ${type} ${message}`);
    throw new AirtableError(r.status, type, message);
  }
  return r;
}

async function listRows(cfg) {
  const rows = [];
  let offset;
  do {
    const q = new URLSearchParams({ pageSize: "100", "sort[0][field]": "Date", "sort[0][direction]": "asc" });
    if (offset) q.set("offset", offset);
    const json = await (await atFetch(cfg, `?${q}`)).json();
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

// Plain-language reason for a failed Airtable call. Airtable's own message is added only for authenticated saves.
function explain(e, detail = false) {
  if (!(e instanceof AirtableError)) return "Unable to reach Airtable";
  if (e.status === 401) return "Airtable rejected the token. Check AIRTABLE_TOKEN in Vercel.";
  if (e.status === 403) return "The Airtable token cannot access this base. It needs data.records:read and data.records:write for this base.";
  if (e.status === 404) return "Airtable could not find the base or table. Check AIRTABLE_BASE_ID and AIRTABLE_TABLE in Vercel.";
  if (e.status === 429) {
    return /BILLING_LIMIT/i.test(e.type)
      ? "Airtable's monthly API call limit for this workspace is used up. It resets on the plan's billing date, or upgrade the Airtable plan."
      : "Airtable is limiting requests (429). Wait about 30 seconds and try again. If it keeps happening, the workspace's monthly API limit may be used up.";
  }
  if (e.status === 422) return detail ? `Airtable rejected the row: ${e.message || e.type}. Check the field names and types in the table.` : "Airtable rejected the request. Check the table's field names and types.";
  return `Airtable error ${e.status}${detail && e.message ? `: ${e.message}` : ""}`;
}

export default async function handler(req, res) {
  const cfg = env();
  if (!cfg.token || !cfg.base) return res.status(503).json({ error: "Airtable is not configured" });
  res.setHeader("Cache-Control", req.method === "GET" ? "public, s-maxage=120, stale-while-revalidate=86400" : "no-store");

  try {
    if (req.method === "GET") {
      try {
        return res.status(200).json({ rows: await listRows(cfg) });
      } catch (e) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(e instanceof AirtableError && e.status === 429 ? 429 : 502).json({ error: explain(e) });
      }
    }

    if (req.method === "POST") {
      if (!cfg.entryPassword) return res.status(503).json({ error: "Entry password is not configured" });
      const { date, emails, loaded, remain, password } = req.body || {};
      if (!password || !safeEqual(password, cfg.entryPassword)) {
        return res.status(401).json({ error: "Incorrect entry password" });
      }
      try {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || Number.isNaN(Date.parse(date))) {
          return res.status(400).json({ error: "Enter a valid date" });
        }
        const nums = [emails, loaded, remain].map(Number);
        if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 1000000)) {
          return res.status(400).json({ error: "Counts must be whole numbers of 0 or more" });
        }
        const fields = { Date: date, Emails: nums[0], LoadedToQB: nums[1], Remain: nums[2] };

        // One call: update the row for this date, or create it (Airtable upsert on Date).
        const w = await (
          await atFetch(cfg, "", {
            method: "PATCH",
            body: JSON.stringify({ performUpsert: { fieldsToMergeOn: ["Date"] }, records: [{ fields }] }),
          })
        ).json();
        const updated = (w.updatedRecords || []).length > 0;
        return res.status(200).json({
          ok: true,
          updated,
          row: { date, emails: nums[0], loaded: nums[1], remain: nums[2] },
        });
      } catch (e) {
        return res.status(e instanceof AirtableError && e.status === 429 ? 429 : 502).json({ error: explain(e, true) });
      }
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    return res.status(502).json({ error: "Unable to reach Airtable" });
  }
}
