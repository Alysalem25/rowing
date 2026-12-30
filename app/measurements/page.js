"use client";
import { useCallback, useEffect, useState } from "react";
import {
  TYPES,
  calcPace,
  fmtLong,
  fmtPace,
  fmtTime,
  parsePace,
  parseTime,
  toKey,
} from "@/lib/utils";
import { measurements } from "@/lib/store";
import Backup from "@/components/Backup";
import Link from "next/link";
const empty = { distance: "", time: "", pace: "", watts: "", note: "" };

export default function Measurements() {
  const [type, setType] = useState("rowing");
  const [filter, setFilter] = useState("all");
  const [date, setDate] = useState(toKey(new Date()));
  const [f, setF] = useState(empty);
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setRows(await measurements.list());
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const dist = f.distance === "" ? null : +f.distance;
  const timeSec = parseTime(f.time);
  const auto = calcPace(type, dist, timeSec);

  async function save(e) {
    e.preventDefault();
    if (dist == null && timeSec == null)
      return setErr("Enter at least a distance or a time.");
    setErr("");
    const pace = f.pace !== "" ? parsePace(type, f.pace) : auto;
    await measurements.add({
      type,
      date,
      distance: dist,
      time_sec: timeSec,
      pace,
      watts: f.watts === "" ? null : +f.watts,
      note: f.note,
    });
    setF(empty);
    load();
  }
  async function remove(id) {
    if (!confirm("Delete this session?")) return;
    await measurements.remove(id);
    load();
  }

  const shown = filter === "all" ? rows : rows.filter((r) => r.type === filter);
  const totalKm = shown.reduce((s, r) => s + (r.distance || 0), 0);
  const bestWatts = Math.max(0, ...shown.map((r) => r.watts || 0));

  return (
    <div className="narrow">
      <header className="pagehead">
        <h1>Sessions</h1>
        <p>Log every effort. Watch the numbers climb.</p>
      </header>

      <section className="panel">
        <div className="tabs">
          {Object.entries(TYPES).map(([k, v]) => (
            <button
              key={k}
              className={type === k ? "on" : ""}
              onClick={() => {
                setType(k);
                setF(empty);
              }}
            >
              {v.icon} {v.label}
            </button>
          ))}
        </div>
        <form onSubmit={save}>
          <div className="grid3">
            <label>
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Distance (km)
              <input
                inputMode="decimal"
                placeholder="6"
                value={f.distance}
                onChange={(e) => setF({ ...f, distance: e.target.value })}
              />
            </label>
            <label>
              Time
              <input
                placeholder="24:30"
                value={f.time}
                onChange={(e) => setF({ ...f, time: e.target.value })}
              />
            </label>
            <label>
              {TYPES[type].paceLabel}
              <input
                placeholder={
                  auto != null
                    ? `Auto: ${type === "bike" ? auto : fmtTime(auto)}`
                    : TYPES[type].paceHint
                }
                value={f.pace}
                onChange={(e) => setF({ ...f, pace: e.target.value })}
              />
            </label>
            <label>
              Avg watts
              <input
                inputMode="numeric"
                placeholder="180"
                value={f.watts}
                onChange={(e) => setF({ ...f, watts: e.target.value })}
              />
            </label>
            <label>
              Note
              <input
                placeholder="Optional"
                value={f.note}
                onChange={(e) => setF({ ...f, note: e.target.value })}
              />
            </label>
          </div>
          {err && <p className="err">{err}</p>}
          <button className="btn wide" type="submit">
            Save session
          </button>
        </form>
      </section>

      <div className="tabs filter">
        <button
          className={filter === "all" ? "on" : ""}
          onClick={() => setFilter("all")}
        >
          All
        </button>
        {Object.entries(TYPES).map(([k, v]) => (
          <button
            key={k}
            className={filter === k ? "on" : ""}
            onClick={() => setFilter(k)}
          >
            {v.icon} {v.label}
          </button>
        ))}
      </div>

      <div className="totals">
        <div>
          <b>{shown.length}</b>
          <span>Sessions</span>
        </div>
        <div>
          <b>{totalKm.toFixed(1)}</b>
          <span>Total km</span>
        </div>
        <div>
          <b>{bestWatts || "—"}</b>
          <span>Best avg watts</span>
        </div>
      </div>

      <section className="list">
        {shown.length === 0 && (
          <p className="rest">No sessions yet. Log your first one! 🚣</p>
        )}
        {shown.map((r) => (
          <article key={r.id} className={"m " + r.type}>
            <div className="m-top">
              <b>
                {TYPES[r.type].icon} {TYPES[r.type].label}
              </b>
              <span>{fmtLong(r.date)}</span>
              <button
                className="x"
                aria-label="Delete"
                onClick={() => remove(r.id)}
              >
                ✕
              </button>
            </div>
            <div className="stats">
              <div>
                <small>Distance</small>
                <strong>
                  {r.distance ?? "—"}
                  <i> km</i>
                </strong>
              </div>
              <div>
                <small>Time</small>
                <strong>{fmtTime(r.time_sec)}</strong>
              </div>
              <div>
                <small>Avg pace</small>
                <strong>{fmtPace(r.type, r.pace)}</strong>
              </div>
              <div>
                <small>Avg watts</small>
                <strong>
                  {r.watts ?? "—"}
                  <i> W</i>
                </strong>
              </div>
            </div>
            {r.note && <p className="m-note">{r.note}</p>}
            {r.detail && <Link className="open-link" href={`/session?id=${r.detail}`}>▶ Open full analysis</Link>}
          </article>
        ))}
      </section>
      <Backup />
    </div>
  );
}
