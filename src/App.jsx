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

function Ring({ pct }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="ring" role="img" aria-label={`${pct}% of emails loaded`}>
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} className="ring-bg" />
        <circle cx="60" cy="60" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ "--full": c }} transform="rotate(-90 60 60)" />
      </svg>
      <div className="ring-txt"><b>{pct}%</b><span>loaded</span></div>
    </div>
  );
}

function Flow({ emails, loaded, remain }) {
  const scale = Math.max(emails, loaded + remain, 1);
  const pct = (v) => `${(v / scale) * 100}%`;
  return (
    <div className="flow" role="img" aria-label={`${loaded} loaded and ${remain} remaining of ${emails} emails`}>
      <div className="flow-bar">
        <i className="seg loaded" style={{ width: pct(loaded) }} title={`Loaded to QB: ${fmt(loaded)}`} />
        <i className="seg remain" style={{ width: pct(remain) }} title={`Remain: ${fmt(remain)}`} />
      </div>
      <div className="flow-key">
        <span><i className="sw loaded" />Loaded to QB</span>
        <span><i className="sw remain" />Remain</span>
        <span className="flow-total">Emails from Outlook: {fmt(emails)}</span>
      </div>
    </div>
  );
}

function Today({ label, value, prev, tone }) {
  const diff = value !== null && prev !== null ? value - prev : null;
  return (
    <div className={`today-row ${tone}`}>
      <dt>{label}</dt>
      <dd className={value === null ? "none" : ""}>{value === null ? "Not entered" : fmt(value)}</dd>
      {diff !== null && <div className="delta">{diff === 0 ? "Same as yesterday" : `${diff > 0 ? "+" : "−"}${fmt(Math.abs(diff))} vs yesterday`}</div>}
    </div>
  );
}

