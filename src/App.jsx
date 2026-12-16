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
// Remain is a running balance (previous remain + emails - loaded), so a period's Remain is its last entered day, never a sum.
const closing = (rows) => (rows.length ? [...rows].sort((a, b) => a.date.localeCompare(b.date))[rows.length - 1].remain : 0);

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
      { value: "Total (Remain = closing balance)", type: String, fontWeight: "bold", backgroundColor: "#F2F4F7" },
      ...["emails", "loaded"].map((k) => ({ ...num(sum(months, k), true), backgroundColor: "#F2F4F7" })),
      { ...num(months.length ? months[months.length - 1].remain : 0, true), backgroundColor: "#F2F4F7" },
    ],
  ];
  await writeExcelFile(data, {
    columns: [{ width: 34 }, { width: 22 }, { width: 24 }, { width: 14 }],
  }).toFile(`VG_Invoice_Monthly_Counts_${localToday()}.xlsx`);
}

const daysOfMonth = (key) => {
  const [y, m] = key.split("-").map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${key}-${String(i + 1).padStart(2, "0")}`);
};
const dayLabel = (iso) => {
  const d = new Date(`${iso}T00:00:00`);
  return `${iso.slice(8)} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${d.toLocaleDateString("en-US", { weekday: "short" })}`;
};

async function downloadDailyXlsx(monthKey, byDate) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = ["Date", "Emails from Outlook", "Invoices loaded to QB", "Remain"].map((value, i) => ({
    value, fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: "#1A2B4A", align: i ? "right" : "left",
  }));
  const num = (value, bold) => ({ value, type: Number, format: "#,##0", align: "right", fontWeight: bold ? "bold" : undefined });
  const days = daysOfMonth(monthKey);
  const entered = days.map((d) => byDate[d]).filter(Boolean);
  const body = days.map((d) => {
    const r = byDate[d];
    return [{ value: dayLabel(d), type: String }, ...(r ? [num(r.emails), num(r.loaded), num(r.remain)] : [null, null, null])];
  });
  const total = [
    { value: `Total (${entered.length} of ${days.length} days entered; Remain = closing balance)`, type: String, fontWeight: "bold", backgroundColor: "#F2F4F7" },
    ...["emails", "loaded"].map((k) => ({ ...num(sum(entered, k), true), backgroundColor: "#F2F4F7" })),
    { ...num(closing(entered), true), backgroundColor: "#F2F4F7" },
  ];
  await writeExcelFile([head, ...body, total], {
    columns: [{ width: 62 }, { width: 22 }, { width: 24 }, { width: 14 }],
  }).toFile(`VG_Invoice_Daily_Counts_${monthKey}.xlsx`);
}

function Kpi({ label, value, sub, tone, today }) {
  return (
    <div className={`kpi ${tone}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{fmt(value)}</div>
      <div className="kpi-sub">{sub}</div>
      <div className="kpi-today">
        <span>Today</span>
        <strong className={today === null ? "none" : ""}>{today === null ? "Not entered" : fmt(today)}</strong>
      </div>
    </div>
  );
}

function MonthlyChart({ months }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.emails, m.loaded, m.remain]));
  const W = 720, H = 280, pad = { l: 42, r: 8, t: 12, b: 30 };
  const gw = (W - pad.l - pad.r) / Math.max(months.length, 1);
  const bw = Math.min(22, (gw - 14) / 3);
  const series = [["emails", "Emails", "var(--blue)"], ["loaded", "Loaded to QB", "var(--navy)"], ["remain", "Remain", "var(--red)"]];
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly invoice counts" className="chart">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--rule)" strokeDasharray={t ? "3 4" : ""} />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="axis">{fmt(t)}</text>
        </g>
      ))}
      {months.map((m, i) => {
        const x0 = pad.l + i * gw + (gw - bw * 3 - 8) / 2;
        return (
          <g key={m.key}>
            {series.map(([k, name, c], j) => (
              <rect key={k} x={x0 + j * (bw + 4)} y={y(m[k])} width={bw} height={Math.max(y(0) - y(m[k]), 0)} fill={c} rx="4" className="barrect">
                <title>{`${monthLabel(m.key)} · ${name}: ${fmt(m[k])}`}</title>
              </rect>
            ))}
            <text x={pad.l + i * gw + gw / 2} y={H - 10} textAnchor="middle" className="axis">{MONTHS[Number(m.key.slice(5)) - 1]}</text>
          </g>
        );
      })}
    </svg>
  );
}

