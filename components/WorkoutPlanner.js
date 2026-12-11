// "use client";
// import { useEffect, useState } from "react";
// import { hms, mmss, wattsFromPace } from "@/lib/pm5/analysis";
// import { parseTime } from "@/lib/utils";

// const PRESETS = [
//   { label: "2000 m", mode: "distance", total: "2000", split: "500" },
//   { label: "5000 m", mode: "distance", total: "5000", split: "1000" },
//   { label: "6000 m", mode: "distance", total: "6000", split: "1000" },
//   { label: "10000 m", mode: "distance", total: "10000", split: "2000" },
//   { label: "20:00", mode: "time", total: "20:00", split: "5:00" },
//   { label: "30:00", mode: "time", total: "30:00", split: "10:00" },
//   { label: "60:00", mode: "time", total: "60:00", split: "10:00" },
// ];
// const EMPTY = { mode: "distance", total: "6000", split: "1000", pace: "", spm: "", sendPace: false };

// // Turns the form into a plan object, or an error message
// export function readPlan(f) {
//   const isDist = f.mode === "distance";
//   const total = isDist ? +f.total : parseTime(f.total);
//   const split = f.split === "" ? 0 : isDist ? +f.split : parseTime(f.split);
//   if (!total || total <= 0) return { error: isDist ? "Enter the distance in metres." : "Enter the time, like 30:00 or 30." };
//   if (isDist && (total < 100 || total > 50000)) return { error: "Distance must be between 100 and 50,000 m." };
//   if (!isDist && (total < 20 || total > 36000)) return { error: "Time must be between 0:20 and 10:00:00." };
//   if (f.split !== "" && (!split || split <= 0)) return { error: "Split is not valid. Leave it empty for no splits." };
//   if (split && split >= total) return { error: "Split must be shorter than the workout." };
//   const targetPace = f.pace === "" ? null : parseTime(f.pace);
//   if (f.pace !== "" && (!targetPace || targetPace < 60 || targetPace > 400)) return { error: "Target pace like 2:05 (between 1:00 and 6:40 per 500 m)." };
//   const targetSpm = f.spm === "" ? null : +f.spm;
//   if (f.spm !== "" && (!targetSpm || targetSpm < 10 || targetSpm > 60)) return { error: "Target stroke rate must be between 10 and 60." };
//   return { plan: { mode: f.mode, total, split, targetPace, targetSpm, sendPace: !!f.sendPace && !!targetPace } };
// }

// export default function WorkoutPlanner({ canSend, blocked, busy, result, onReady, onEnd, hasPlan }) {
//   const [f, setF] = useState(EMPTY);
//   const [err, setErr] = useState("");

//   useEffect(() => { try { const s = JSON.parse(localStorage.getItem("sl_plan_form")); if (s) setF({ ...EMPTY, ...s }); } catch {} }, []);
//   useEffect(() => { try { localStorage.setItem("sl_plan_form", JSON.stringify(f)); } catch {} }, [f]);

//   const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
//   const parsed = readPlan(f);
//   const p = parsed.plan;
//   const isDist = f.mode === "distance";

//   let summary = null;
//   if (p) {
//     const parts = [isDist ? `${p.total} m` : hms(p.total)];
//     parts.push(p.split ? `splits every ${isDist ? p.split + " m" : hms(p.split)}` : "no splits");
//     if (p.targetPace) {
//       parts.push(`target ${mmss(p.targetPace)} /500m (≈ ${Math.round(wattsFromPace(p.targetPace))} W)`);
//       parts.push(isDist ? `finish ≈ ${hms((p.total / 500) * p.targetPace)}` : `distance ≈ ${Math.round((p.total / p.targetPace) * 500)} m`);
//     }
//     if (p.targetSpm) parts.push(`${p.targetSpm} spm`);
//     summary = parts.join(" · ");
//   }

//   async function go() {
//     setErr("");
//     if (parsed.error) return setErr(parsed.error);
//     await onReady(p);
//   }

