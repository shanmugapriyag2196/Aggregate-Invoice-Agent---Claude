import React, { useEffect, useMemo, useState } from "react";
import { buildSampleRows } from "./sample.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (n) => n.toLocaleString("en-US");
const monthLabel = (key) => {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
};
const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);

function Kpi({ label, value, hint, tone }) {
  return (
    <div className={`kpi ${tone || ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{fmt(value)}</div>
      <div className="kpi-hint">{hint}</div>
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

export default function App() {
  const [rows, setRows] = useState(null);
  const [source, setSource] = useState("loading");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    fetch("/api/data")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => { setRows(j.rows); setSource("airtable"); })
      .catch(() => { setRows(buildSampleRows()); setSource("sample"); });
  }, []);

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

      {source === "sample" && (
        <div className="banner">Sample data shown for layout preview. Connect Airtable to see live counts.</div>
      )}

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
            <Kpi label="EMAILS FROM OUTLOOK" value={totals.emails} hint="Invoice emails received" />
            <Kpi label="INVOICES LOADED TO QB" value={totals.loaded} hint={`${rate}% of emails loaded`} tone="navy" />
            <Kpi label="REMAIN" value={totals.remain} hint="Emails not yet loaded to QuickBooks" tone="red" />
          </section>

          <section className="card">
            <h2>Monthly invoice counts</h2>
            <div className="legend">
              <span><i style={{ background: "var(--blue)" }} />Emails</span>
              <span><i style={{ background: "var(--navy)" }} />Loaded to QB</span>
              <span><i style={{ background: "var(--red)" }} />Remain</span>
            </div>
            {monthly.length ? <MonthlyChart months={monthly} /> : <p className="muted">No data for this range.</p>}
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
