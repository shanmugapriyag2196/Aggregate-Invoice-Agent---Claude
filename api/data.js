// Vercel serverless function. Keeps the Airtable token server-side.
// Expected Airtable table fields: Date (date), Emails (number), LoadedToQB (number), Remain (number, optional).
export default async function handler(req, res) {
  const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID, AIRTABLE_TABLE = "Invoice Daily Counts" } = process.env;

  if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
    return res.status(503).json({ error: "Airtable is not configured" });
  }

  try {
    const rows = [];
    let offset;
    do {
      const url = new URL(
        `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${encodeURIComponent(AIRTABLE_TABLE)}`
      );
      url.searchParams.set("pageSize", "100");
      url.searchParams.set("sort[0][field]", "Date");
      url.searchParams.set("sort[0][direction]", "asc");
      if (offset) url.searchParams.set("offset", offset);

      const r = await fetch(url, { headers: { Authorization: `Bearer ${AIRTABLE_TOKEN}` } });
      if (!r.ok) return res.status(502).json({ error: `Airtable responded ${r.status}` });
      const json = await r.json();

      for (const rec of json.records) {
        const f = rec.fields;
        if (!f.Date) continue;
        const emails = Number(f.Emails) || 0;
        const loaded = Number(f.LoadedToQB) || 0;
        rows.push({
          date: String(f.Date).slice(0, 10),
          emails,
          loaded,
          remain: f.Remain != null ? Number(f.Remain) : Math.max(emails - loaded, 0),
        });
      }
      offset = json.offset;
    } while (offset);

    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ rows });
  } catch (e) {
    return res.status(500).json({ error: "Unable to read Airtable" });
  }
}
