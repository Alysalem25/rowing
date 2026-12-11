// // "use client";
// // import {
// //   ResponsiveContainer, LineChart, Line, BarChart, Bar, ScatterChart, Scatter,
// //   XAxis, YAxis, CartesianGrid, Tooltip, Legend,
// // } from "recharts";

// // export const COLORS = { aqua: "#2dd4bf", flame: "#ff5a1f", sun: "#ffc233", foam: "#eaf6f7" };
// // const MUTE = "#86a9bf", LINE = "#1b4670";
// // const tip = { background: "#061a2e", border: `1px solid ${LINE}`, borderRadius: 8, color: "#eaf6f7" };
// // const num = (v) => (typeof v === "number" ? +v.toFixed(2) : v);

// // export const mmssAxis = (s) => (s == null || !isFinite(s) ? "" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

// // function decimate(a, max = 500) {
// //   if (a.length <= max) return a;
// //   const k = Math.ceil(a.length / max);
// //   return a.filter((_, i) => i % k === 0 || i === a.length - 1);
// // }
// // const hasData = (data, keys) => data.some((d) => keys.some((k) => d[k] != null));

// // function Box({ title, children }) {
// //   return (
// //     <section className="chart">
// //       <h3>{title}</h3>
// //       <ResponsiveContainer width="100%" height={210}>{children}</ResponsiveContainer>
// //     </section>
// //   );
// // }

// // export function LineBox({ title, data, series, xKey = "t", xFmt = mmssAxis, yFmt, reversed, domain }) {
// //   if (!hasData(data, series.map((s) => s.key))) return null;
// //   return (
// //     <Box title={title}>
// //       <LineChart data={decimate(data)} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
// //         <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
// //         <XAxis dataKey={xKey} tickFormatter={xFmt} stroke={MUTE} tick={{ fontSize: 11 }} minTickGap={30} />
// //         <YAxis reversed={reversed} domain={domain || ["auto", "auto"]} tickFormatter={yFmt || num} stroke={MUTE} tick={{ fontSize: 11 }} width={48} />
// //         <Tooltip contentStyle={tip} labelFormatter={xFmt} formatter={(v, n) => [yFmt ? yFmt(v) : num(v), n]} />
// //         {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
// //         {series.map((s) => (
// //           <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />
// //         ))}
// //       </LineChart>
// //     </Box>
// //   );
// // }

// // export function BarBox({ title, data, xKey, yKey, yFmt, color = COLORS.aqua, domain }) {
// //   if (!data.length) return null;
// //   return (
// //     <Box title={title}>
// //       <BarChart data={data} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
// //         <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
// //         <XAxis dataKey={xKey} stroke={MUTE} tick={{ fontSize: 11 }} />
// //         <YAxis domain={domain || [0, "auto"]} tickFormatter={yFmt || num} stroke={MUTE} tick={{ fontSize: 11 }} width={48} />
// //         <Tooltip contentStyle={tip} formatter={(v) => [yFmt ? yFmt(v) : num(v), ""]} cursor={{ fill: "#ffffff10" }} />
// //         <Bar dataKey={yKey} fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
// //       </BarChart>
// //     </Box>
// //   );
// // }

// // export function ScatterBox({ title, data, xKey, yKey, xName, yName }) {
// //   const pts = decimate(data.filter((d) => d[xKey] != null && d[yKey] != null), 800);
// //   if (pts.length < 3) return null;
// //   return (
// //     <Box title={title}>
// //       <ScatterChart margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
// //         <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
// //         <XAxis type="number" dataKey={xKey} name={xName} domain={["auto", "auto"]} stroke={MUTE} tick={{ fontSize: 11 }} tickFormatter={num} />
// //         <YAxis type="number" dataKey={yKey} name={yName} domain={["auto", "auto"]} stroke={MUTE} tick={{ fontSize: 11 }} tickFormatter={num} width={48} />
// //         <Tooltip contentStyle={tip} cursor={{ strokeDasharray: "3 3" }} formatter={num} />
// //         <Scatter data={pts} fill={COLORS.flame} isAnimationActive={false} />
// //       </ScatterChart>
// //     </Box>
// //   );
// // }
// // ?============================================================================================
// "use client";
// import {
//   ResponsiveContainer,
//   LineChart,
//   Line,
//   BarChart,
//   Bar,
//   ScatterChart,
//   Scatter,
//   XAxis,
//   YAxis,
//   CartesianGrid,
//   Tooltip,
//   Legend,
//   ReferenceLine,
// } from "recharts";

