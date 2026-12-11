// "use client";
// import { hms, mmss, mmssTenth } from "@/lib/pm5/analysis";

// const tone = (diff, good, warn) => (Math.abs(diff) <= good ? "ok" : Math.abs(diff) <= warn ? "warn" : "bad");

// function Big({ label, value, sub, cls = "" }) {
//   return (
//     <div className={"mon-tile " + cls}>
//       <small>{label}</small>
//       <b>{value ?? "—"}</b>
//       {sub && <span>{sub}</span>}
//     </div>
//   );
// }

// export default function WorkoutMonitor({ plan, phase, L, splits }) {
//   if (!plan) return null;
//   const isDist = plan.mode === "distance";
//   const dist = L.distance ?? L.workDistance ?? 0;
//   const elapsed = L.elapsedTime ?? L.workTime ?? 0;
//   const pace = L.currentPace ?? L.pace;
//   const spm = L.strokeRate ?? L.cadence;
//   const power = L.strokePower ?? L.power;
//   const avgPace = L.averagePace > 0 ? L.averagePace : dist > 0 && elapsed > 0 ? (elapsed / dist) * 500 : null;

//   const progress = Math.max(0, Math.min(1, isDist ? dist / plan.total : elapsed / plan.total));
//   const remaining = isDist ? Math.max(0, plan.total - dist) : Math.max(0, plan.total - elapsed);

//   const paceDiff = plan.targetPace && pace > 0 ? pace - plan.targetPace : null; // negative = faster
//   const spmDiff = plan.targetSpm && spm > 0 ? spm - plan.targetSpm : null;

//   // projection from the average pace so far
//   let proj = null;
//   if (avgPace && progress > 0.02 && plan.targetPace) {
//     if (isDist) {
//       const finish = elapsed + (remaining / 500) * avgPace;
//       const target = (plan.total / 500) * plan.targetPace;
//       proj = { label: "Projected finish", value: hms(finish), diff: finish - target, unit: "s" };
//     } else {
//       const d = dist + ((plan.total - elapsed) / avgPace) * 500;
//       const target = (plan.total / plan.targetPace) * 500;
//       proj = { label: "Projected distance", value: `${Math.round(d)} m`, diff: target - d, unit: "m" }; // positive = behind
//     }
//   }

//   const banner = phase === "done" ? "🏁 Workout complete" : phase === "active" ? "🔥 Rowing" : "⏳ Ready. Start rowing on the PM5";

//   return (
//     <section className="monitor">
//       <div className={"mon-banner " + phase}>{banner}</div>
//       <div className="mon-progress"><i style={{ width: progress * 100 + "%" }} /></div>
//       <p className="mon-remaining">
//         {isDist ? `${Math.round(dist)} / ${plan.total} m · ${Math.round(remaining)} m to go` : `${hms(elapsed)} / ${hms(plan.total)} · ${hms(remaining)} to go`}
//       </p>

//       <div className="mon-grid">
//         <Big label="Pace /500m" value={pace > 0 ? mmssTenth(pace) : null}
//           cls={paceDiff != null ? tone(paceDiff, 2, 5) : ""}
//           sub={paceDiff != null ? `${paceDiff < 0 ? "▲" : "▼"} ${Math.abs(paceDiff).toFixed(1)} s ${paceDiff < 0 ? "faster" : "slower"} than ${mmss(plan.targetPace)}` : plan.targetPace ? `target ${mmss(plan.targetPace)}` : null} />
//         <Big label="Stroke rate" value={spm > 0 ? spm : null}
//           cls={spmDiff != null ? tone(spmDiff, 1, 3) : ""}
//           sub={spmDiff != null ? `${spmDiff > 0 ? "+" : ""}${spmDiff} vs target ${plan.targetSpm}` : plan.targetSpm ? `target ${plan.targetSpm}` : null} />
//         <Big label="Power" value={power != null ? `${Math.round(power)} W` : null} sub={L.averagePower ? `avg ${L.averagePower} W` : null} />
//         <Big label="Avg pace" value={avgPace ? mmssTenth(avgPace) : null} sub={L.heartRate > 0 ? `❤ ${L.heartRate} bpm` : null} />
//         <Big label="Time" value={hms(elapsed)} />
//         <Big label="Distance" value={`${Math.round(dist)} m`} />
//       </div>

//       {proj && (
//         <p className={"mon-proj " + (proj.diff <= 0 ? "ok" : "warn")}>
//           {proj.label}: <b>{proj.value}</b> · {Math.abs(proj.diff).toFixed(proj.unit === "s" ? 1 : 0)} {proj.unit} {proj.diff <= 0 ? "ahead of" : "behind"} target pace
//         </p>
//       )}

//       {splits.length > 0 && (
//         <div className="mon-splits">
//           {splits.slice(-6).map((s) => {
//             const d = plan.targetPace ? s.pace - plan.targetPace : null;
//             return (
//               <div key={s.n} className={d != null ? tone(d, 2, 5) : ""}>
//                 <small>{s.label}</small><b>{mmss(s.pace)}</b>
//                 <span>{s.power ? Math.round(s.power) + " W" : ""}{s.spm ? ` · ${s.spm.toFixed(0)} spm` : ""}</span>
//               </div>
//             );
//           })}
//         </div>
//       )}
//     </section>
//   );
// }
// =======================================================
"use client";
import { hms, mmss, mmssTenth } from "@/lib/pm5/analysis";

