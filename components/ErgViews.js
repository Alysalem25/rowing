"use client";
import { useMemo } from "react";
import { pm5fields, pm5printables } from "@/lib/pm5/fields";
import { hrZones, mmss, splits as calcSplits, summaryRows } from "@/lib/pm5/analysis";
import { BarBox, COLORS, LineBox, ScatterBox, mmssAxis } from "@/components/ErgCharts";
import { fmtTime } from "@/lib/utils";

export function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function toCsv(rows) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

function show(key, v, erg) {
  const f = pm5fields[key];
  if (!f) return String(v);
  try { return f.printable(v, erg); } catch { return String(v); }
}
const rawText = (v) => (typeof v === "number" && !Number.isInteger(v) ? v.toFixed(3) : String(v));

// ---- big live numbers ----
export function LiveTiles({ L }) {
  const erg = L.ergMachineType;
  const t = L.elapsedTime ?? L.workTime;
  const tiles = [
    { label: "Time", v: t != null ? fmtTime(Math.floor(t)) : null, big: true },
    { label: "Distance", v: (L.distance ?? L.workDistance) != null ? Math.round(L.distance ?? L.workDistance) + " m" : null, big: true },
    { label: "Pace", v: (L.currentPace ?? L.pace) != null ? pm5printables.pace(L.currentPace ?? L.pace, erg) : null, big: true },
    { label: "Power", v: (L.strokePower ?? L.power) != null ? Math.round(L.strokePower ?? L.power) + " W" : null, big: true },
    { label: "Stroke rate", v: (L.strokeRate ?? L.cadence) != null ? (L.strokeRate ?? L.cadence) + " spm" : null },
    { label: "Heart rate", v: L.heartRate != null ? pm5printables.heartRate(L.heartRate) : null },
    { label: "Avg pace", v: L.averagePace != null ? pm5printables.pace(L.averagePace, erg) : null },
    { label: "Avg power", v: L.averagePower != null ? L.averagePower + " W" : null },
    { label: "Calories", v: (L.totalCalories ?? L.calories) != null ? (L.totalCalories ?? L.calories) + " cal" : null },
    { label: "Drag factor", v: L.dragFactor ?? null },
    { label: "Stroke count", v: L.strokeCount ?? null },
    { label: "Stroke state", v: L.strokeState != null ? pm5printables.strokeState(L.strokeState) : null },
    { label: "Workout state", v: L.workoutState != null ? pm5printables.workoutState(L.workoutState) : null },
  ];
  return (
    <div className="erg-tiles">
      {tiles.map((x) => (
        <div key={x.label} className={"tile" + (x.big ? " big" : "")}>
          <small>{x.label}</small>
          <b>{x.v ?? "—"}</b>
        </div>
      ))}
    </div>
  );
}

// ---- all the charts ----
export function ChartsView({ S, strokeList, plan }) {
  const ser = (key, name, color = COLORS.aqua) => ({ key, name, color });
  const time = (title, series, extra = {}) => <LineBox title={title} data={S} series={series} {...extra} />;
  const stroke = (title, series, extra = {}) => (
    <LineBox title={title} data={strokeList} xKey="n" xFmt={(v) => `#${v}`} series={series} {...extra} />
  );
  return (
    <>
      {S.length < 2 && <p className="erg-help">Charts fill in once the PM5 reports time.</p>}
      <h2 className="erg-h">Over time</h2>
      <div className="charts-grid">
        {time("Pace /500m (faster is up)", [ser("pace", "Pace", COLORS.sun), ser("avgPace", "Avg pace", COLORS.aqua)], { yFmt: mmssAxis, reversed: true, refY: plan?.targetPace ? { value: plan.targetPace, label: "Target" } : null })}
        {time("Power (W)", [ser("power", "Power", COLORS.flame), ser("avgPower", "Avg power", COLORS.aqua)])}
        {time("Stroke rate (spm)", [ser("spm", "spm", COLORS.sun)], { refY: plan?.targetSpm ? { value: plan.targetSpm, label: "Target" } : null })}
        {time("Heart rate (bpm)", [ser("hr", "bpm", COLORS.flame)])}
        {time("Distance (m)", [ser("dist", "Distance")])}
        {time("Speed (km/h)", [ser("speedKmh", "km/h", COLORS.sun)])}
        {time("Calories", [ser("cal", "Calories", COLORS.flame)])}
        {time("Calorie burn rate (cal/hr)", [ser("calHr", "cal/hr", COLORS.sun)])}
        {time("Drag factor", [ser("drag", "Drag")])}
      </div>
      <h2 className="erg-h">Per stroke</h2>
      <div className="charts-grid">
        {stroke("Drive length (m)", [ser("driveLength", "Drive length")])}
        {stroke("Drive vs recovery time (s)", [ser("driveTime", "Drive", COLORS.flame), ser("recovery", "Recovery", COLORS.aqua)])}
        {stroke("Recovery : drive ratio", [ser("ratio", "Ratio", COLORS.sun)])}
        {stroke("Peak & average force (N)", [ser("peakN", "Peak", COLORS.flame), ser("avgN", "Average", COLORS.aqua)])}
        {stroke("Force ratio (avg / peak)", [ser("forceRatio", "Ratio", COLORS.sun)])}
        {stroke("Work per stroke (J)", [ser("workJ", "Joules", COLORS.flame)])}
        {stroke("Stroke power (W)", [ser("power", "Watts", COLORS.flame)])}
        {stroke("Distance per stroke (m)", [ser("strokeDist", "m/stroke")])}
        {stroke("Drive speed (m/s)", [ser("driveSpeed", "m/s", COLORS.sun)])}
        {stroke("Stroke rate from timing (spm)", [ser("spm", "spm")])}
        {stroke("Stroke calorie burn (cal/hr)", [ser("calHr", "cal/hr", COLORS.sun)])}
      </div>
    </>
  );
}