function EntryDrawer({ open, onClose, onSaved }) {
  const [f, setF] = useState({ date: localToday(), emails: "", loaded: "", remain: "", password: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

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
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
    setBusy(false);
  };

  return (
    <>
      <div className={`scrim ${open ? "on" : ""}`} onClick={onClose} />
      <aside className={`drawer ${open ? "on" : ""}`} aria-hidden={!open} aria-label="Add daily counts">
        <form onSubmit={submit}>
          <div className="drawer-head">
            <h2>Add daily counts</h2>
            <button type="button" className="x" onClick={onClose} aria-label="Close">×</button>
          </div>
          <p className="hint">Saving a date that already has counts replaces them.</p>
          <label>Date<input type="date" required value={f.date} onChange={set("date")} /></label>
          <label>Emails from Outlook<input type="number" min="0" step="1" required value={f.emails} onChange={set("emails")} /></label>
          <label>Invoices loaded to QB<input type="number" min="0" step="1" required value={f.loaded} onChange={set("loaded")} /></label>
          <label>Remain<input type="number" min="0" step="1" required value={f.remain} onChange={set("remain")} /></label>
          <label>Entry password<input type="password" required autoComplete="off" value={f.password} onChange={set("password")} /></label>
          <button type="submit" className="save" disabled={busy}>{busy ? "Saving…" : "Save counts"}</button>
          {msg && <p className={msg.ok ? "ok" : "bad"} role="status">{msg.text}</p>}
        </form>
      </aside>
    </>
  );
}

export default function App() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState(false);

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
  const yRow = (() => {
    const d = new Date(); d.setDate(d.getDate() - 1);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return (rows || []).find((r) => r.date === k);
  })();
  const prevVal = (k) => (yRow ? yRow[k] : null);
  const rate = totals.emails ? Math.min(Math.round((totals.loaded / totals.emails) * 100), 100) : 0;
  const [active, setActive] = useState("overview");
  useEffect(() => {
    const ids = ["overview", "months", "days"];
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-30% 0px -60% 0px" }
    );
    ids.forEach((i) => { const el = document.getElementById(i); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [rows, filtered.length]);
  const maxMonth = Math.max(1, ...monthly.map((m) => Math.max(m.emails, m.loaded + m.remain)));
  const todayLong = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const empty = rows !== null && filtered.length === 0;

  return (
    <div className="app">
      <nav className="rail">
        <img src="/vg-logo-white.png" alt="Value Global" className="logo" />
        <div className="rail-title">Aggregate Invoice Agent</div>

        <div className="rail-nav">
          {[["overview", "Overview"], ["months", "Month by month"], ["days", "Day by day"]].map(([id, label]) => (
            <a key={id} href={`#${id}`} className={active === id ? "on" : ""}>{label}</a>
          ))}
        </div>

        <div className="rail-group">
          <div className="rail-h">Date range</div>
          <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          {(from || to) && <button className="link" onClick={() => { setFrom(""); setTo(""); }}>Clear dates</button>}
        </div>

        <div className="rail-actions">
          <button className="add" onClick={() => setOpen(true)}>Add counts</button>
          <button className="dl" disabled={!monthly.length} onClick={() => downloadMonthlyXlsx(monthly)}>Download Excel</button>
        </div>

        <div className="rail-foot">Prepared by Value Global<br />www.valueglobal.net</div>
      </nav>

      <main className="main">
        <header className="top">
          <h1>Invoice processing</h1>
          <span className="date">{todayLong}</span>
        </header>

        {error && <div className="banner">Could not load data: {error}. Check the Airtable settings in Vercel.</div>}

        {rows === null ? (
          <p className="muted">Loading…</p>
        ) : empty ? (
          <section className="blank">
            <h2>No counts yet</h2>
            <p>Add the first day to start the monthly totals.</p>
            <button className="add solid" onClick={() => setOpen(true)}>Add counts</button>
          </section>
        ) : (
          <>
            <section className="story" id="overview">
              <div className="story-row">
              <p className="lede">
                Of <b>{fmt(totals.emails)}</b> invoice emails, <b>{fmt(totals.loaded)}</b> are loaded to QuickBooks
                and <b className="r">{fmt(totals.remain)}</b> remain.
              </p>
              <Ring pct={rate} />
              </div>
              <Flow {...totals} />
            </section>

            <section className="today">
              <h2>Today</h2>
              <dl>
                <Today label="Emails from Outlook" value={todayVal("emails")} prev={prevVal("emails")} tone="blue" />
                <Today label="Loaded to QB" value={todayVal("loaded")} prev={prevVal("loaded")} tone="navy" />
                <Today label="Remain" value={todayVal("remain")} prev={prevVal("remain")} tone="red" />
              </dl>
            </section>

            <section className="ledger" id="months">
              <h2>Month by month</h2>
              <table>
                <thead>
                  <tr><th>Month</th><th className="num">Emails</th><th className="num">Loaded</th><th className="num">Remain</th><th className="num">Loaded %</th><th className="bars-h">Loaded and remain against emails</th></tr>
                </thead>
                <tbody>
                  {monthly.map((m) => (
                    <tr key={m.key}>
                      <td className="mo">{monthLabel(m.key)}</td>
                      <td className="num">{fmt(m.emails)}</td>
                      <td className="num">{fmt(m.loaded)}</td>
                      <td className="num r">{fmt(m.remain)}</td>
                      <td className="num pct">{m.emails ? Math.min(Math.round((m.loaded / m.emails) * 100), 100) : 0}%</td>
                      <td>
                        <div className="track" style={{ width: `${(m.emails / maxMonth) * 100}%` }}>
                          <i className="seg loaded" style={{ width: `${m.emails ? Math.min((m.loaded / m.emails) * 100, 100) : 0}%` }} />
                          <i className="seg remain" style={{ width: `${m.emails ? Math.min((m.remain / m.emails) * 100, 100) : 0}%` }} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><td>Total</td><td className="num">{fmt(totals.emails)}</td><td className="num">{fmt(totals.loaded)}</td><td className="num">{fmt(totals.remain)}</td><td className="num">{rate}%</td><td /></tr>
                </tfoot>
              </table>
            </section>

            <section className="daily" id="days">
              <h2>Day by day</h2>
              <div className="scroll">
                <table>
                  <thead>
                    <tr><th>Date</th><th className="num">Emails</th><th className="num">Loaded</th><th className="num">Remain</th></tr>
                  </thead>
                  <tbody>
                    {[...filtered].reverse().map((r) => (
                      <tr key={r.date} className={r.date === localToday() ? "is-today" : ""}>
                        <td>{r.date}</td>
                        <td className="num">{fmt(r.emails)}</td>
                        <td className="num">{fmt(r.loaded)}</td>
                        <td className="num r">{fmt(r.remain)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <EntryDrawer open={open} onClose={() => setOpen(false)} onSaved={load} />
    </div>
  );
}