// export const COLORS = {
//   aqua: "#2dd4bf",
//   flame: "#ff5a1f",
//   sun: "#ffc233",
//   foam: "#eaf6f7",
// };
// const MUTE = "#86a9bf",
//   LINE = "#1b4670";
// const tip = {
//   background: "#061a2e",
//   border: `1px solid ${LINE}`,
//   borderRadius: 8,
//   color: "#eaf6f7",
// };
// const num = (v) => (typeof v === "number" ? +v.toFixed(2) : v);

// export const mmssAxis = (s) =>
//   s == null || !isFinite(s)
//     ? ""
//     : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// function decimate(a, max = 500) {
//   if (a.length <= max) return a;
//   const k = Math.ceil(a.length / max);
//   return a.filter((_, i) => i % k === 0 || i === a.length - 1);
// }
// const hasData = (data, keys) =>
//   data.some((d) => keys.some((k) => d[k] != null));

// function Box({ title, children }) {
//   return (
//     <section className="chart">
//       <h3>{title}</h3>
//       <ResponsiveContainer width="100%" height={210}>
//         {children}
//       </ResponsiveContainer>
//     </section>
//   );
// }

// export function LineBox({
//   title,
//   data,
//   series,
//   xKey = "t",
//   xFmt = mmssAxis,
//   yFmt,
//   reversed,
//   domain,
//   refY,
// }) {
//   if (
//     !hasData(
//       data,
//       series.map((s) => s.key),
//     )
//   )
//     return null;
//   const dom = refY
//     ? [(m) => Math.min(m, refY.value), (m) => Math.max(m, refY.value)]
//     : domain || ["auto", "auto"];
//   return (
//     <Box title={title}>
//       <LineChart
//         data={decimate(data)}
//         margin={{ top: 6, right: 10, left: 0, bottom: 0 }}
//       >
//         <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
//         <XAxis
//           dataKey={xKey}
//           tickFormatter={xFmt}
//           stroke={MUTE}
//           tick={{ fontSize: 11 }}
//           minTickGap={30}
//         />
//         <YAxis
//           reversed={reversed}
//           domain={dom}
//           tickFormatter={yFmt || num}
//           stroke={MUTE}
//           tick={{ fontSize: 11 }}
//           width={48}
//         />
//         {refY && (
//           <ReferenceLine
//             y={refY.value}
//             stroke={COLORS.sun}
//             strokeDasharray="6 4"
//             label={{
//               value: refY.label,
//               fill: COLORS.sun,
//               fontSize: 11,
//               position: "insideTopRight",
//             }}
//           />
//         )}
//         <Tooltip
//           contentStyle={tip}
//           labelFormatter={xFmt}
//           formatter={(v, n) => [yFmt ? yFmt(v) : num(v), n]}
//         />
//         {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
//         {series.map((s) => (
//           <Line
//             key={s.key}
//             dataKey={s.key}
//             name={s.name}
//             stroke={s.color}
//             dot={false}
//             strokeWidth={2}
//             isAnimationActive={false}
//             connectNulls
//           />
//         ))}
//       </LineChart>
//     </Box>
//   );
// }

// export function BarBox({
//   title,
//   data,
//   xKey,
//   yKey,
//   yFmt,
//   color = COLORS.aqua,
//   domain,
// }) {
//   if (!data.length) return null;
//   return (
//     <Box title={title}>
//       <BarChart data={data} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
//         <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
//         <XAxis dataKey={xKey} stroke={MUTE} tick={{ fontSize: 11 }} />
//         <YAxis
//           domain={domain || [0, "auto"]}
//           tickFormatter={yFmt || num}
//           stroke={MUTE}
//           tick={{ fontSize: 11 }}
//           width={48}
//         />
//         <Tooltip
//           contentStyle={tip}
//           formatter={(v) => [yFmt ? yFmt(v) : num(v), ""]}
//           cursor={{ fill: "#ffffff10" }}
//         />
//         <Bar
//           dataKey={yKey}
//           fill={color}
//           radius={[4, 4, 0, 0]}
//           isAnimationActive={false}
//         />
//       </BarChart>
//     </Box>
//   );
// }

