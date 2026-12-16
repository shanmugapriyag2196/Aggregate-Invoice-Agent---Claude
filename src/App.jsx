import React, { useEffect, useMemo, useState } from "react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (n) => n.toLocaleString("en-US");
const monthLabel = (key) => {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
};
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);

async function downloadMonthlyXlsx(months) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = ["Month", "Emails from Outlook", "Invoices loaded to QB", "Remain"].map((value, i) => ({
    value, fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: "#1A2B4A", align: i ? "right" : "left",
  }));
  const num = (value, bold) => ({ value, type: Number, format: "#,##0", align: "right", fontWeight: bold ? "bold" : undefined });
  const data = [
    head,
    ...months.map((m) => [{ value: monthLabel(m.key), type: String }, num(m.emails), num(m.loaded), num(m.remain)]),
    [
      { value: "Total", type: String, fontWeight: "bold", backgroundColor: "#F2F4F7" },
      ...["emails", "loaded", "remain"].map((k) => ({ ...num(sum(months, k), true), backgroundColor: "#F2F4F7" })),
    ],
  ];
  await writeExcelFile(data, {
    columns: [{ width: 16 }, { width: 22 }, { width: 24 }, { width: 14 }],
  }).toFile(`VG_Invoice_Monthly_Counts_${localToday()}.xlsx`);
}