//   return (
//     <section className="panel">
//       <h3 className="erg-h3">{hasPlan ? "New workout" : "Set up your workout"}</h3>
//       <div className="tabs">
//         <button className={isDist ? "on" : ""} onClick={() => setF({ ...f, mode: "distance", total: "6000", split: "1000" })}>By distance</button>
//         <button className={!isDist ? "on" : ""} onClick={() => setF({ ...f, mode: "time", total: "30:00", split: "10:00" })}>By time</button>
//       </div>
//       <div className="chips">
//         {PRESETS.filter((x) => x.mode === f.mode).map((x) => (
//           <button key={x.label} className="chip" onClick={() => setF({ ...f, total: x.total, split: x.split })}>{x.label}</button>
//         ))}
//       </div>
//       <div className="grid3">
//         <label>{isDist ? "Distance (m)" : "Time (mm:ss or minutes)"}<input value={f.total} onChange={set("total")} inputMode={isDist ? "numeric" : "text"} /></label>
//         <label>{isDist ? "Split every (m)" : "Split every (mm:ss)"}<input value={f.split} onChange={set("split")} placeholder="none" /></label>
//         <span />
//         <label>Target pace /500m<input value={f.pace} onChange={set("pace")} placeholder="optional, e.g. 2:05" /></label>
//         <label>Target stroke rate<input value={f.spm} onChange={set("spm")} inputMode="numeric" placeholder="optional, e.g. 24" /></label>
//       </div>
//       <label className="check-row">
//         <input type="checkbox" checked={f.sendPace} onChange={set("sendPace")} />
//         Also send the target pace to the PM5 (pace boat, experimental)
//       </label>
//       {summary && <p className="erg-help">{summary}</p>}
//       {(err || parsed.error) && f.total !== "" && err && <p className="err">{err}</p>}
//       {blocked && <p className="err">{blocked}</p>}
//       <div className="erg-actions">
//         <button className="btn" disabled={!canSend || busy} onClick={go}>{busy ? "Sending…" : "✅ Ready · show on PM5"}</button>
//         {hasPlan && canSend && <button className="ghost" disabled={busy} onClick={onEnd}>End workout on PM5</button>}
//       </div>
//       {result && (
//         <div className={"notice " + (result.ok ? "ok" : "warn")}>
//           <b>{result.ok ? "Sent. Check the PM5 screen: your workout should be waiting for you. Start rowing when you are ready." : "The PM5 did not clearly accept the workout."}</b>
//           {!result.ok && <p>Make sure the PM5 is on its main menu (not in the middle of a workout) and try again. Details below.</p>}
//           <details><summary>Technical log</summary><pre>{result.log.join("\n")}</pre></details>
//         </div>
//       )}
//     </section>
//   );
// }

// =================================================================================
"use client";
import { useEffect, useState } from "react";
import { hms, mmss, wattsFromPace } from "@/lib/pm5/analysis";
import { parseTime } from "@/lib/utils";

const PRESETS = [
  { label: "2000 m", mode: "distance", total: "2000", split: "500" },
  { label: "5000 m", mode: "distance", total: "5000", split: "1000" },
  { label: "6000 m", mode: "distance", total: "6000", split: "1000" },
  { label: "10000 m", mode: "distance", total: "10000", split: "2000" },
  { label: "20:00", mode: "time", total: "20:00", split: "5:00" },
  { label: "30:00", mode: "time", total: "30:00", split: "10:00" },
  { label: "60:00", mode: "time", total: "60:00", split: "10:00" },
];
const EMPTY = { mode: "distance", total: "6000", split: "1000", pace: "", spm: "", sendPace: false };

// Turns the form into a plan object, or an error message
export function readPlan(f) {
  const isDist = f.mode === "distance";
  const total = isDist ? +f.total : parseTime(f.total);
  const split = f.split === "" ? 0 : isDist ? +f.split : parseTime(f.split);
  if (!total || total <= 0) return { error: isDist ? "Enter the distance in metres." : "Enter the time, like 30:00 or 30." };
  if (isDist && (total < 100 || total > 50000)) return { error: "Distance must be between 100 and 50,000 m." };
  if (!isDist && (total < 20 || total > 36000)) return { error: "Time must be between 0:20 and 10:00:00." };
  if (f.split !== "" && (!split || split <= 0)) return { error: "Split is not valid. Leave it empty for no splits." };
  if (split && split >= total) return { error: "Split must be shorter than the workout." };
  const targetPace = f.pace === "" ? null : parseTime(f.pace);
  if (f.pace !== "" && (!targetPace || targetPace < 60 || targetPace > 400)) return { error: "Target pace like 2:05 (between 1:00 and 6:40 per 500 m)." };
  const targetSpm = f.spm === "" ? null : +f.spm;
  if (f.spm !== "" && (!targetSpm || targetSpm < 10 || targetSpm > 60)) return { error: "Target stroke rate must be between 10 and 60." };
  return { plan: { mode: f.mode, total, split, targetPace, targetSpm, sendPace: !!f.sendPace && !!targetPace } };
}

