"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AllDataView,
  AnalysisView,
  ChartsView,
  LiveTiles,
  download,
  toCsv,
} from "@/components/ErgViews";
import {
  eventTimes,
  sampleAt,
  stateAt,
  strokeListFrom,
} from "@/lib/pm5/replay";
import { measurements, sessionDetail } from "@/lib/store";
import { fmtLong, fmtPace, fmtTime } from "@/lib/utils";

const TABS = ["Replay", "Analysis", "All data", "Export"];

export default function SessionPage() {
  const [rec, setRec] = useState(undefined); // undefined = loading, null = not found
  const [tab, setTab] = useState("Replay");
  const [pos, setPos] = useState(0); // replay clock, elapsed seconds
  const [chartPos, setChartPos] = useState(0); // charts update a bit less often
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [splitLen, setSplitLen] = useState(500);
  const [maxHr, setMaxHr] = useState(190);
  const posRef = useRef(0);

  useEffect(() => {
    const id = new URLSearchParams(location.search).get("id");
    if (!id) return setRec(null);
    sessionDetail.get(id).then((r) => {
      setRec(r || null);
      if (r?.plan?.mode === "distance" && r.plan.split)
        setSplitLen(r.plan.split);
      if (r) {
        const end = r.samples.at(-1)?.t ?? 0;
        posRef.current = end;
        setPos(end);
        setChartPos(end);
      } // open at the end
    });
    try {
      const v = +localStorage.getItem("sl_maxhr");
      if (v > 100) setMaxHr(v);
    } catch {}
  }, []);

  const dur = rec?.samples.at(-1)?.t ?? 0;
  const times = useMemo(() => (rec ? eventTimes(rec.rec) : []), [rec]);
  const allStrokes = useMemo(
    () => (rec ? strokeListFrom(rec.strokes) : []),
    [rec],
  );

  // play / pause
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const next = Math.min(dur, posRef.current + 0.1 * speed);
      posRef.current = next;
      setPos(next);
      if (next >= dur) setPlaying(false);
    }, 100);
    return () => clearInterval(id);
  }, [playing, speed, dur]);
  useEffect(() => {
    const id = setInterval(() => setChartPos(posRef.current), 500);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!playing) setChartPos(pos);
  }, [playing, pos]);

  const seek = (v) => {
    posRef.current = v;
    setPos(v);
  };

  // what the live screen showed at this moment
  const cut = useMemo(() => {
    if (!rec) return null;
    const S = rec.samples.filter((s) => s.t <= chartPos);
    const strokes = allStrokes.some((s) => s.t != null)
      ? allStrokes.filter((s) => s.t == null || s.t <= chartPos)
      : allStrokes.slice(
          0,
          Math.ceil(allStrokes.length * (dur ? chartPos / dur : 1)),
        );
    return { S, strokes };
  }, [rec, allStrokes, chartPos, dur]);

  const now = useMemo(() => {
    if (!rec) return { L: {}, G: {} };
    if (pos >= dur) return { L: rec.latest, G: rec.groups }; // the very end = exactly the final state
    const s = sampleAt(rec.samples, pos);
    if (!s?.ts) return { L: {}, G: {} };
    return stateAt(rec.rec, times, s.ts);
  }, [rec, times, Math.floor(pos * 2), dur]); // eslint-disable-line react-hooks/exhaustive-deps

  async function remove() {
    if (!confirm("Delete this saved workout?")) return;
    const row = await measurements.findByDetail(rec.id);
    if (row) await measurements.remove(row.id);
    else await sessionDetail.set(rec.id, undefined);
    location.href = "/measurements";
  }

  if (rec === undefined)
    return (
      <div className="narrow">
        <p className="erg-help">Loading…</p>
      </div>
    );
  if (rec === null)
    return (
      <div className="narrow">
        <header className="pagehead">
          <h1>Session</h1>
        </header>
        <section className="panel">
          <p>
            This saved workout has no detailed data on this device. Workouts
            saved before this feature only keep their summary, and detailed data
            does not move between devices unless you use Export / Import backup.
          </p>
          <Link
            href="/measurements"
            className="btn"
            style={{
              display: "inline-block",
              marginTop: 12,
              textDecoration: "none",
            }}
          >
            Back to sessions
          </Link>
        </section>
      </div>
    );

  const sum = rec.summary;
  return (
    <div className="narrow">
      <header className="pagehead">
        <Link href="/measurements" className="link">
          ← Sessions
        </Link>
        <h1>
          {sum.type === "bike" ? "Bike" : "Rowing"} · {fmtLong(sum.date)}
        </h1>
        <p>
          {sum.distance} km · {fmtTime(sum.time_sec)} ·{" "}
          {fmtPace(sum.type, sum.pace)}
          {sum.watts != null ? ` · ${sum.watts} W` : ""}
          {sum.note ? ` · ${sum.note}` : ""}
        </p>
      </header>

      <div className="tabs">
        {TABS.map((x) => (
          <button
            key={x}
            className={tab === x ? "on" : ""}
            onClick={() => setTab(x)}
          >
            {x}
          </button>
        ))}
      </div>

      {(tab === "Replay" || tab === "All data") && (
        <section className="panel replay">
          <div className="replay-row">
            <button
              className="btn"
              onClick={() => {
                if (pos >= dur) seek(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? "⏸ Pause" : pos >= dur ? "↺ Replay" : "▶ Play"}
            </button>
            <div className="seg">
              {[1, 10, 60].map((s) => (
                <button
                  key={s}
                  className={speed === s ? "on" : ""}
                  onClick={() => setSpeed(s)}
                >
                  ×{s}
                </button>
              ))}
            </div>
            <b className="replay-time">
              {fmtTime(Math.floor(pos))} / {fmtTime(Math.floor(dur))}
            </b>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.floor(dur))}
            step={1}
            value={Math.floor(pos)}
            onChange={(e) => {
              setPlaying(false);
              seek(+e.target.value);
            }}
          />
        </section>
      )}

      {tab === "Replay" && cut && (
        <>
          <LiveTiles L={now.L} />
          <ChartsView S={cut.S} strokeList={cut.strokes} plan={rec.plan} />
        </>
      )}
      {tab === "Analysis" && (
        <AnalysisView
          S={rec.samples}
          strokeList={allStrokes}
          L={rec.latest}
          splitLen={splitLen}
          setSplitLen={setSplitLen}
          maxHr={maxHr}
          setMaxHr={setMaxHr}
        />
      )}
      {tab === "All data" && (
        <AllDataView groups={now.G} erg={now.L.ergMachineType} />
      )}
      {tab === "Export" && (
        <section className="panel">
          <h3 className="erg-h3">Export this workout</h3>
          <p className="erg-help">
            {rec.samples.length} samples · {rec.strokes.length} strokes ·{" "}
            {rec.rec.length} raw messages
            {rec.info?.serialNumber ? ` · PM5 ${rec.info.serialNumber}` : ""}
          </p>
          <div className="erg-actions">
            <button
              className="btn"
              onClick={() =>
                download(
                  `session-${rec.id}.json`,
                  JSON.stringify(rec),
                  "application/json",
                )
              }
            >
              Full JSON
            </button>
            <button
              className="ghost"
              onClick={() =>
                download(
                  `session-${rec.id}-1hz.csv`,
                  toCsv(rec.samples),
                  "text/csv",
                )
              }
            >
              1 Hz CSV
            </button>
            <button
              className="ghost"
              onClick={() =>
                download(
                  `session-${rec.id}-strokes.csv`,
                  toCsv(allStrokes),
                  "text/csv",
                )
              }
            >
              Strokes CSV
            </button>
            <button
              className="ghost"
              onClick={() =>
                download(
                  `session-${rec.id}-raw.csv`,
                  toCsv(rec.rec),
                  "text/csv",
                )
              }
            >
              Raw CSV
            </button>
          </div>
          <div className="erg-actions">
            <button className="ghost" onClick={remove}>
              🗑 Delete this workout
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
