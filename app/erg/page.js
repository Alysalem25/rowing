// "use client";
// import { useEffect, useRef, useState } from "react";
// import { PM5 } from "@/lib/pm5/ble";
// import { PM5HID } from "@/lib/pm5/hid";
// import { pm5fields, pm5printables } from "@/lib/pm5/fields";
// import { measurements } from "@/lib/store";
// import { calcPace, fmtPace, fmtTime, toKey } from "@/lib/utils";

// const BLE_GROUPS = {
//   0x31: "General status",
//   0x32: "Additional status",
//   0x33: "Additional status 2",
//   0x35: "Stroke data",
//   0x36: "Additional stroke data",
//   0x37: "Split / interval",
//   0x38: "Additional split / interval",
//   0x39: "End of workout",
//   0x3a: "End of workout (additional)",
//   0x3b: "Heart-rate belt",
//   0x3c: "End of workout (additional 2)",
// };
// const HID_GROUPS = { workout: "Workout (USB)", stroke: "Stroke (USB)" };

// function show(key, v, erg) {
//   const f = pm5fields[key];
//   if (!f) return String(v);
//   try {
//     return f.printable(v, erg);
//   } catch {
//     return String(v);
//   }
// }
// const rawText = (v) =>
//   typeof v === "number" && !Number.isInteger(v) ? v.toFixed(3) : String(v);

// function download(name, text, type) {
//   const a = document.createElement("a");
//   a.href = URL.createObjectURL(new Blob([text], { type }));
//   a.download = name;
//   a.click();
//   setTimeout(() => URL.revokeObjectURL(a.href), 1000);
// }

// function toCsv(rows) {
//   const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
//   const esc = (v) =>
//     v == null
//       ? ""
//       : /[",\n]/.test(String(v))
//         ? `"${String(v).replace(/"/g, '""')}"`
//         : String(v);
//   return [
//     cols.join(","),
//     ...rows.map((r) => cols.map((c) => esc(r[c])).join(",")),
//   ].join("\n");
// }

// function buildSession(L) {
//   const distM = L.distance ?? L.workDistance;
//   const t = L.elapsedTime ?? L.workTime;
//   if (!distM || !t) return null;
//   const bike = [192, 193, 194, 207].includes(L.ergMachineType);
//   const type = bike ? "bike" : "rowing";
//   const km = +(distM / 1000).toFixed(2);
//   const time_sec = Math.round(t);
//   return {
//     type,
//     date: toKey(new Date()),
//     distance: km,
//     time_sec,
//     pace: calcPace(type, km, time_sec),
//     watts: L.averagePower ?? L.splitAveragePower ?? null,
//     note: "From PM5",
//   };
// }

// export default function ErgLive() {
//   const [status, setStatus] = useState("idle"); // idle | connecting | connected
//   const [kind, setKind] = useState(null);
//   const [info, setInfo] = useState({});
//   const [error, setError] = useState("");
//   const [, setTick] = useState(0);
//   const [saved, setSaved] = useState(false);
//   const mon = useRef(null);
//   const groups = useRef({});
//   const latest = useRef({});
//   const rec = useRef([]);
//   const dirty = useRef(false);
//   const autoSaved = useRef(false);

//   // re-render at most 4x/second, however fast the erg sends data
//   useEffect(() => {
//     const id = setInterval(() => {
//       if (dirty.current) {
//         dirty.current = false;
//         setTick((n) => n + 1);
//       }
//     }, 250);
//     return () => clearInterval(id);
//   }, []);

//   // keep the screen on while connected
//   useEffect(() => {
//     if (status !== "connected" || !navigator.wakeLock) return;
//     let lock;
//     navigator.wakeLock
//       .request("screen")
//       .then((l) => (lock = l))
//       .catch(() => {});
//     return () => {
//       lock?.release().catch(() => {});
//     };
//   }, [status]);

//   useEffect(
//     () => () => {
//       try {
//         mon.current?.connected() && mon.current.disconnect();
//       } catch {}
//     },
//     [],
//   );

//   function onData(e) {
//     const grp =
//       e.type === "multiplexed-information"
//         ? (BLE_GROUPS[e.raw?.getUint8(0)] ?? "Other")
//         : (HID_GROUPS[e.type] ?? e.type);
//     groups.current[grp] = { ...groups.current[grp], ...e.data };
//     Object.assign(latest.current, e.data);
//     if (rec.current.length < 100000)
//       rec.current.push({
//         time: new Date().toISOString(),
//         group: grp,
//         ...e.data,
//       });
//     dirty.current = true;
//     const ws = e.data.workoutState;
//     if ((ws === 10 || ws === 11 || ws === 12) && !autoSaved.current) {
//       const s = buildSession(latest.current);
//       if (s) {
//         autoSaved.current = true;
//         measurements.add(s).then(() => setSaved(true));
//       }
//     }
//     if ((ws === 0 || ws === 1) && autoSaved.current) {
//       autoSaved.current = false; // a new workout started, allow saving again
//       setSaved(false);
//     }
//   }

//   async function connect(which) {
//     setError("");
//     setSaved(false);
//     if (which === "ble" && !navigator.bluetooth)
//       return setError(
//         "Web Bluetooth isn't available in this browser. Use Chrome or Edge on Android, Windows, macOS or Linux. (iPhone Safari doesn't support it. Try the Bluefy app.)",
//       );
//     if (which === "hid" && !navigator.hid)
//       return setError(
//         "Web HID (USB) isn't available here. Use Chrome or Edge on a desktop computer.",
//       );
//     try {
//       mon.current?.connected() && mon.current.disconnect();
//     } catch {}
//     groups.current = {};
//     latest.current = {};
//     rec.current = [];
//     const Klass = which === "ble" ? PM5 : PM5HID;
//     const m = new Klass();
//     mon.current = m;
//     setKind(which);
//     m.addEventListener("connecting", () => setStatus("connecting"));
//     m.addEventListener("connected", (e) => {
//       setInfo(e.data || {});
//       setStatus("connected");
//       for (const t of Klass.MESSAGE_EVENTS)
//         Promise.resolve(m.addEventListener(t, onData)).catch((err) =>
//           setError("Could not subscribe to data: " + err.message),
//         );
//     });
//     m.addEventListener("disconnected", () => setStatus("idle"));
//     try {
//       await m.connect();
//       if (!m.connected()) setStatus("idle");
//     } catch (err) {
//       setStatus("idle");
//       if (err.name !== "NotFoundError") setError(err.message || String(err));
//     }
//   }

//   function disconnect() {
//     try {
//       mon.current?.disconnect();
//     } catch {}
//   }

//   const L = latest.current;
//   const erg = L.ergMachineType;
//   console.log(L)
//   const t = L.elapsedTime ?? L.workTime;
//   const tiles = [
//     { label: "Time", v: t != null ? fmtTime(Math.floor(t)) : null, big: true },
//     {
//       label: "Distance",
//       v:
//         (L.distance ?? L.workDistance) != null
//           ? Math.round(L.distance ?? L.workDistance) + " m"
//           : null,
//       big: true,
//     },
//     {
//       label: "Pace",
//       v:
//         (L.currentPace ?? L.pace) != null
//           ? pm5printables.pace(L.currentPace ?? L.pace, erg)
//           : null,
//       big: true,
//     },
//     {
//       label: "Power",
//       v:
//         (L.strokePower ?? L.power) != null
//           ? Math.round(L.strokePower ?? L.power) + " W"
//           : null,
//       big: true,
//     },
//     {
//       label: "Stroke rate",
//       v:
//         (L.strokeRate ?? L.cadence) != null
//           ? (L.strokeRate ?? L.cadence) + " spm"
//           : null,
//     },
//     {
//       label: "Heart rate",
//       v: L.heartRate != null ? pm5printables.heartRate(L.heartRate) : null,
//     },
//     {
//       label: "Avg pace",
//       v: L.averagePace != null ? pm5printables.pace(L.averagePace, erg) : null,
//     },
//     {
//       label: "Avg power",
//       v: L.averagePower != null ? L.averagePower + " W" : null,
//     },
//     {
//       label: "Calories",
//       v:
//         (L.totalCalories ?? L.calories) != null
//           ? (L.totalCalories ?? L.calories) + " cal"
//           : null,
//     },
//     { label: "Drag factor", v: L.dragFactor ?? null },
//     { label: "Stroke count", v: L.strokeCount ?? null },
//     {
//       label: "Stroke state",
//       v:
//         L.strokeState != null ? pm5printables.strokeState(L.strokeState) : null,
//     },
//     {
//       label: "Workout state",
//       v:
//         L.workoutState != null
//           ? pm5printables.workoutState(L.workoutState)
//           : null,
//     },
//   ];
//   const session = buildSession(L);

//   async function saveSession() {
//     await measurements.add(session);
//     setSaved(true);
//   }

//   return (
//     <div className="narrow">
//       <header className="pagehead">
//         <h1>PM5 Live</h1>
//         <p>Connect your Concept2 monitor and see every number it sends.</p>
//       </header>