function EntryForm({ onSaved, rows }) {
  const [f, setF] = useState({ date: localToday(), emails: "", loaded: "", remain: "", password: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const set = (k) => (e) => { if (k === "remain") setTouched(true); setF({ ...f, [k]: e.target.value }); };
  const prev = useMemo(
    () => (rows || []).filter((r) => r.date < f.date).sort((a, b) => b.date.localeCompare(a.date))[0],
    [rows, f.date]
  );
  const calc = f.emails !== "" && f.loaded !== "" ? (prev ? prev.remain : 0) + Number(f.emails) - Number(f.loaded) : null;
  useEffect(() => {
    if (!touched && calc !== null) setF((x) => ({ ...x, remain: String(calc) }));
  }, [calc, touched]);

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
      setMsg({ ok: true, text: j.updated ? "Counts updated for this date." : "Counts saved." });
      setF({ ...f, emails: "", loaded: "", remain: "" });
      setTouched(false);
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
    setBusy(false);
  };

  return (
    <form className="panel entry" id="add" onSubmit={submit}>
      <h2>Add daily counts</h2>
      <p className="hint">Saving a date that already has counts replaces them.</p>
      <label>Date<input id="f-date" type="date" required value={f.date} onChange={set("date")} /></label>
      <label>Emails from Outlook<input type="number" min="0" step="1" required value={f.emails} onChange={set("emails")} /></label>
      <label>Invoices loaded to QB<input type="number" min="0" step="1" required value={f.loaded} onChange={set("loaded")} /></label>
      <label>Remain<input type="number" min="0" step="1" required value={f.remain} onChange={set("remain")} />
        <span className="calc">{prev ? `Balance on ${prev.date} was ${fmt(prev.remain)}.` : "No earlier entry, so the balance starts at 0."} Remain = previous balance + emails − loaded. You can edit it.</span>
      </label>
      <label>Entry password<input type="password" required autoComplete="off" value={f.password} onChange={set("password")} /></label>
      <button type="submit" className="save" disabled={busy}>{busy ? "Saving…" : "Save counts"}</button>
      {msg && <p className={msg.ok ? "ok" : "bad"} role="status">{msg.text}</p>}
    </form>
  );
}

export default function App() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [view, setView] = useState("chart");
  const [active, setActive] = useState("overview");
  const [dayMonth, setDayMonth] = useState("");

  const load = () =>
    fetch("/api/data")
      .then((r) => (r.ok ? r.json() : r.json().then((j) => Promise.reject(j.error))))
      .then((j) => { setRows(j.rows); setError(""); })
      .catch((e) => { setRows([]); setError(typeof e === "string" ? e : "Unable to load data"); });

  useEffect(() => { load(); }, []);

  const filtered = useMemo(
    () => (rows || []).filter((r) => (!from || r.date >= from) && (!to || r.date <= to)),
    [rows, from, to]
  );

  const monthly = useMemo(() => {
    const map = {};
    for (const r of [...filtered].sort((a, b) => a.date.localeCompare(b.date))) {
      const key = r.date.slice(0, 7);
      map[key] ||= { key, emails: 0, loaded: 0, remain: 0 };
      map[key].emails += r.emails;
      map[key].loaded += r.loaded;
      map[key].remain = r.remain; // running balance: last entered day of the month
    }
    return Object.values(map).sort((a, b) => a.key.localeCompare(b.key));
  }, [filtered]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-25% 0px -65% 0px" }
    );
    ["overview", "months", "days"].forEach((i) => { const el = document.getElementById(i); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [rows]);

  const monthKeys = useMemo(() => [...new Set((rows || []).map((r) => r.date.slice(0, 7)))].sort(), [rows]);
  const selMonth = dayMonth && monthKeys.includes(dayMonth) ? dayMonth : monthKeys[monthKeys.length - 1] || "";
  const byDate = useMemo(() => Object.fromEntries((rows || []).map((r) => [r.date, r])), [rows]);
  const dayList = selMonth ? daysOfMonth(selMonth) : [];
  const monthTotals = (() => {
    const e = dayList.map((d) => byDate[d]).filter(Boolean);
    return { n: e.length, emails: sum(e, "emails"), loaded: sum(e, "loaded"), remain: closing(e) };
  })();
  const lastDate = filtered.reduce((a, r) => (r.date > a ? r.date : a), "");
  const totals = { emails: sum(filtered, "emails"), loaded: sum(filtered, "loaded"), remain: closing(filtered) };
  const todayRow = (rows || []).find((r) => r.date === localToday());
  const todayVal = (k) => (todayRow ? todayRow[k] : null);
  const rate = totals.emails ? Math.min(Math.round((totals.loaded / totals.emails) * 100), 100) : 0;
  const empty = rows !== null && filtered.length === 0;
  const goAdd = () => {
    document.getElementById("add")?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => document.getElementById("f-date")?.focus({ preventScroll: true }), 350);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-in">
          <img src="/vg-logo.png" alt="Value Global" className="logo" />
          <span className="brand">Aggregate Invoice Agent</span>
          <nav className="nav">
            {[["overview", "Overview"], ["months", "Month by month"], ["days", "Day by day"]].map(([id, label]) => (
              <a key={id} href={`#${id}`} className={active === id ? "on" : ""}>{label}</a>
            ))}
          </nav>
          <div className="tools">
            <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            {(from || to) && <button className="link" onClick={() => { setFrom(""); setTo(""); }}>Clear</button>}
            <button className="ghost" disabled={!monthly.length} onClick={() => downloadMonthlyXlsx(monthly)}>Monthly Excel</button>
            <button className="primary" onClick={goAdd}>Add counts</button>
          </div>
        </div>
      </header>

      <main className="main">
        {error && <div className="banner">Could not load data: {error}. Check the Airtable settings in Vercel.</div>}

        {rows === null ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            <section className="kpis" id="overview">
              <Kpi tone="blue" label="Emails from Outlook" value={totals.emails} sub="Invoice emails received" today={todayVal("emails")} />
              <Kpi tone="navy" label="Invoices loaded to QB" value={totals.loaded} sub={`${rate}% of emails loaded`} today={todayVal("loaded")} />
              <Kpi tone="red" label="Remain" value={totals.remain} sub={filtered.length ? `Balance as of ${dayLabel(lastDate).slice(0, 11)}` : "Emails not yet loaded to QuickBooks"} today={todayVal("remain")} />
            </section>

            <section className="split" id="months">
              <div className="panel">
                <div className="panel-head">
                  <h2>Month by month</h2>
                  <div className="seg-ctl" role="tablist">
                    <button role="tab" aria-selected={view === "chart"} className={view === "chart" ? "on" : ""} onClick={() => setView("chart")}>Chart</button>
                    <button role="tab" aria-selected={view === "table"} className={view === "table" ? "on" : ""} onClick={() => setView("table")}>Table</button>
                  </div>
                </div>
                {empty ? (
                  <p className="empty">No counts yet. Use the form to add the first day.</p>
                ) : view === "chart" ? (
                  <>
                    <div className="legend">
                      <span><i style={{ background: "var(--blue)" }} />Emails</span>
                      <span><i style={{ background: "var(--navy)" }} />Loaded to QB</span>
                      <span><i style={{ background: "var(--red)" }} />Remain</span>
                    </div>
                    <MonthlyChart months={monthly} />
                  </>
                ) : (
                  <table>
                    <thead>
                      <tr><th>Month</th><th className="num">Emails</th><th className="num">Loaded</th><th className="num">Remain</th><th className="num">Loaded %</th></tr>
                    </thead>
                    <tbody>
                      {monthly.map((m) => (
                        <tr key={m.key}>
                          <td className="mo">{monthLabel(m.key)}</td>
                          <td className="num">{fmt(m.emails)}</td>
                          <td className="num">{fmt(m.loaded)}</td>
                          <td className="num r">{fmt(m.remain)}</td>
                          <td className="num pct">{m.emails ? Math.min(Math.round((m.loaded / m.emails) * 100), 100) : 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr><td>Total (Remain: closing)</td><td className="num">{fmt(totals.emails)}</td><td className="num">{fmt(totals.loaded)}</td><td className="num">{fmt(totals.remain)}</td><td className="num">{rate}%</td></tr>
                    </tfoot>
                  </table>
                )}
              </div>
              <EntryForm onSaved={load} rows={rows} />
            </section>

            <section className="panel daily" id="days">
              <div className="panel-head">
                <h2>Day by day</h2>
                <div className="day-tools">
                  <select aria-label="Month" value={selMonth} onChange={(e) => setDayMonth(e.target.value)} disabled={!monthKeys.length}>
                    {monthKeys.map((k) => <option key={k} value={k}>{monthLabel(k)}</option>)}
                  </select>
                  <button className="ghost" disabled={!selMonth} onClick={() => downloadDailyXlsx(selMonth, byDate)}>Download daily Excel</button>
                </div>
              </div>
              {selMonth ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr><th>Date</th><th className="num">Emails</th><th className="num">Loaded</th><th className="num">Remain</th></tr>
                    </thead>
                    <tbody>
                      {dayList.map((d) => {
                        const r = byDate[d];
                        return (
                          <tr key={d} className={d === localToday() ? "is-today" : ""}>
                            <td>{dayLabel(d)}</td>
                            <td className="num">{r ? fmt(r.emails) : "–"}</td>
                            <td className="num">{r ? fmt(r.loaded) : "–"}</td>
                            <td className="num r">{r ? fmt(r.remain) : "–"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr><td>Total · {monthTotals.n} of {dayList.length} days (Remain: closing)</td><td className="num">{fmt(monthTotals.emails)}</td><td className="num">{fmt(monthTotals.loaded)}</td><td className="num">{fmt(monthTotals.remain)}</td></tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <p className="empty">No counts yet. Use the form to add the first day.</p>
              )}
            </section>
          </>
        )}
      </main>

      <footer>Prepared by Value Global · www.valueglobal.net</footer>
    </div>
  );
}
