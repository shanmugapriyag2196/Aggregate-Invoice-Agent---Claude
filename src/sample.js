// SAMPLE DATA ONLY: generated for layout preview. Not real VG or client figures.
export function buildSampleRows(monthsBack = 6) {
  const rows = [];
  const end = new Date();
  const start = new Date(end.getFullYear(), end.getMonth() - (monthsBack - 1), 1);
  let seed = 7;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay();
    if (wd === 0 || wd === 6) continue;
    const emails = 8 + Math.floor(rand() * 18);
    const loaded = Math.max(emails - Math.floor(rand() * 5), 0);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    rows.push({ date: iso, emails, loaded, remain: Math.max(emails - loaded, 0) });
  }
  return rows;
}