//       <section className="panel">
//         <div className="erg-status">
//           <span
//             className={
//               "pill " +
//               (status === "connected"
//                 ? "on"
//                 : status === "connecting"
//                   ? "busy"
//                   : "")
//             }
//           >
//             {status === "connected"
//               ? `Connected · ${kind === "ble" ? "Bluetooth" : "USB"}`
//               : status === "connecting"
//                 ? "Connecting…"
//                 : "Not connected"}
//           </span>
//           {status === "idle" && (
//             <>
//               <button className="btn" onClick={() => connect("ble")}>
//                 📡 Connect Bluetooth
//               </button>
//               <button className="ghost" onClick={() => connect("hid")}>
//                 🔌 Connect USB
//               </button>
//             </>
//           )}
//           {status === "connected" && (
//             <button className="ghost" onClick={disconnect}>
//               Disconnect
//             </button>
//           )}
//         </div>
//         {error && <p className="err">{error}</p>}
//         {status === "connected" && Object.keys(info).length > 0 && (
//           <p className="erg-info">
//             {Object.entries(info)
//               .map(([k, v]) => `${k}: ${v}`)
//               .join("  ·  ")}
//           </p>
//         )}
//         {status === "idle" && (
//           <p className="erg-help">
//             On the PM5 go to <b>More Options → Turn Wireless ON</b>, then tap
//             Connect Bluetooth and pick your PM5 (named “PM5 …”). Only one device
//             can be connected to the PM5 at a time, so close other apps that use
//             it. USB works on desktop Chrome/Edge only.
//           </p>
//         )}
//       </section>

//       {status === "connected" && (
//         <>
//           <div className="erg-tiles">
//             {tiles.map((x) => (
//               <div key={x.label} className={"tile" + (x.big ? " big" : "")}>
//                 <small>{x.label}</small>
//                 <b>{x.v ?? "—"}</b>
//               </div>
//             ))}
//           </div>

//           <div className="erg-actions">
//             <button
//               className="btn"
//               disabled={!session || saved}
//               onClick={saveSession}
//             >
//               {saved ? "Saved ✓" : "Save to Sessions"}
//             </button>
//             <button
//               className="ghost"
//               onClick={() =>
//                 download("pm5-data.csv", toCsv(rec.current), "text/csv")
//               }
//             >
//               ⬇ CSV
//             </button>
//             <button
//               className="ghost"
//               onClick={() =>
//                 download(
//                   "pm5-data.json",
//                   JSON.stringify(rec.current),
//                   "application/json",
//                 )
//               }
//             >
//               ⬇ JSON
//             </button>
//             <button
//               className="ghost"
//               onClick={() => {
//                 rec.current = [];
//               }}
//             >
//               Clear recording
//             </button>
//           </div>
//           {session && (
//             <p className="erg-help">
//               Will save: {session.distance} km · {fmtTime(session.time_sec)} ·{" "}
//               {fmtPace(session.type, session.pace)}
//               {session.watts != null ? ` · ${session.watts} W` : ""}
//             </p>
//           )}
//         </>
//       )}

//       {Object.keys(groups.current).length > 0 && (
//         <>
//           <h2 className="erg-h">All data</h2>
//           {Object.entries(groups.current).map(([name, data]) => (
//             <section key={name} className="group">
//               <h3>{name}</h3>
//               <table>
//                 <tbody>
//                   {Object.entries(data).map(([k, v]) => (
//                     <tr key={k}>
//                       <td>{pm5fields[k]?.label ?? k}</td>
//                       <td>{show(k, v, erg)}</td>
//                       <td>{rawText(v)}</td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             </section>
//           ))}
//         </>
//       )}
//     </div>
//   );
// }


// =================================================================

// "use client";
// import { useEffect, useMemo, useRef, useState } from "react";
// import { PM5 } from "@/lib/pm5/ble";
// import { PM5HID } from "@/lib/pm5/hid";
// import { pm5fields, pm5printables } from "@/lib/pm5/fields";
// import { hrZones, mmss, NEWTON_PER_LBF, splits as calcSplits, summaryRows } from "@/lib/pm5/analysis";
// import { BarBox, COLORS, LineBox, ScatterBox, mmssAxis } from "@/components/ErgCharts";
// import { measurements } from "@/lib/store";
// import { calcPace, fmtPace, fmtTime, toKey } from "@/lib/utils";

// const BLE_GROUPS = {
//   0x31: "General status", 0x32: "Additional status", 0x33: "Additional status 2",
//   0x35: "Stroke data", 0x36: "Additional stroke data", 0x37: "Split / interval",
//   0x38: "Additional split / interval", 0x39: "End of workout", 0x3a: "End of workout (additional)",
//   0x3b: "Heart-rate belt", 0x3c: "End of workout (additional 2)",
// };
// const HID_GROUPS = { workout: "Workout (USB)", stroke: "Stroke (USB)" };
// const TABS = ["Live", "Charts", "Analysis", "All data"];

// function show(key, v, erg) {
//   const f = pm5fields[key];
//   if (!f) return String(v);
//   try { return f.printable(v, erg); } catch { return String(v); }
// }
// const rawText = (v) => (typeof v === "number" && !Number.isInteger(v) ? v.toFixed(3) : String(v));

// function download(name, text, type) {
//   const a = document.createElement("a");
//   a.href = URL.createObjectURL(new Blob([text], { type }));
//   a.download = name;
//   a.click();
//   setTimeout(() => URL.revokeObjectURL(a.href), 1000);
// }
// function toCsv(rows) {
//   const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
//   const esc = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
//   return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
// }

// function buildSession(L) {
//   const distM = L.distance ?? L.workDistance;
//   const t = L.elapsedTime ?? L.workTime;
//   if (!distM || !t) return null;
//   const type = [192, 193, 194, 207].includes(L.ergMachineType) ? "bike" : "rowing";
//   const km = +(distM / 1000).toFixed(2);
//   const time_sec = Math.round(t);
//   return {
//     type, date: toKey(new Date()), distance: km, time_sec,
//     pace: calcPace(type, km, time_sec),
//     watts: L.averagePower ?? L.splitAveragePower ?? null,
//     note: "From PM5",
//   };
// }

// export default function ErgLive() {
//   const [status, setStatus] = useState("idle"); // idle | connecting | connected
//   const [kind, setKind] = useState(null);
//   const [info, setInfo] = useState({});
//   const [error, setError] = useState("");
//   const [tick, setTick] = useState(0);
//   const [saved, setSaved] = useState(false);
//   const [tab, setTab] = useState("Live");
//   const [splitLen, setSplitLen] = useState(500);
//   const [maxHr, setMaxHr] = useState(190);

//   const mon = useRef(null);
//   const groups = useRef({});
//   const latest = useRef({});
//   const rec = useRef([]);        // every raw event
//   const samples = useRef([]);    // 1 Hz time series
//   const strokes = useRef({});    // per stroke, keyed by stroke number
//   const dirty = useRef(false);
//   const autoSaved = useRef(false);

//   useEffect(() => { try { const v = +localStorage.getItem("sl_maxhr"); if (v > 100) setMaxHr(v); } catch {} }, []);
//   useEffect(() => { try { localStorage.setItem("sl_maxhr", String(maxHr)); } catch {} }, [maxHr]);

//   // re-render at most 4x/second, however fast the erg sends data
//   useEffect(() => {
//     const id = setInterval(() => { if (dirty.current) { dirty.current = false; setTick((n) => n + 1); } }, 250);
//     return () => clearInterval(id);
//   }, []);

//   // 1 Hz sampler for the charts
//   useEffect(() => {
//     if (status !== "connected") return;
//     const id = setInterval(() => {
//       const L = latest.current;
//       const t = L.elapsedTime ?? L.workTime;
//       if (t == null) return;
//       const last = samples.current.at(-1);
//       if (last && t < last.t - 1) { samples.current = []; strokes.current = {}; } // a new workout started
//       else if (last && t <= last.t) return;
//       const pace = L.currentPace ?? L.pace;
//       samples.current.push({
//         t,
//         dist: L.distance ?? L.workDistance ?? null,
//         pace: pace > 0 && pace < 600 ? pace : null,
//         power: L.strokePower ?? L.power ?? null,
//         spm: L.strokeRate ?? L.cadence ?? null,
//         hr: L.heartRate > 0 && L.heartRate < 255 ? L.heartRate : null,
//         cal: L.totalCalories ?? L.calories ?? null,
//         calHr: L.strokeCaloricBurnRate ?? null,
//         drag: L.dragFactor || null,
//         avgPace: L.averagePace > 0 && L.averagePace < 600 ? L.averagePace : null,
//         avgPower: L.averagePower ?? null,
//         speedKmh: L.speed != null ? L.speed * 3.6 : pace > 0 ? (500 / pace) * 3.6 : null,
//       });
//       dirty.current = true;
//     }, 1000);
//     return () => clearInterval(id);
//   }, [status]);

//   // keep the screen on while connected
//   useEffect(() => {
//     if (status !== "connected" || !navigator.wakeLock) return;
//     let lock;
//     navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
//     return () => { lock?.release().catch(() => {}); };
//   }, [status]);

//   useEffect(() => () => { try { mon.current?.connected() && mon.current.disconnect(); } catch {} }, []);

//   function onData(e) {
//     const grp = e.type === "multiplexed-information"
//       ? BLE_GROUPS[e.raw?.getUint8(0)] ?? "Other"
//       : HID_GROUPS[e.type] ?? e.type;
//     groups.current[grp] = { ...groups.current[grp], ...e.data };
//     Object.assign(latest.current, e.data);
//     if (rec.current.length < 100000) rec.current.push({ time: new Date().toISOString(), group: grp, ...e.data });
//     if ((grp === "Stroke data" || grp === "Additional stroke data") && e.data.strokeCount != null) {
//       const n = e.data.strokeCount;
//       strokes.current[n] = { ...strokes.current[n], ...e.data, n };
//     }
//     dirty.current = true;