export default function WorkoutPlanner({ canSend, blocked, busy, result, onReady, onEnd, hasPlan }) {
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState("");

  useEffect(() => { try { const s = JSON.parse(localStorage.getItem("sl_plan_form")); if (s) setF({ ...EMPTY, ...s }); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("sl_plan_form", JSON.stringify(f)); } catch {} }, [f]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const parsed = readPlan(f);
  const p = parsed.plan;
  const isDist = f.mode === "distance";

  let summary = null;
  if (p) {
    const parts = [isDist ? `${p.total} m` : hms(p.total)];
    parts.push(p.split ? `splits every ${isDist ? p.split + " m" : hms(p.split)}` : "no splits");
    if (p.targetPace) {
      parts.push(`target ${mmss(p.targetPace)} /500m (≈ ${Math.round(wattsFromPace(p.targetPace))} W)`);
      parts.push(isDist ? `finish ≈ ${hms((p.total / 500) * p.targetPace)}` : `distance ≈ ${Math.round((p.total / p.targetPace) * 500)} m`);
    }
    if (p.targetSpm) parts.push(`${p.targetSpm} spm`);
    summary = parts.join(" · ");
  }

  async function go() {
    setErr("");
    if (parsed.error) return setErr(parsed.error);
    await onReady(p);
  }

  return (
    <section className="panel">
      <h3 className="erg-h3">{hasPlan ? "New workout" : "Set up your workout"}</h3>
      <div className="tabs">
        <button className={isDist ? "on" : ""} onClick={() => setF({ ...f, mode: "distance", total: "6000", split: "1000" })}>By distance</button>
        <button className={!isDist ? "on" : ""} onClick={() => setF({ ...f, mode: "time", total: "30:00", split: "10:00" })}>By time</button>
      </div>
      <div className="chips">
        {PRESETS.filter((x) => x.mode === f.mode).map((x) => (
          <button key={x.label} className="chip" onClick={() => setF({ ...f, total: x.total, split: x.split })}>{x.label}</button>
        ))}
      </div>
      <div className="grid3">
        <label>{isDist ? "Distance (m)" : "Time (mm:ss or minutes)"}<input value={f.total} onChange={set("total")} inputMode={isDist ? "numeric" : "text"} /></label>
        <label>{isDist ? "Split every (m)" : "Split every (mm:ss)"}<input value={f.split} onChange={set("split")} placeholder="none" /></label>
        <span />
        <label>Target pace /500m<input value={f.pace} onChange={set("pace")} placeholder="optional, e.g. 2:05" /></label>
        <label>Target stroke rate<input value={f.spm} onChange={set("spm")} inputMode="numeric" placeholder="optional, e.g. 24" /></label>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={f.sendPace} onChange={set("sendPace")} />
        Also send the target pace to the PM5 (pace boat, experimental)
      </label>
      {summary && <p className="erg-help">{summary}</p>}
      {(err || parsed.error) && f.total !== "" && err && <p className="err">{err}</p>}
      {blocked && <p className="err">{blocked}</p>}
      <div className="erg-actions">
        <button className="btn" disabled={!canSend || busy} onClick={go}>{busy ? "Sending…" : "✅ Ready · show on PM5"}</button>
        {hasPlan && canSend && <button className="ghost" disabled={busy} onClick={onEnd}>End workout on PM5</button>}
      </div>
      {result && (
        <div className={"notice " + (result.ok ? "ok" : "warn")}>
          <b>{result.ok ? "Sent. Check the PM5 screen: your workout should be waiting for you. Start rowing when you are ready." : "The PM5 did not clearly accept the workout."}</b>
          {!result.ok && <p>Make sure the PM5 is on its main menu (not in the middle of a workout) and try again. Details below.</p>}
          <details><summary>Technical log</summary><pre>{result.log.join("\n")}</pre></details>
        </div>
      )}
    </section>
  );
}