function Kpi({ label, value, hint, tone, today }) {
  return (
    <div className={`kpi ${tone || ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{fmt(value)}</div>
      <div className="kpi-hint">{hint}</div>
      <div className="kpi-today">
        <span>TODAY</span>
        <strong>{today === null ? "Not entered" : fmt(today)}</strong>
      </div>
    </div>
  );
}

function MonthlyChart({ months }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.emails, m.loaded, m.remain]));
  const W = 760, H = 260, pad = { l: 40, r: 10, t: 10, b: 30 };
  const gw = (W - pad.l - pad.r) / Math.max(months.length, 1);
  const bw = Math.min(22, (gw - 12) / 3);
  const series = [["emails", "var(--blue)"], ["loaded", "var(--navy)"], ["remain", "var(--red)"]];
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly invoice counts" className="chart">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--separator)" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="axis">{fmt(t)}</text>
        </g>
      ))}
      {months.map((m, i) => {
        const x0 = pad.l + i * gw + (gw - bw * 3 - 8) / 2;
        return (
          <g key={m.key}>
            {series.map(([k, c], j) => (
              <rect key={k} x={x0 + j * (bw + 4)} y={y(m[k])} width={bw} height={y(0) - y(m[k])} fill={c} rx="2">
                <title>{`${monthLabel(m.key)} · ${k}: ${m[k]}`}</title>
              </rect>
            ))}
            <text x={pad.l + i * gw + gw / 2} y={H - 10} textAnchor="middle" className="axis">
              {MONTHS[Number(m.key.slice(5)) - 1]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function EntryForm({ onSaved, preset }) {
  const today = localToday();
  const [f, setF] = useState({ date: today, emails: "", loaded: "", remain: "", password: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(f),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Save failed");
      setMsg({ ok: true, text: j.updated ? "Updated the existing entry for this date." : "Saved." });
      setF({ ...f, emails: "", loaded: "", remain: "" });
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
    setBusy(false);
  };

  return (
    <form className="card entry" onSubmit={submit}>
      <h2>Add daily counts</h2>
      <div className="entry-grid">
        <label>Date<input type="date" required value={f.date} onChange={set("date")} /></label>
        <label>Emails from Outlook<input type="number" min="0" step="1" required value={f.emails} onChange={set("emails")} /></label>
        <label>Invoices loaded to QB<input type="number" min="0" step="1" required value={f.loaded} onChange={set("loaded")} /></label>
        <label>Remain<input type="number" min="0" step="1" required value={f.remain} onChange={set("remain")} /></label>
        <label>Entry password<input type="password" required autoComplete="off" value={f.password} onChange={set("password")} /></label>
        <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
      <p className="muted small">Saving a date that already exists replaces its three counts.</p>
      {msg && <p className={msg.ok ? "ok" : "bad"}>{msg.text}</p>}
    </form>
  );
}

export default function App() {
  const [rows, setRows] = useState(null);
  const [source, setSource] = useState("loading");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [error, setError] = useState("");
  const load = () =>
    fetch("/api/data")
      .then((r) => (r.ok ? r.json() : r.json().then((j) => Promise.reject(j.error))))
      .then((j) => { setRows(j.rows); setSource("airtable"); setError(""); })
      .catch((e) => { setRows([]); setSource("error"); setError(typeof e === "string" ? e : "Unable to load data"); });

  useEffect(() => { load(); }, []);

  const filtered = useMemo(
    () => (rows || []).filter((r) => (!from || r.date >= from) && (!to || r.date <= to)),
    [rows, from, to]
  );

  const monthly = useMemo(() => {
    const map = {};
    for (const r of filtered) {
      const key = r.date.slice(0, 7);
      map[key] ||= { key, emails: 0, loaded: 0, remain: 0 };
      map[key].emails += r.emails;
      map[key].loaded += r.loaded;
      map[key].remain += r.remain;
    }
    return Object.values(map).sort((a, b) => a.key.localeCompare(b.key));
  }, [filtered]);

  const totals = { emails: sum(filtered, "emails"), loaded: sum(filtered, "loaded"), remain: sum(filtered, "remain") };
  const todayRow = (rows || []).find((r) => r.date === localToday());
  const todayVal = (k) => (todayRow ? todayRow[k] : null);
  const rate = totals.emails ? Math.round((totals.loaded / totals.emails) * 100) : 0;

  return (
    <div className="page">
      <header className="top">
        <img src="/vg-logo.png" alt="Value Global" className="logo" />
        <div className="top-title">
          <span className="eyebrow">AGGREGATE INVOICE AGENT</span>
          <h1>Invoice Processing Dashboard</h1>
        </div>
      </header>

      {source === "error" && <div className="banner err">Could not load data: {error}</div>}

      <EntryForm onSaved={load} />

      <section className="filters">
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <button onClick={() => { setFrom(""); setTo(""); }}>Clear dates</button>}
      </section>

      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <section className="kpis">
            <Kpi label="EMAILS FROM OUTLOOK" value={totals.emails} hint="Invoice emails received" today={todayVal("emails")} />
            <Kpi label="INVOICES LOADED TO QB" value={totals.loaded} hint={`${rate}% of emails loaded`} tone="navy" today={todayVal("loaded")} />
            <Kpi label="REMAIN" value={totals.remain} hint="Emails not yet loaded to QuickBooks" tone="red" today={todayVal("remain")} />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Monthly invoice counts</h2>
              <button className="dl" disabled={!monthly.length} onClick={() => downloadMonthlyXlsx(monthly)}>Download Excel</button>
            </div>
            <div className="legend">
              <span><i style={{ background: "var(--blue)" }} />Emails</span>
              <span><i style={{ background: "var(--navy)" }} />Loaded to QB</span>
              <span><i style={{ background: "var(--red)" }} />Remain</span>
            </div>
            {monthly.length ? <MonthlyChart months={monthly} /> : <p className="muted">No entries yet. Add the first day above.</p>}
            <table>
              <thead>
                <tr><th>Month</th><th className="num">Emails</th><th className="num">Loaded to QB</th><th className="num">Remain</th></tr>
              </thead>
              <tbody>
                {monthly.map((m) => (
                  <tr key={m.key}>
                    <td>{monthLabel(m.key)}</td>
                    <td className="num">{fmt(m.emails)}</td>
                    <td className="num">{fmt(m.loaded)}</td>
                    <td className="num">{fmt(m.remain)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>Daily detail</h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr><th>Date</th><th className="num">Emails</th><th className="num">Loaded to QB</th><th className="num">Remain</th></tr>
                </thead>
                <tbody>
                  {[...filtered].reverse().map((r) => (
                    <tr key={r.date}>
                      <td>{r.date}</td>
                      <td className="num">{fmt(r.emails)}</td>
                      <td className="num">{fmt(r.loaded)}</td>
                      <td className="num">{fmt(r.remain)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <footer>Prepared by Value Global · www.valueglobal.net</footer>
    </div>
  );
}