//     // auto-save once when the PM5 says the workout has ended
//     const ws = e.data.workoutState;
//     if ((ws === 10 || ws === 11 || ws === 12) && !autoSaved.current) {
//       const s = buildSession(latest.current);
//       if (s) { autoSaved.current = true; measurements.add(s).then(() => setSaved(true)); }
//     }
//     if ((ws === 0 || ws === 1) && autoSaved.current) { autoSaved.current = false; setSaved(false); }
//   }

//   async function connect(which) {
//     setError(""); setSaved(false);
//     if (which === "ble" && !navigator.bluetooth)
//       return setError("Web Bluetooth isn't available in this browser. Use Chrome or Edge on Android, Windows, macOS or Linux. (iPhone Safari doesn't support it. Try the Bluefy app.)");
//     if (which === "hid" && !navigator.hid)
//       return setError("Web HID (USB) isn't available here. Use Chrome or Edge on a desktop computer.");
//     try { mon.current?.connected() && mon.current.disconnect(); } catch {}
//     groups.current = {}; latest.current = {}; rec.current = []; samples.current = []; strokes.current = {};
//     autoSaved.current = false;
//     const Klass = which === "ble" ? PM5 : PM5HID;
//     const m = new Klass();
//     mon.current = m;
//     setKind(which);
//     m.addEventListener("connecting", () => setStatus("connecting"));
//     m.addEventListener("connected", (e) => {
//       setInfo(e.data || {});
//       setStatus("connected");
//       for (const t of Klass.MESSAGE_EVENTS)
//         Promise.resolve(m.addEventListener(t, onData)).catch((err) => setError("Could not subscribe to data: " + err.message));
//     });
//     m.addEventListener("disconnected", () => setStatus("idle"));
//     try {
//       await m.connect();
//       if (!m.connected()) setStatus("idle");
//     } catch (err) {
//       setStatus("idle");
//       if (err.name !== "NotFoundError") setError(err.message || String(err));
//     }
//   }
//   function disconnect() { try { mon.current?.disconnect(); } catch {} }

//   const L = latest.current;
//   const erg = L.ergMachineType;
//   const t = L.elapsedTime ?? L.workTime;

//   // per-stroke metrics (recomputed about once a second)
//   const slow = Math.floor(tick / 4);
//   const strokeList = useMemo(
//     () => Object.values(strokes.current).sort((a, b) => a.n - b.n).map((s) => {
//       const cyc = s.driveTime + s.strokeRecoveryTime;
//       return {
//         n: s.n,
//         driveLength: s.driveLength,
//         driveTime: s.driveTime,
//         recovery: s.strokeRecoveryTime,
//         ratio: s.driveTime > 0 ? s.strokeRecoveryTime / s.driveTime : null,
//         spm: cyc > 0 ? 60 / cyc : null,
//         strokeDist: s.strokeDistance,
//         peakN: s.peakDriveForce != null ? s.peakDriveForce * NEWTON_PER_LBF : null,
//         avgN: s.averageDriveForce != null ? s.averageDriveForce * NEWTON_PER_LBF : null,
//         forceRatio: s.peakDriveForce > 0 ? s.averageDriveForce / s.peakDriveForce : null,
//         workJ: s.workPerStroke != null ? s.workPerStroke / 10 : null, // 0.1 J per count
//         power: s.strokePower ?? null,
//         calHr: s.strokeCaloricBurnRate ?? null,
//         driveSpeed: s.driveTime > 0 ? s.driveLength / s.driveTime : null,
//       };
//     }),
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//     [slow]
//   );
//   const S = useMemo(() => [...samples.current], [slow]); // eslint-disable-line react-hooks/exhaustive-deps
//   const A = useMemo(() => ({
//     rows: summaryRows(S, strokeList, latest.current),
//     splits: calcSplits(S, splitLen),
//     zones: hrZones(S, maxHr),
//   }), [S, strokeList, splitLen, maxHr]);

//   const tiles = [
//     { label: "Time", v: t != null ? fmtTime(Math.floor(t)) : null, big: true },
//     { label: "Distance", v: (L.distance ?? L.workDistance) != null ? Math.round(L.distance ?? L.workDistance) + " m" : null, big: true },
//     { label: "Pace", v: (L.currentPace ?? L.pace) != null ? pm5printables.pace(L.currentPace ?? L.pace, erg) : null, big: true },
//     { label: "Power", v: (L.strokePower ?? L.power) != null ? Math.round(L.strokePower ?? L.power) + " W" : null, big: true },
//     { label: "Stroke rate", v: (L.strokeRate ?? L.cadence) != null ? (L.strokeRate ?? L.cadence) + " spm" : null },
//     { label: "Heart rate", v: L.heartRate != null ? pm5printables.heartRate(L.heartRate) : null },
//     { label: "Avg pace", v: L.averagePace != null ? pm5printables.pace(L.averagePace, erg) : null },
//     { label: "Avg power", v: L.averagePower != null ? L.averagePower + " W" : null },
//     { label: "Calories", v: (L.totalCalories ?? L.calories) != null ? (L.totalCalories ?? L.calories) + " cal" : null },
//     { label: "Drag factor", v: L.dragFactor ?? null },
//     { label: "Stroke count", v: L.strokeCount ?? null },
//     { label: "Stroke state", v: L.strokeState != null ? pm5printables.strokeState(L.strokeState) : null },
//     { label: "Workout state", v: L.workoutState != null ? pm5printables.workoutState(L.workoutState) : null },
//   ];
//   const session = buildSession(L);
//   async function saveSession() { await measurements.add(session); setSaved(true); }

//   const stroke = (title, series, extra = {}) => (
//     <LineBox title={title} data={strokeList} xKey="n" xFmt={(v) => `#${v}`} series={series} {...extra} />
//   );
//   const time = (title, series, extra = {}) => <LineBox title={title} data={S} series={series} {...extra} />;
//   const ser = (key, name, color = COLORS.aqua) => ({ key, name, color });

//   return (
//     <div className="narrow">
//       <header className="pagehead">
//         <h1>PM5 Live</h1>
//         <p>Connect your Concept2 monitor and see every number it sends.</p>
//       </header>

//       <section className="panel">
//         <div className="erg-status">
//           <span className={"pill " + (status === "connected" ? "on" : status === "connecting" ? "busy" : "")}>
//             {status === "connected" ? `Connected · ${kind === "ble" ? "Bluetooth" : "USB"}` : status === "connecting" ? "Connecting…" : "Not connected"}
//           </span>
//           {status === "idle" && (
//             <>
//               <button className="btn" onClick={() => connect("ble")}>📡 Connect Bluetooth</button>
//               <button className="ghost" onClick={() => connect("hid")}>🔌 Connect USB</button>
//             </>
//           )}
//           {status === "connected" && <button className="ghost" onClick={disconnect}>Disconnect</button>}
//         </div>
//         {error && <p className="err">{error}</p>}
//         {status === "connected" && Object.keys(info).length > 0 && (
//           <p className="erg-info">{Object.entries(info).map(([k, v]) => `${k}: ${v}`).join("  ·  ")}</p>
//         )}
//         {status === "idle" && (
//           <p className="erg-help">
//             On the PM5 go to <b>More Options → Turn Wireless ON</b>, then tap Connect Bluetooth and pick your PM5 (named “PM5 …”). Only one device can be connected to the PM5 at a time, so close other apps that use it. USB works on desktop Chrome/Edge only.
//           </p>
//         )}
//       </section>

//       {(status === "connected" || S.length > 0) && (
//         <>
//           <div className="tabs">
//             {TABS.map((x) => <button key={x} className={tab === x ? "on" : ""} onClick={() => setTab(x)}>{x}</button>)}
//           </div>

//           {tab === "Live" && (
//             <>
//               <div className="erg-tiles">
//                 {tiles.map((x) => (
//                   <div key={x.label} className={"tile" + (x.big ? " big" : "")}>
//                     <small>{x.label}</small>
//                     <b>{x.v ?? "—"}</b>
//                   </div>
//                 ))}
//               </div>
//               <div className="erg-actions">
//                 <button className="btn" disabled={!session || saved} onClick={saveSession}>{saved ? "Saved ✓" : "Save to Sessions"}</button>
//               </div>
//               {session && (
//                 <p className="erg-help">
//                   Will save: {session.distance} km · {fmtTime(session.time_sec)} · {fmtPace(session.type, session.pace)}
//                   {session.watts != null ? ` · ${session.watts} W` : ""}. It also saves by itself when the PM5 ends the workout.
//                 </p>
//               )}
//               <h2 className="erg-h">Export</h2>
//               <div className="erg-actions">
//                 <button className="ghost" onClick={() => download("pm5-raw.csv", toCsv(rec.current), "text/csv")}>Raw CSV</button>
//                 <button className="ghost" onClick={() => download("pm5-raw.json", JSON.stringify(rec.current), "application/json")}>Raw JSON</button>
//                 <button className="ghost" onClick={() => download("pm5-1hz.csv", toCsv(samples.current), "text/csv")}>1 Hz CSV</button>
//                 <button className="ghost" onClick={() => download("pm5-strokes.csv", toCsv(strokeList), "text/csv")}>Strokes CSV</button>
//                 <button className="ghost" onClick={() => { rec.current = []; samples.current = []; strokes.current = {}; dirty.current = true; }}>Clear</button>
//               </div>
//             {/* </>
//           )}