// export function ScatterBox({ title, data, xKey, yKey, xName, yName }) {
//   const pts = decimate(
//     data.filter((d) => d[xKey] != null && d[yKey] != null),
//     800,
//   );
//   if (pts.length < 3) return null;
//   return (
//     <Box title={title}>
//       <ScatterChart margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
//         <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
//         <XAxis
//           type="number"
//           dataKey={xKey}
//           name={xName}
//           domain={["auto", "auto"]}
//           stroke={MUTE}
//           tick={{ fontSize: 11 }}
//           tickFormatter={num}
//         />
//         <YAxis
//           type="number"
//           dataKey={yKey}
//           name={yName}
//           domain={["auto", "auto"]}
//           stroke={MUTE}
//           tick={{ fontSize: 11 }}
//           tickFormatter={num}
//           width={48}
//         />
//         <Tooltip
//           contentStyle={tip}
//           cursor={{ strokeDasharray: "3 3" }}
//           formatter={num}
//         />
//         <Scatter data={pts} fill={COLORS.flame} isAnimationActive={false} />
//       </ScatterChart>
//     </Box>
//   );
// }
// =============================================================
"use client";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine,
} from "recharts";

export const COLORS = { aqua: "#2dd4bf", flame: "#ff5a1f", sun: "#ffc233", foam: "#eaf6f7" };
const MUTE = "#86a9bf", LINE = "#1b4670";
const tip = { background: "#061a2e", border: `1px solid ${LINE}`, borderRadius: 8, color: "#eaf6f7" };
const num = (v) => (typeof v === "number" ? +v.toFixed(2) : v);

export const mmssAxis = (s) => (s == null || !isFinite(s) ? "" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

function decimate(a, max = 500) {
  if (a.length <= max) return a;
  const k = Math.ceil(a.length / max);
  return a.filter((_, i) => i % k === 0 || i === a.length - 1);
}
const hasData = (data, keys) => data.some((d) => keys.some((k) => d[k] != null));

function Box({ title, children }) {
  return (
    <section className="chart">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={210}>{children}</ResponsiveContainer>
    </section>
  );
}

export function LineBox({ title, data, series, xKey = "t", xFmt = mmssAxis, yFmt, reversed, domain, refY }) {
  if (!hasData(data, series.map((s) => s.key))) return null;
  const dom = refY ? [(m) => Math.min(m, refY.value), (m) => Math.max(m, refY.value)] : domain || ["auto", "auto"];
  return (
    <Box title={title}>
      <LineChart data={decimate(data)} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} tickFormatter={xFmt} stroke={MUTE} tick={{ fontSize: 11 }} minTickGap={30} />
        <YAxis reversed={reversed} domain={dom} tickFormatter={yFmt || num} stroke={MUTE} tick={{ fontSize: 11 }} width={48} />
        {refY && <ReferenceLine y={refY.value} stroke={COLORS.sun} strokeDasharray="6 4" label={{ value: refY.label, fill: COLORS.sun, fontSize: 11, position: "insideTopRight" }} />}
        <Tooltip contentStyle={tip} labelFormatter={xFmt} formatter={(v, n) => [yFmt ? yFmt(v) : num(v), n]} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s) => (
          <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />
        ))}
      </LineChart>
    </Box>
  );
}

export function BarBox({ title, data, xKey, yKey, yFmt, color = COLORS.aqua, domain }) {
  if (!data.length) return null;
  return (
    <Box title={title}>
      <BarChart data={data} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
        <XAxis dataKey={xKey} stroke={MUTE} tick={{ fontSize: 11 }} />
        <YAxis domain={domain || [0, "auto"]} tickFormatter={yFmt || num} stroke={MUTE} tick={{ fontSize: 11 }} width={48} />
        <Tooltip contentStyle={tip} formatter={(v) => [yFmt ? yFmt(v) : num(v), ""]} cursor={{ fill: "#ffffff10" }} />
        <Bar dataKey={yKey} fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </Box>
  );
}

export function ScatterBox({ title, data, xKey, yKey, xName, yName }) {
  const pts = decimate(data.filter((d) => d[xKey] != null && d[yKey] != null), 800);
  if (pts.length < 3) return null;
  return (
    <Box title={title}>
      <ScatterChart margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={LINE} strokeDasharray="3 3" />
        <XAxis type="number" dataKey={xKey} name={xName} domain={["auto", "auto"]} stroke={MUTE} tick={{ fontSize: 11 }} tickFormatter={num} />
        <YAxis type="number" dataKey={yKey} name={yName} domain={["auto", "auto"]} stroke={MUTE} tick={{ fontSize: 11 }} tickFormatter={num} width={48} />
        <Tooltip contentStyle={tip} cursor={{ strokeDasharray: "3 3" }} formatter={num} />
        <Scatter data={pts} fill={COLORS.flame} isAnimationActive={false} />
      </ScatterChart>
    </Box>
  );
}