// ---- calculated values, splits, zones, scatter plots ----
export function AnalysisView({ S, strokeList, L, splitLen, setSplitLen, maxHr, setMaxHr }) {
  const A = useMemo(() => ({
    rows: summaryRows(S, strokeList, L),
    splits: calcSplits(S, splitLen),
    zones: hrZones(S, maxHr),
  }), [S, strokeList, L, splitLen, maxHr]);
  return (
    <>
      <div className="field-row">
        <label>Split every
          <select value={splitLen} onChange={(e) => setSplitLen(+e.target.value)}>
            {[100, 250, 500, 1000, 2000].map((n) => <option key={n} value={n}>{n} m</option>)}
          </select>
        </label>
        <label>Max heart rate
          <input type="number" min="100" max="230" value={maxHr} onChange={(e) => setMaxHr(+e.target.value || 190)} />
        </label>
      </div>

      <section className="panel">
        <h3 className="erg-h3">Calculated values</h3>
        {A.rows.length === 0 && <p className="erg-help">Waiting for data…</p>}
        <div className="kv">
          {A.rows.map((r) => <div key={r.label}><span>{r.label}</span><b>{r.value}</b></div>)}
        </div>
      </section>

      {A.splits.length > 0 && (
        <section className="panel">
          <h3 className="erg-h3">Splits ({splitLen} m)</h3>
          <div className="split-wrap">
            <table className="split">
              <thead><tr><th>#</th><th>At</th><th>Time</th><th>Pace /500m</th><th>Power</th><th>SPM</th><th>HR</th></tr></thead>
              <tbody>
                {A.splits.map((s) => (
                  <tr key={s.n}>
                    <td>{s.n}</td><td>{s.label}</td><td>{mmss(s.time)}</td><td><b>{mmss(s.pace)}</b></td>
                    <td>{s.power ? Math.round(s.power) + " W" : "—"}</td>
                    <td>{s.spm ? s.spm.toFixed(1) : "—"}</td>
                    <td>{s.hr ? Math.round(s.hr) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="charts-grid">
        <BarBox title="Split pace /500m" data={A.splits.map((s) => ({ ...s, pace: +s.pace.toFixed(1) }))} xKey="label" yKey="pace" yFmt={mmssAxis} color={COLORS.sun}
          domain={A.splits.length ? [Math.max(0, Math.floor(Math.min(...A.splits.map((s) => s.pace)) - 10)), "auto"] : undefined} />
        <BarBox title="Split power (W)" data={A.splits.filter((s) => s.power).map((s) => ({ ...s, power: Math.round(s.power) }))} xKey="label" yKey="power" color={COLORS.flame} />
        <BarBox title={`Time in heart-rate zones (min, max HR ${maxHr})`} data={A.zones} xKey="zone" yKey="minutes" color={COLORS.aqua} />
        <ScatterBox title="Power vs stroke rate" data={S} xKey="spm" yKey="power" xName="spm" yName="W" />
        <ScatterBox title="Peak force (N) vs drive length (m)" data={strokeList} xKey="driveLength" yKey="peakN" xName="m" yName="N" />
        <ScatterBox title="Pace vs heart rate" data={S} xKey="hr" yKey="pace" xName="bpm" yName="s/500m" />
      </div>
    </>
  );
}

// ---- every raw field, grouped by PM5 message ----
export function AllDataView({ groups, erg }) {
  return (
    <>
      {Object.keys(groups).length === 0 && <p className="erg-help">No data yet.</p>}
      {Object.entries(groups).map(([name, data]) => (
        <section key={name} className="group">
          <h3>{name}</h3>
          <table>
            <tbody>
              {Object.entries(data).map(([k, v]) => (
                <tr key={k}>
                  <td>{pm5fields[k]?.label ?? k}</td>
                  <td>{show(k, v, erg)}</td>
                  <td>{rawText(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