//           {tab === "Charts" && (
//             <> */}
//               {S.length < 2 && <p className="erg-help">Start rowing. Charts fill in once the PM5 reports time.</p>}
//               <h2 className="erg-h">Over time</h2>
//               <div className="charts-grid">
//                 {time("Pace /500m (faster is up)", [ser("pace", "Pace", COLORS.sun), ser("avgPace", "Avg pace", COLORS.aqua)], { yFmt: mmssAxis, reversed: true })}
//                 {time("Power (W)", [ser("power", "Power", COLORS.flame), ser("avgPower", "Avg power", COLORS.aqua)])}
//                 {time("Stroke rate (spm)", [ser("spm", "spm", COLORS.sun)])}
//                 {time("Heart rate (bpm)", [ser("hr", "bpm", COLORS.flame)])}
//                 {time("Distance (m)", [ser("dist", "Distance")])}
//                 {time("Speed (km/h)", [ser("speedKmh", "km/h", COLORS.sun)])}
//                 {time("Calories", [ser("cal", "Calories", COLORS.flame)])}
//                 {time("Calorie burn rate (cal/hr)", [ser("calHr", "cal/hr", COLORS.sun)])}
//                 {time("Drag factor", [ser("drag", "Drag")])}
//               </div>
//               <h2 className="erg-h">Per stroke</h2>
//               <div className="charts-grid">
//                 {stroke("Drive length (m)", [ser("driveLength", "Drive length")])}
//                 {stroke("Drive vs recovery time (s)", [ser("driveTime", "Drive", COLORS.flame), ser("recovery", "Recovery", COLORS.aqua)])}
//                 {stroke("Recovery : drive ratio", [ser("ratio", "Ratio", COLORS.sun)])}
//                 {stroke("Peak & average force (N)", [ser("peakN", "Peak", COLORS.flame), ser("avgN", "Average", COLORS.aqua)])}
//                 {stroke("Force ratio (avg / peak)", [ser("forceRatio", "Ratio", COLORS.sun)])}
//                 {stroke("Work per stroke (J)", [ser("workJ", "Joules", COLORS.flame)])}
//                 {stroke("Stroke power (W)", [ser("power", "Watts", COLORS.flame)])}
//                 {stroke("Distance per stroke (m)", [ser("strokeDist", "m/stroke")])}
//                 {stroke("Drive speed (m/s)", [ser("driveSpeed", "m/s", COLORS.sun)])}
//                 {stroke("Stroke rate from timing (spm)", [ser("spm", "spm")])}
//                 {stroke("Stroke calorie burn (cal/hr)", [ser("calHr", "cal/hr", COLORS.sun)])}
//               </div>
//             {/* </>
//           )}

//           {tab === "Analysis" && (
//             <> */}
//               <div className="field-row">
//                 <label>Split every
//                   <select value={splitLen} onChange={(e) => setSplitLen(+e.target.value)}>
//                     {[100, 250, 500, 1000, 2000].map((n) => <option key={n} value={n}>{n} m</option>)}
//                   </select>
//                 </label>
//                 <label>Max heart rate
//                   <input type="number" min="100" max="230" value={maxHr} onChange={(e) => setMaxHr(+e.target.value || 190)} />
//                 </label>
//               </div>

//               <section className="panel">
//                 <h3 className="erg-h3">Calculated values</h3>
//                 {A.rows.length === 0 && <p className="erg-help">Waiting for data…</p>}
//                 <div className="kv">
//                   {A.rows.map((r) => <div key={r.label}><span>{r.label}</span><b>{r.value}</b></div>)}
//                 </div>
//               </section>

//               {A.splits.length > 0 && (
//                 <section className="panel">
//                   <h3 className="erg-h3">Splits ({splitLen} m)</h3>
//                   <div className="split-wrap">
//                     <table className="split">
//                       <thead><tr><th>#</th><th>At</th><th>Time</th><th>Pace /500m</th><th>Power</th><th>SPM</th><th>HR</th></tr></thead>
//                       <tbody>
//                         {A.splits.map((s) => (
//                           <tr key={s.n}>
//                             <td>{s.n}</td><td>{s.label}</td><td>{mmss(s.time)}</td><td><b>{mmss(s.pace)}</b></td>
//                             <td>{s.power ? Math.round(s.power) + " W" : "—"}</td>
//                             <td>{s.spm ? s.spm.toFixed(1) : "—"}</td>
//                             <td>{s.hr ? Math.round(s.hr) : "—"}</td>
//                           </tr>
//                         ))}
//                       </tbody>
//                     </table>
//                   </div>
//                 </section>
//               )}

//               <div className="charts-grid">
//                 <BarBox title="Split pace /500m" data={A.splits.map((s) => ({ ...s, pace: +s.pace.toFixed(1) }))} xKey="label" yKey="pace" yFmt={mmssAxis} color={COLORS.sun}
//                   domain={A.splits.length ? [Math.max(0, Math.floor(Math.min(...A.splits.map((s) => s.pace)) - 10)), "auto"] : undefined} />
//                 <BarBox title="Split power (W)" data={A.splits.filter((s) => s.power).map((s) => ({ ...s, power: Math.round(s.power) }))} xKey="label" yKey="power" color={COLORS.flame} />
//                 <BarBox title={`Time in heart-rate zones (min, max HR ${maxHr})`} data={A.zones} xKey="zone" yKey="minutes" color={COLORS.aqua} />
//                 <ScatterBox title="Power vs stroke rate" data={S} xKey="spm" yKey="power" xName="spm" yName="W" />
//                 <ScatterBox title="Peak force (N) vs drive length (m)" data={strokeList} xKey="driveLength" yKey="peakN" xName="m" yName="N" />
//                 <ScatterBox title="Pace vs heart rate" data={S} xKey="hr" yKey="pace" xName="bpm" yName="s/500m" />
//               </div>
//             </>
//           )}

//           {tab === "All data" && (
//             <>
//               {Object.entries(groups.current).map(([name, data]) => (
//                 <section key={name} className="group">
//                   <h3>{name}</h3>
//                   <table>
//                     <tbody>
//                       {Object.entries(data).map(([k, v]) => (
//                         <tr key={k}>
//                           <td>{pm5fields[k]?.label ?? k}</td>
//                           <td>{show(k, v, erg)}</td>
//                           <td>{rawText(v)}</td>
//                         </tr>
//                       ))}
//                     </tbody>
//                   </table>
//                 </section>
//               ))}
//             </>
//           )}
//         </>
//       )}
//     </div>
//   );
// }


// ========================================================================

// "use client";
// import { useEffect, useMemo, useRef, useState } from "react";
// import { PM5 } from "@/lib/pm5/ble";
// import { PM5HID } from "@/lib/pm5/hid";
// import { pm5fields, pm5printables } from "@/lib/pm5/fields";
// import { hrZones, mmss, NEWTON_PER_LBF, splits as calcSplits, summaryRows } from "@/lib/pm5/analysis";
// import { BarBox, COLORS, LineBox, ScatterBox, mmssAxis } from "@/components/ErgCharts";
// import WorkoutPlanner from "@/components/WorkoutPlanner";
// import WorkoutMonitor from "@/components/WorkoutMonitor";
// import { buildWorkoutFrames, endWorkoutFrames, sendFrames } from "@/lib/pm5/csafe";
// import { measurements } from "@/lib/store";
// import { calcPace, fmtPace, fmtTime, toKey } from "@/lib/utils";

// const BLE_GROUPS = {
//   0x31: "General status", 0x32: "Additional status", 0x33: "Additional status 2",
//   0x35: "Stroke data", 0x36: "Additional stroke data", 0x37: "Split / interval",
//   0x38: "Additional split / interval", 0x39: "End of workout", 0x3a: "End of workout (additional)",
//   0x3b: "Heart-rate belt", 0x3c: "End of workout (additional 2)",
// };
// const HID_GROUPS = { workout: "Workout (USB)", stroke: "Stroke (USB)" };
// const TABS = ["Workout", "Live", "Charts", "Analysis", "All data"];

// function show(key, v, erg) {
//   const f = pm5fields[key];
//   if (!f) return String(v);
//   try { return f.printable(v, erg); } catch { return String(v); }
// }
// const rawText = (v) => (typeof v === "number" && !Number.isInteger(v) ? v.toFixed(3) : String(v));

// function download(name, text, type) {
//   const a = document.createElement("a");
//   a.href = URL.createObjectURL(new Blob([text], { type }));
//   a.download = name;
//   a.click();
//   setTimeout(() => URL.revokeObjectURL(a.href), 1000);
// }
// function toCsv(rows) {
//   const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
//   const esc = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
//   return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
// }

// function buildSession(L, plan) {
//   const distM = L.distance ?? L.workDistance;
//   const t = L.elapsedTime ?? L.workTime;
//   if (!distM || !t) return null;
//   const type = [192, 193, 194, 207].includes(L.ergMachineType) ? "bike" : "rowing";
//   const km = +(distM / 1000).toFixed(2);
//   const time_sec = Math.round(t);
//   return {
//     type, date: toKey(new Date()), distance: km, time_sec,
//     pace: calcPace(type, km, time_sec),
//     watts: L.averagePower ?? L.splitAveragePower ?? null,
//     note: plan ? `From PM5 · plan ${plan.mode === "distance" ? plan.total + " m" : fmtTime(plan.total)}${plan.targetPace ? ` @ ${fmtTime(plan.targetPace)}/500m` : ""}${plan.targetSpm ? ` · ${plan.targetSpm} spm` : ""}` : "From PM5",
//   };
// }