const tone = (diff, good, warn) => (Math.abs(diff) <= good ? "ok" : Math.abs(diff) <= warn ? "warn" : "bad");

function Big({ label, value, sub, cls = "" }) {
  return (
    <div className={"mon-tile " + cls}>
      <small>{label}</small>
      <b>{value ?? "—"}</b>
      {sub && <span>{sub}</span>}
    </div>
  );
}

export default function WorkoutMonitor({ plan, phase, L, splits }) {
  if (!plan) return null;
  const isDist = plan.mode === "distance";
  const dist = L.distance ?? L.workDistance ?? 0;
  const elapsed = L.elapsedTime ?? L.workTime ?? 0;
  const pace = L.currentPace ?? L.pace;
  const spm = L.strokeRate ?? L.cadence;
  const power = L.strokePower ?? L.power;
  const avgPace = L.averagePace > 0 ? L.averagePace : dist > 0 && elapsed > 0 ? (elapsed / dist) * 500 : null;

  const progress = Math.max(0, Math.min(1, isDist ? dist / plan.total : elapsed / plan.total));
  const remaining = isDist ? Math.max(0, plan.total - dist) : Math.max(0, plan.total - elapsed);

  const paceDiff = plan.targetPace && pace > 0 ? pace - plan.targetPace : null; // negative = faster
  const spmDiff = plan.targetSpm && spm > 0 ? spm - plan.targetSpm : null;

  // projection from the average pace so far
  let proj = null;
  if (avgPace && progress > 0.02 && plan.targetPace) {
    if (isDist) {
      const finish = elapsed + (remaining / 500) * avgPace;
      const target = (plan.total / 500) * plan.targetPace;
      proj = { label: "Projected finish", value: hms(finish), diff: finish - target, unit: "s" };
    } else {
      const d = dist + ((plan.total - elapsed) / avgPace) * 500;
      const target = (plan.total / plan.targetPace) * 500;
      proj = { label: "Projected distance", value: `${Math.round(d)} m`, diff: target - d, unit: "m" }; // positive = behind
    }
  }

  const banner = phase === "done" ? "🏁 Workout complete" : phase === "active" ? "🔥 Rowing" : "⏳ Ready. Start rowing on the PM5";

  return (
    <section className="monitor">
      <div className={"mon-banner " + phase}>{banner}</div>
      <div className="mon-progress"><i style={{ width: progress * 100 + "%" }} /></div>
      <p className="mon-remaining">
        {isDist ? `${Math.round(dist)} / ${plan.total} m · ${Math.round(remaining)} m to go` : `${hms(elapsed)} / ${hms(plan.total)} · ${hms(remaining)} to go`}
      </p>

      <div className="mon-grid">
        <Big label="Pace /500m" value={pace > 0 ? mmssTenth(pace) : null}
          cls={paceDiff != null ? tone(paceDiff, 2, 5) : ""}
          sub={paceDiff != null ? `${paceDiff < 0 ? "▲" : "▼"} ${Math.abs(paceDiff).toFixed(1)} s ${paceDiff < 0 ? "faster" : "slower"} than ${mmss(plan.targetPace)}` : plan.targetPace ? `target ${mmss(plan.targetPace)}` : null} />
        <Big label="Stroke rate" value={spm > 0 ? spm : null}
          cls={spmDiff != null ? tone(spmDiff, 1, 3) : ""}
          sub={spmDiff != null ? `${spmDiff > 0 ? "+" : ""}${spmDiff} vs target ${plan.targetSpm}` : plan.targetSpm ? `target ${plan.targetSpm}` : null} />
        <Big label="Power" value={power != null ? `${Math.round(power)} W` : null} sub={L.averagePower ? `avg ${L.averagePower} W` : null} />
        <Big label="Avg pace" value={avgPace ? mmssTenth(avgPace) : null} sub={L.heartRate > 0 ? `❤ ${L.heartRate} bpm` : null} />
        <Big label="Time" value={hms(elapsed)} />
        <Big label="Distance" value={`${Math.round(dist)} m`} />
      </div>

      {proj && (
        <p className={"mon-proj " + (proj.diff <= 0 ? "ok" : "warn")}>
          {proj.label}: <b>{proj.value}</b> · {Math.abs(proj.diff).toFixed(proj.unit === "s" ? 1 : 0)} {proj.unit} {proj.diff <= 0 ? "ahead of" : "behind"} target pace
        </p>
      )}

      {splits.length > 0 && (
        <div className="mon-splits">
          {splits.slice(-6).map((s) => {
            const d = plan.targetPace ? s.pace - plan.targetPace : null;
            return (
              <div key={s.n} className={d != null ? tone(d, 2, 5) : ""}>
                <small>{s.label}</small><b>{mmss(s.pace)}</b>
                <span>{s.power ? Math.round(s.power) + " W" : ""}{s.spm ? ` · ${s.spm.toFixed(0)} spm` : ""}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