// export default function ErgLive() {
//   const [status, setStatus] = useState("idle"); // idle | connecting | connected
//   const [kind, setKind] = useState(null);
//   const [info, setInfo] = useState({});
//   const [error, setError] = useState("");
//   const [tick, setTick] = useState(0);
//   const [saved, setSaved] = useState(false);
//   const [tab, setTab] = useState("Workout");
//   const [plan, setPlan] = useState(null);
//   const [planBusy, setPlanBusy] = useState(false);
//   const [planResult, setPlanResult] = useState(null);
//   const [splitLen, setSplitLen] = useState(500);
//   const [maxHr, setMaxHr] = useState(190);

//   const mon = useRef(null);
//   const groups = useRef({});
//   const latest = useRef({});
//   const rec = useRef([]);        // every raw event
//   const samples = useRef([]);    // 1 Hz time series
//   const strokes = useRef({});    // per stroke, keyed by stroke number
//   const dirty = useRef(false);
//   const autoSaved = useRef(false);
//   const planRef = useRef(null);

//   useEffect(() => { planRef.current = plan; }, [plan]);
//   useEffect(() => { try { const v = +localStorage.getItem("sl_maxhr"); if (v > 100) setMaxHr(v); } catch {} }, []);
//   useEffect(() => { try { localStorage.setItem("sl_maxhr", String(maxHr)); } catch {} }, [maxHr]);

//   // re-render at most 4x/second, however fast the erg sends data
//   useEffect(() => {
//     const id = setInterval(() => { if (dirty.current) { dirty.current = false; setTick((n) => n + 1); } }, 250);
//     return () => clearInterval(id);
//   }, []);

//   // 1 Hz sampler for the charts
//   useEffect(() => {
//     if (status !== "connected") return;
//     const id = setInterval(() => {
//       const L = latest.current;
//       const t = L.elapsedTime ?? L.workTime;
//       if (t == null) return;
//       const last = samples.current.at(-1);
//       if (last && t < last.t - 1) { samples.current = []; strokes.current = {}; } // a new workout started
//       else if (last && t <= last.t) return;
//       const pace = L.currentPace ?? L.pace;
//       samples.current.push({
//         t,
//         dist: L.distance ?? L.workDistance ?? null,
//         pace: pace > 0 && pace < 600 ? pace : null,
//         power: L.strokePower ?? L.power ?? null,
//         spm: L.strokeRate ?? L.cadence ?? null,
//         hr: L.heartRate > 0 && L.heartRate < 255 ? L.heartRate : null,
//         cal: L.totalCalories ?? L.calories ?? null,
//         calHr: L.strokeCaloricBurnRate ?? null,
//         drag: L.dragFactor || null,
//         avgPace: L.averagePace > 0 && L.averagePace < 600 ? L.averagePace : null,
//         avgPower: L.averagePower ?? null,
//         speedKmh: L.speed != null ? L.speed * 3.6 : pace > 0 ? (500 / pace) * 3.6 : null,
//       });
//       dirty.current = true;
//     }, 1000);
//     return () => clearInterval(id);
//   }, [status]);

//   // keep the screen on while connected
//   useEffect(() => {
//     if (status !== "connected" || !navigator.wakeLock) return;
//     let lock;
//     navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
//     return () => { lock?.release().catch(() => {}); };
//   }, [status]);

//   useEffect(() => () => { try { mon.current?.connected() && mon.current.disconnect(); } catch {} }, []);

//   function onData(e) {
//     const grp = e.type === "multiplexed-information"
//       ? BLE_GROUPS[e.raw?.getUint8(0)] ?? "Other"
//       : HID_GROUPS[e.type] ?? e.type;
//     groups.current[grp] = { ...groups.current[grp], ...e.data };
//     Object.assign(latest.current, e.data);
//     if (rec.current.length < 100000) rec.current.push({ time: new Date().toISOString(), group: grp, ...e.data });
//     if ((grp === "Stroke data" || grp === "Additional stroke data") && e.data.strokeCount != null) {
//       const n = e.data.strokeCount;
//       strokes.current[n] = { ...strokes.current[n], ...e.data, n };
//     }
//     dirty.current = true;

//     // auto-save once when the PM5 says the workout has ended
//     const ws = e.data.workoutState;
//     if ((ws === 10 || ws === 11 || ws === 12) && !autoSaved.current) {
//       const s = buildSession(latest.current, planRef.current);
//       if (s) { autoSaved.current = true; measurements.add(s).then(() => setSaved(true)); }
//     }
//     if ((ws === 0 || ws === 1) && autoSaved.current) { autoSaved.current = false; setSaved(false); }
//   }

//   async function connect(which) {
//     setError(""); setSaved(false);
//     if (which === "ble" && !navigator.bluetooth)
//       return setError("Web Bluetooth isn't available in this browser. Use Chrome or Edge on Android, Windows, macOS or Linux. (iPhone Safari doesn't support it. Try the Bluefy app.)");
//     if (which === "hid" && !navigator.hid)
//       return setError("Web HID (USB) isn't available here. Use Chrome or Edge on a desktop computer.");
//     try { mon.current?.connected() && mon.current.disconnect(); } catch {}
//     groups.current = {}; latest.current = {}; rec.current = []; samples.current = []; strokes.current = {};
//     autoSaved.current = false;
//     const Klass = which === "ble" ? PM5 : PM5HID;
//     const m = new Klass();
//     mon.current = m;
//     setKind(which);
//     m.addEventListener("connecting", () => setStatus("connecting"));
//     m.addEventListener("connected", (e) => {
//       setInfo(e.data || {});
//       setStatus("connected");
//       for (const t of Klass.MESSAGE_EVENTS)
//         Promise.resolve(m.addEventListener(t, onData)).catch((err) => setError("Could not subscribe to data: " + err.message));
//     });
//     m.addEventListener("disconnected", () => setStatus("idle"));
//     try {
//       await m.connect();
//       if (!m.connected()) setStatus("idle");
//     } catch (err) {
//       setStatus("idle");
//       if (err.name !== "NotFoundError") setError(err.message || String(err));
//     }
//   }
//   function disconnect() { try { mon.current?.disconnect(); } catch {} }

//   async function armWorkout(p) {
//     setPlanBusy(true); setPlanResult(null);
//     const log = [];
//     try {
//       const results = await sendFrames(mon.current, buildWorkoutFrames(p), (l) => log.push(l));
//       const ok = results.every((r) => r && r.prev === "accepted");
//       // start a clean recording for this piece
//       samples.current = []; strokes.current = {}; rec.current = [];
//       latest.current = { ergMachineType: latest.current.ergMachineType };
//       autoSaved.current = false; setSaved(false);
//       if (p.mode === "distance" && p.split) setSplitLen(p.split);
//       setPlan(p);
//       setPlanResult({ ok, log });
//       dirty.current = true;
//     } catch (err) {
//       setPlanResult({ ok: false, log: [...log, "Error: " + (err.message || err)] });
//     } finally { setPlanBusy(false); }
//   }
//   async function endWorkout() {
//     setPlanBusy(true);
//     const log = [];
//     try { await sendFrames(mon.current, endWorkoutFrames(), (l) => log.push(l)); setPlan(null); setPlanResult({ ok: true, log }); }
//     catch (err) { setPlanResult({ ok: false, log: [...log, "Error: " + (err.message || err)] }); }
//     finally { setPlanBusy(false); }
//   }

//   const L = latest.current;
//   const ws = L.workoutState;
//   const elapsedNow = L.elapsedTime ?? L.workTime ?? 0;
//   const phase = !plan ? null : ws >= 10 && ws <= 12 ? "done" : (ws >= 1 && ws <= 9) || (L.strokeCount > 0 && elapsedNow > 0) ? "active" : "armed";
//   const erg = L.ergMachineType;
//   const t = L.elapsedTime ?? L.workTime;

//   // per-stroke metrics (recomputed about once a second)
//   const slow = Math.floor(tick / 4);
//   const strokeList = useMemo(
//     () => Object.values(strokes.current).sort((a, b) => a.n - b.n).map((s) => {
//       const cyc = s.driveTime + s.strokeRecoveryTime;
//       return {
//         n: s.n,
//         driveLength: s.driveLength,
//         driveTime: s.driveTime,
//         recovery: s.strokeRecoveryTime,
//         ratio: s.driveTime > 0 ? s.strokeRecoveryTime / s.driveTime : null,
//         spm: cyc > 0 ? 60 / cyc : null,
//         strokeDist: s.strokeDistance,
//         peakN: s.peakDriveForce != null ? s.peakDriveForce * NEWTON_PER_LBF : null,
//         avgN: s.averageDriveForce != null ? s.averageDriveForce * NEWTON_PER_LBF : null,
//         forceRatio: s.peakDriveForce > 0 ? s.averageDriveForce / s.peakDriveForce : null,
//         workJ: s.workPerStroke != null ? s.workPerStroke / 10 : null, // 0.1 J per count
//         power: s.strokePower ?? null,
//         calHr: s.strokeCaloricBurnRate ?? null,
//         driveSpeed: s.driveTime > 0 ? s.driveLength / s.driveTime : null,
//       };
//     }),
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//     [slow]
//   );
//   const S = useMemo(() => [...samples.current], [slow]); // eslint-disable-line react-hooks/exhaustive-deps
//   const A = useMemo(() => ({
//     rows: summaryRows(S, strokeList, latest.current),
//     splits: calcSplits(S, splitLen),
//     zones: hrZones(S, maxHr),
//   }), [S, strokeList, splitLen, maxHr]);

//   const tiles = [
//     { label: "Time", v: t != null ? fmtTime(Math.floor(t)) : null, big: true },
//     { label: "Distance", v: (L.distance ?? L.workDistance) != null ? Math.round(L.distance ?? L.workDistance) + " m" : null, big: true },
//     { label: "Pace", v: (L.currentPace ?? L.pace) != null ? pm5printables.pace(L.currentPace ?? L.pace, erg) : null, big: true },
//     { label: "Power", v: (L.strokePower ?? L.power) != null ? Math.round(L.strokePower ?? L.power) + " W" : null, big: true },
//     { label: "Stroke rate", v: (L.strokeRate ?? L.cadence) != null ? (L.strokeRate ?? L.cadence) + " spm" : null },
//     { label: "Heart rate", v: L.heartRate != null ? pm5printables.heartRate(L.heartRate) : null },
//     { label: "Avg pace", v: L.averagePace != null ? pm5printables.pace(L.averagePace, erg) : null },
//     { label: "Avg power", v: L.averagePower != null ? L.averagePower + " W" : null },
//     { label: "Calories", v: (L.totalCalories ?? L.calories) != null ? (L.totalCalories ?? L.calories) + " cal" : null },
//     { label: "Drag factor", v: L.dragFactor ?? null },
//     { label: "Stroke count", v: L.strokeCount ?? null },
//     { label: "Stroke state", v: L.strokeState != null ? pm5printables.strokeState(L.strokeState) : null },
//     { label: "Workout state", v: L.workoutState != null ? pm5printables.workoutState(L.workoutState) : null },
//   ];
//   const session = buildSession(L, plan);
//   async function saveSession() { await measurements.add(session); setSaved(true); }

//   const stroke = (title, series, extra = {}) => (
//     <LineBox title={title} data={strokeList} xKey="n" xFmt={(v) => `#${v}`} series={series} {...extra} />
//   );
//   const time = (title, series, extra = {}) => <LineBox title={title} data={S} series={series} {...extra} />;
//   const ser = (key, name, color = COLORS.aqua) => ({ key, name, color });

//   return (
//     <div className="narrow">
//       <header className="pagehead">
//         <h1>PM5 Live</h1>
//         <p>Connect your Concept2 monitor and see every number it sends.</p>
//       </header>

//       <section className="panel">
//         <div className="erg-status">
//           <span className={"pill " + (status === "connected" ? "on" : status === "connecting" ? "busy" : "")}>
//             {status === "connected" ? `Connected · ${kind === "ble" ? "Bluetooth" : "USB"}` : status === "connecting" ? "Connecting…" : "Not connected"}
//           </span>
//           {status === "idle" && (
//             <>
//               <button className="btn" onClick={() => connect("ble")}>📡 Connect Bluetooth</button>
//               <button className="ghost" onClick={() => connect("hid")}>🔌 Connect USB</button>
//             </>
//           )}
//           {status === "connected" && <button className="ghost" onClick={disconnect}>Disconnect</button>}
//         </div>
//         {error && <p className="err">{error}</p>}
//         {status === "connected" && Object.keys(info).length > 0 && (
//           <p className="erg-info">{Object.entries(info).map(([k, v]) => `${k}: ${v}`).join("  ·  ")}</p>
//         )}
//         {status === "idle" && (
//           <p className="erg-help">
//             On the PM5 go to <b>More Options → Turn Wireless ON</b>, then tap Connect Bluetooth and pick your PM5 (named “PM5 …”). Only one device can be connected to the PM5 at a time, so close other apps that use it. USB works on desktop Chrome/Edge only.
//           </p>
//         )}
//       </section>

//       {(
//         <>
//           <div className="tabs">
//             {TABS.map((x) => <button key={x} className={tab === x ? "on" : ""} onClick={() => setTab(x)}>{x}</button>)}
//           </div>

//           {tab === "Workout" && (
//             <>
//               <WorkoutMonitor plan={plan} phase={phase} L={L} splits={A.splits} />
//               {plan && (
//                 <div className="erg-actions">
//                   <button className="btn" disabled={!session || saved} onClick={saveSession}>{saved ? "Saved ✓" : "Save to Sessions"}</button>
//                 </div>
//               )}
//               <details open={!plan}>
//                 <summary className="plan-sum">{plan ? "Set up a new workout" : "Workout setup"}</summary>
//                 <WorkoutPlanner
//                   hasPlan={!!plan}
//                   busy={planBusy}
//                   result={planResult}
//                   canSend={status === "connected" && kind === "ble"}
//                   blocked={status !== "connected" ? "Connect your PM5 over Bluetooth first (button at the top)." : kind !== "ble" ? "Sending a workout to the PM5 only works over Bluetooth, not USB." : ""}
//                   onReady={armWorkout}
//                   onEnd={endWorkout}
//                 />
//               </details>
//             {/* </>
//           )}

//           {tab === "Live" && (
//             <> */}
//               <div className="erg-tiles">
//                 {tiles.map((x) => (
//                   <div key={x.label} className={"tile" + (x.big ? " big" : "")}>
//                     <small>{x.label}</small>
//                     <b>{x.v ?? "—"}</b>
//                   </div>
//                 ))}
//               </div>
//               <div className="erg-actions">
//                 <button className="btn" disabled={!session || saved} onClick={saveSession}>{saved ? "Saved ✓" : "Save to Sessions"}</button>
//               </div>
//               {session && (
//                 <p className="erg-help">
//                   Will save: {session.distance} km · {fmtTime(session.time_sec)} · {fmtPace(session.type, session.pace)}
//                   {session.watts != null ? ` · ${session.watts} W` : ""}. It also saves by itself when the PM5 ends the workout.
//                 </p>
//               )}
//               <h2 className="erg-h">Export</h2>
//               <div className="erg-actions">
//                 <button className="ghost" onClick={() => download("pm5-raw.csv", toCsv(rec.current), "text/csv")}>Raw CSV</button>
//                 <button className="ghost" onClick={() => download("pm5-raw.json", JSON.stringify(rec.current), "application/json")}>Raw JSON</button>
//                 <button className="ghost" onClick={() => download("pm5-1hz.csv", toCsv(samples.current), "text/csv")}>1 Hz CSV</button>
//                 <button className="ghost" onClick={() => download("pm5-strokes.csv", toCsv(strokeList), "text/csv")}>Strokes CSV</button>
//                 <button className="ghost" onClick={() => { rec.current = []; samples.current = []; strokes.current = {}; dirty.current = true; }}>Clear</button>
//               </div>
//             {/* </>
//           )}

//           {tab === "Charts" && (
//             <> */}
//               {S.length < 2 && <p className="erg-help">Start rowing. Charts fill in once the PM5 reports time.</p>}
//               <h2 className="erg-h">Over time</h2>
//               <div className="charts-grid">
//                 {time("Pace /500m (faster is up)", [ser("pace", "Pace", COLORS.sun), ser("avgPace", "Avg pace", COLORS.aqua)], { yFmt: mmssAxis, reversed: true, refY: plan?.targetPace ? { value: plan.targetPace, label: "Target" } : null })}
//                 {time("Power (W)", [ser("power", "Power", COLORS.flame), ser("avgPower", "Avg power", COLORS.aqua)])}
//                 {time("Stroke rate (spm)", [ser("spm", "spm", COLORS.sun)], { refY: plan?.targetSpm ? { value: plan.targetSpm, label: "Target" } : null })}
//                 {time("Heart rate (bpm)", [ser("hr", "bpm", COLORS.flame)])}
//                 {time("Distance (m)", [ser("dist", "Distance")])}
//                 {time("Speed (km/h)", [ser("speedKmh", "km/h", COLORS.sun)])}
//                 {time("Calories", [ser("cal", "Calories", COLORS.flame)])}
//                 {time("Calorie burn rate (cal/hr)", [ser("calHr", "cal/hr", COLORS.sun)])}
//                 {time("Drag factor", [ser("drag", "Drag")])}
//               </div>
//               <h2 className="erg-h">Per stroke</h2>
//               <div className="charts-grid">
//                 {stroke("Drive length (m)", [ser("driveLength", "Drive length")])}
//                 {stroke("Drive vs recovery time (s)", [ser("driveTime", "Drive", COLORS.flame), ser("recovery", "Recovery", COLORS.aqua)])}
//                 {stroke("Recovery : drive ratio", [ser("ratio", "Ratio", COLORS.sun)])}
//                 {stroke("Peak & average force (N)", [ser("peakN", "Peak", COLORS.flame), ser("avgN", "Average", COLORS.aqua)])}
//                 {stroke("Force ratio (avg / peak)", [ser("forceRatio", "Ratio", COLORS.sun)])}
//                 {stroke("Work per stroke (J)", [ser("workJ", "Joules", COLORS.flame)])}
//                 {stroke("Stroke power (W)", [ser("power", "Watts", COLORS.flame)])}
//                 {stroke("Distance per stroke (m)", [ser("strokeDist", "m/stroke")])}
//                 {stroke("Drive speed (m/s)", [ser("driveSpeed", "m/s", COLORS.sun)])}
//                 {stroke("Stroke rate from timing (spm)", [ser("spm", "spm")])}
//                 {stroke("Stroke calorie burn (cal/hr)", [ser("calHr", "cal/hr", COLORS.sun)])}
//               </div>
//             {/* </>
//           )}

//           {tab === "Analysis" && (
//             <> */}
//               <div className="field-row">
//                 <label>Split every
//                   <select value={splitLen} onChange={(e) => setSplitLen(+e.target.value)}>
//                     {[100, 250, 500, 1000, 2000].map((n) => <option key={n} value={n}>{n} m</option>)}
//                   </select>
//                 </label>
//                 <label>Max heart rate
//                   <input type="number" min="100" max="230" value={maxHr} onChange={(e) => setMaxHr(+e.target.value || 190)} />
//                 </label>
//               </div>

//               <section className="panel">
//                 <h3 className="erg-h3">Calculated values</h3>
//                 {A.rows.length === 0 && <p className="erg-help">Waiting for data…</p>}
//                 <div className="kv">
//                   {A.rows.map((r) => <div key={r.label}><span>{r.label}</span><b>{r.value}</b></div>)}
//                 </div>
//               </section>

//               {A.splits.length > 0 && (
//                 <section className="panel">
//                   <h3 className="erg-h3">Splits ({splitLen} m)</h3>
//                   <div className="split-wrap">
//                     <table className="split">
//                       <thead><tr><th>#</th><th>At</th><th>Time</th><th>Pace /500m</th><th>Power</th><th>SPM</th><th>HR</th></tr></thead>
//                       <tbody>
//                         {A.splits.map((s) => (
//                           <tr key={s.n}>
//                             <td>{s.n}</td><td>{s.label}</td><td>{mmss(s.time)}</td><td><b>{mmss(s.pace)}</b></td>
//                             <td>{s.power ? Math.round(s.power) + " W" : "—"}</td>
//                             <td>{s.spm ? s.spm.toFixed(1) : "—"}</td>
//                             <td>{s.hr ? Math.round(s.hr) : "—"}</td>
//                           </tr>
//                         ))}
//                       </tbody>
//                     </table>
//                   </div>
//                 </section>
//               )}

//               <div className="charts-grid">
//                 <BarBox title="Split pace /500m" data={A.splits.map((s) => ({ ...s, pace: +s.pace.toFixed(1) }))} xKey="label" yKey="pace" yFmt={mmssAxis} color={COLORS.sun}
//                   domain={A.splits.length ? [Math.max(0, Math.floor(Math.min(...A.splits.map((s) => s.pace)) - 10)), "auto"] : undefined} />
//                 <BarBox title="Split power (W)" data={A.splits.filter((s) => s.power).map((s) => ({ ...s, power: Math.round(s.power) }))} xKey="label" yKey="power" color={COLORS.flame} />
//                 <BarBox title={`Time in heart-rate zones (min, max HR ${maxHr})`} data={A.zones} xKey="zone" yKey="minutes" color={COLORS.aqua} />
//                 <ScatterBox title="Power vs stroke rate" data={S} xKey="spm" yKey="power" xName="spm" yName="W" />
//                 <ScatterBox title="Peak force (N) vs drive length (m)" data={strokeList} xKey="driveLength" yKey="peakN" xName="m" yName="N" />
//                 <ScatterBox title="Pace vs heart rate" data={S} xKey="hr" yKey="pace" xName="bpm" yName="s/500m" />
//               </div>
//             {/* </>
//           )}

//           {tab === "All data" && (
//             <> */}
//               {Object.entries(groups.current).map(([name, data]) => (
//                 <section key={name} className="group">
//                   <h3>{name}</h3>
//                   <table>
//                     <tbody>
//                       {Object.entries(data).map(([k, v]) => (
//                         <tr key={k}>
//                           <td>{pm5fields[k]?.label ?? k}</td>
//                           <td>{show(k, v, erg)}</td>
//                           <td>{rawText(v)}</td>
//                         </tr>
//                       ))}
//                     </tbody>
//                   </table>
//                 </section>
//               ))}
//             </>
//           )}
//         </>
//       )}
//     </div>
//   );
// }


// ===============================================================================================
"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { PM5 } from "@/lib/pm5/ble";
import { PM5HID } from "@/lib/pm5/hid";
import { splits as calcSplits } from "@/lib/pm5/analysis";
import { buildRecord, strokeListFrom } from "@/lib/pm5/replay";
import { AllDataView, AnalysisView, ChartsView, LiveTiles, download, toCsv } from "@/components/ErgViews";
import WorkoutPlanner from "@/components/WorkoutPlanner";
import WorkoutMonitor from "@/components/WorkoutMonitor";
import { buildWorkoutFrames, endWorkoutFrames, sendFrames } from "@/lib/pm5/csafe";
import { measurements, sessionDetail } from "@/lib/store";
import { calcPace, fmtPace, fmtTime, toKey } from "@/lib/utils";

const FocusMode = dynamic(() => import("@/components/FocusMode"), { ssr: false });

const BLE_GROUPS = {
  0x31: "General status", 0x32: "Additional status", 0x33: "Additional status 2",
  0x35: "Stroke data", 0x36: "Additional stroke data", 0x37: "Split / interval",
  0x38: "Additional split / interval", 0x39: "End of workout", 0x3a: "End of workout (additional)",
  0x3b: "Heart-rate belt", 0x3c: "End of workout (additional 2)",
};
const HID_GROUPS = { workout: "Workout (USB)", stroke: "Stroke (USB)" };
const TABS = ["Workout", "Live", "Charts", "Analysis", "All data"];

function buildSession(L, plan) {
  const distM = L.distance ?? L.workDistance;
  const t = L.elapsedTime ?? L.workTime;
  if (!distM || !t) return null;
  const type = [192, 193, 194, 207].includes(L.ergMachineType) ? "bike" : "rowing";
  const km = +(distM / 1000).toFixed(2);
  const time_sec = Math.round(t);
  return {
    type, date: toKey(new Date()), distance: km, time_sec,
    pace: calcPace(type, km, time_sec),
    watts: L.averagePower ?? L.splitAveragePower ?? null,
    note: plan ? `From PM5 · plan ${plan.mode === "distance" ? plan.total + " m" : fmtTime(plan.total)}${plan.targetPace ? ` @ ${fmtTime(plan.targetPace)}/500m` : ""}${plan.targetSpm ? ` · ${plan.targetSpm} spm` : ""}` : "From PM5",
  };
}

export default function ErgLive() {
  const [status, setStatus] = useState("idle"); // idle | connecting | connected
  const [kind, setKind] = useState(null);
  const [info, setInfo] = useState({});
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState("Workout");
  const [plan, setPlan] = useState(null);
  const [focus, setFocus] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [planResult, setPlanResult] = useState(null);
  const [splitLen, setSplitLen] = useState(500);
  const [maxHr, setMaxHr] = useState(190);

  const mon = useRef(null);
  const groups = useRef({});
  const latest = useRef({});
  const rec = useRef([]);        // every raw event
  const samples = useRef([]);    // 1 Hz time series
  const strokes = useRef({});    // per stroke, keyed by stroke number
  const dirty = useRef(false);
  const autoSaved = useRef(false);
  const planRef = useRef(null);
  const infoRef = useRef({});
  const persistRef = useRef(async () => {});

  useEffect(() => { planRef.current = plan; }, [plan]);
  useEffect(() => { try { const v = +localStorage.getItem("sl_maxhr"); if (v > 100) setMaxHr(v); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("sl_maxhr", String(maxHr)); } catch {} }, [maxHr]);

  // re-render at most 4x/second, however fast the erg sends data
  useEffect(() => {
    const id = setInterval(() => { if (dirty.current) { dirty.current = false; setTick((n) => n + 1); } }, 250);
    return () => clearInterval(id);
  }, []);

  // 1 Hz sampler for the charts
  useEffect(() => {
    if (status !== "connected") return;
    const id = setInterval(() => {
      const L = latest.current;
      const t = L.elapsedTime ?? L.workTime;
      if (t == null) return;
      const last = samples.current.at(-1);
      if (last && t < last.t - 1) { samples.current = []; strokes.current = {}; } // a new workout started
      else if (last && t <= last.t) return;
      const pace = L.currentPace ?? L.pace;
      samples.current.push({
        t,
        ts: Date.now(),
        dist: L.distance ?? L.workDistance ?? null,
        pace: pace > 0 && pace < 600 ? pace : null,
        power: L.strokePower ?? L.power ?? null,
        spm: L.strokeRate ?? L.cadence ?? null,
        hr: L.heartRate > 0 && L.heartRate < 255 ? L.heartRate : null,
        cal: L.totalCalories ?? L.calories ?? null,
        calHr: L.strokeCaloricBurnRate ?? null,
        drag: L.dragFactor || null,
        avgPace: L.averagePace > 0 && L.averagePace < 600 ? L.averagePace : null,
        avgPower: L.averagePower ?? null,
        speedKmh: L.speed != null ? L.speed * 3.6 : pace > 0 ? (500 / pace) * 3.6 : null,
      });
      dirty.current = true;
    }, 1000);
    return () => clearInterval(id);
  }, [status]);

  // keep the screen on while connected
  useEffect(() => {
    if (status !== "connected" || !navigator.wakeLock) return;
    let lock;
    navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, [status]);

  useEffect(() => () => { try { mon.current?.connected() && mon.current.disconnect(); } catch {} }, []);

  function onData(e) {
    const grp = e.type === "multiplexed-information"
      ? BLE_GROUPS[e.raw?.getUint8(0)] ?? "Other"
      : HID_GROUPS[e.type] ?? e.type;
    groups.current[grp] = { ...groups.current[grp], ...e.data };
    Object.assign(latest.current, e.data);
    if (rec.current.length < 100000) rec.current.push({ time: new Date().toISOString(), group: grp, ...e.data });
    if ((grp === "Stroke data" || grp === "Additional stroke data") && e.data.strokeCount != null) {
      const n = e.data.strokeCount;
      strokes.current[n] = { ...strokes.current[n], ...e.data, n };
    }
    dirty.current = true;

    // auto-save once when the PM5 says the workout has ended
    const ws = e.data.workoutState;
    if ((ws === 10 || ws === 11 || ws === 12) && !autoSaved.current) {
      const s = buildSession(latest.current, planRef.current);
      if (s) { autoSaved.current = true; persistRef.current(s).then(() => setSaved(true)); }
    }
    if ((ws === 0 || ws === 1) && autoSaved.current) { autoSaved.current = false; setSaved(false); }
  }

  async function connect(which) {
    setError(""); setSaved(false);
    if (which === "ble" && !navigator.bluetooth)
      return setError("Web Bluetooth isn't available in this browser. Use Chrome or Edge on Android, Windows, macOS or Linux. (iPhone Safari doesn't support it. Try the Bluefy app.)");
    if (which === "hid" && !navigator.hid)
      return setError("Web HID (USB) isn't available here. Use Chrome or Edge on a desktop computer.");
    try { mon.current?.connected() && mon.current.disconnect(); } catch {}
    groups.current = {}; latest.current = {}; rec.current = []; samples.current = []; strokes.current = {};
    autoSaved.current = false;
    const Klass = which === "ble" ? PM5 : PM5HID;
    const m = new Klass();
    mon.current = m;
    setKind(which);
    m.addEventListener("connecting", () => setStatus("connecting"));
    m.addEventListener("connected", (e) => {
      setInfo(e.data || {});
      infoRef.current = e.data || {};
      setStatus("connected");
      for (const t of Klass.MESSAGE_EVENTS)
        Promise.resolve(m.addEventListener(t, onData)).catch((err) => setError("Could not subscribe to data: " + err.message));
    });
    m.addEventListener("disconnected", () => setStatus("idle"));
    try {
      await m.connect();
      if (!m.connected()) setStatus("idle");
    } catch (err) {
      setStatus("idle");
      if (err.name !== "NotFoundError") setError(err.message || String(err));
    }
  }
  function disconnect() { try { mon.current?.disconnect(); } catch {} }

  async function armWorkout(p) {
    setPlanBusy(true); setPlanResult(null);
    const log = [];
    try {
      const results = await sendFrames(mon.current, buildWorkoutFrames(p), (l) => log.push(l));
      const ok = results.every((r) => r && r.prev === "accepted");
      // start a clean recording for this piece
      samples.current = []; strokes.current = {}; rec.current = [];
      latest.current = { ergMachineType: latest.current.ergMachineType };
      autoSaved.current = false; setSaved(false);
      if (p.mode === "distance" && p.split) setSplitLen(p.split);
      setPlan(p);
      setPlanResult({ ok, log });
      dirty.current = true;
    } catch (err) {
      setPlanResult({ ok: false, log: [...log, "Error: " + (err.message || err)] });
    } finally { setPlanBusy(false); }
  }
  async function endWorkout() {
    setPlanBusy(true);
    const log = [];
    try { await sendFrames(mon.current, endWorkoutFrames(), (l) => log.push(l)); setPlan(null); setPlanResult({ ok: true, log }); }
    catch (err) { setPlanResult({ ok: false, log: [...log, "Error: " + (err.message || err)] }); }
    finally { setPlanBusy(false); }
  }

  // Saves the summary row AND the full workout (every sample, stroke and raw message)
  async function persist(summary) {
    const id = String(Date.now());
    const record = buildRecord({
      id, summary, plan: planRef.current, info: infoRef.current,
      samples: samples.current, strokes: strokes.current, rec: rec.current,
      groups: groups.current, latest: latest.current,
    });
    try { await navigator.storage?.persist?.(); } catch {} // ask the browser not to evict saved workouts
    await sessionDetail.set(id, record);
    return measurements.add({ ...summary, detail: id });
  }

  persistRef.current = persist;
  const L = latest.current;
  const ws = L.workoutState;
  const elapsedNow = L.elapsedTime ?? L.workTime ?? 0;
  const phase = !plan ? null : ws >= 10 && ws <= 12 ? "done" : (ws >= 1 && ws <= 9) || (L.strokeCount > 0 && elapsedNow > 0) ? "active" : "armed";
  const erg = L.ergMachineType;

  // per-stroke metrics (recomputed about once a second)
  const slow = Math.floor(tick / 4);
  const strokeList = useMemo(() => strokeListFrom(Object.values(strokes.current)), [slow]); // eslint-disable-line react-hooks/exhaustive-deps
  const S = useMemo(() => [...samples.current], [slow]); // eslint-disable-line react-hooks/exhaustive-deps
  const A = useMemo(() => ({ splits: calcSplits(S, splitLen) }), [S, splitLen]);

  const session = buildSession(L, plan);
  async function saveSession() { await persist(session); setSaved(true); }

  return (
    <div className="narrow">
      {focus && <FocusMode latestRef={latest} connected={status === "connected"} plan={plan} onClose={() => setFocus(false)} />}
      <header className="pagehead">
        <h1>PM5 Live</h1>
        <p>Connect your Concept2 monitor and see every number it sends.</p>
      </header>

      <section className="panel">
        <div className="erg-status">
          <span className={"pill " + (status === "connected" ? "on" : status === "connecting" ? "busy" : "")}>
            {status === "connected" ? `Connected · ${kind === "ble" ? "Bluetooth" : "USB"}` : status === "connecting" ? "Connecting…" : "Not connected"}
          </span>
          {status === "idle" && (
            <>
              <button className="btn" onClick={() => connect("ble")}>📡 Connect Bluetooth</button>
              <button className="ghost" onClick={() => connect("hid")}>🔌 Connect USB</button>
            </>
          )}
          {status === "connected" && <button className="ghost" onClick={disconnect}>Disconnect</button>}
          <button className="btn focus-btn" onClick={() => setFocus(true)}>📱 Focus mode</button>
        </div>
        {error && <p className="err">{error}</p>}
        {status === "connected" && Object.keys(info).length > 0 && (
          <p className="erg-info">{Object.entries(info).map(([k, v]) => `${k}: ${v}`).join("  ·  ")}</p>
        )}
        {status === "idle" && (
          <p className="erg-help">
            On the PM5 go to <b>More Options → Turn Wireless ON</b>, then tap Connect Bluetooth and pick your PM5 (named “PM5 …”). Only one device can be connected to the PM5 at a time, so close other apps that use it. USB works on desktop Chrome/Edge only.
          </p>
        )}
      </section>

      {(
        <>
          <div className="tabs">
            {TABS.map((x) => <button key={x} className={tab === x ? "on" : ""} onClick={() => setTab(x)}>{x}</button>)}
          </div>

          {tab === "Workout" && (
            <>
              <WorkoutMonitor plan={plan} phase={phase} L={L} splits={A.splits} />
              {plan && (
                <div className="erg-actions">
                  <button className="btn" disabled={!session || saved} onClick={saveSession}>{saved ? "Saved ✓" : "Save to Sessions"}</button>
                </div>
              )}
              <details open={!plan}>
                <summary className="plan-sum">{plan ? "Set up a new workout" : "Workout setup"}</summary>
                <WorkoutPlanner
                  hasPlan={!!plan}
                  busy={planBusy}
                  result={planResult}
                  canSend={status === "connected" && kind === "ble"}
                  blocked={status !== "connected" ? "Connect your PM5 over Bluetooth first (button at the top)." : kind !== "ble" ? "Sending a workout to the PM5 only works over Bluetooth, not USB." : ""}
                  onReady={armWorkout}
                  onEnd={endWorkout}
                />
              </details>
            </>
          )}

          {tab === "Live" && (
            <>
              <LiveTiles L={L} />
              <div className="erg-actions">
                <button className="btn" disabled={!session || saved} onClick={saveSession}>{saved ? "Saved ✓" : "Save to Sessions"}</button>
              </div>
              {session && (
                <p className="erg-help">
                  Will save: {session.distance} km · {fmtTime(session.time_sec)} · {fmtPace(session.type, session.pace)}
                  {session.watts != null ? ` · ${session.watts} W` : ""}. It also saves by itself when the PM5 ends the workout.
                </p>
              )}
              <h2 className="erg-h">Export</h2>
              <div className="erg-actions">
                <button className="ghost" onClick={() => download("pm5-raw.csv", toCsv(rec.current), "text/csv")}>Raw CSV</button>
                <button className="ghost" onClick={() => download("pm5-raw.json", JSON.stringify(rec.current), "application/json")}>Raw JSON</button>
                <button className="ghost" onClick={() => download("pm5-1hz.csv", toCsv(samples.current), "text/csv")}>1 Hz CSV</button>
                <button className="ghost" onClick={() => download("pm5-strokes.csv", toCsv(strokeList), "text/csv")}>Strokes CSV</button>
                <button className="ghost" onClick={() => { rec.current = []; samples.current = []; strokes.current = {}; dirty.current = true; }}>Clear</button>
              </div>
            </>
          )}

          {tab === "Charts" && <ChartsView S={S} strokeList={strokeList} plan={plan} />}

          {tab === "Analysis" && <AnalysisView S={S} strokeList={strokeList} L={L} splitLen={splitLen} setSplitLen={setSplitLen} maxHr={maxHr} setMaxHr={setMaxHr} />}

          {tab === "All data" && <AllDataView groups={groups.current} erg={erg} />}
        </>
      )}
    </div>
  );
}
