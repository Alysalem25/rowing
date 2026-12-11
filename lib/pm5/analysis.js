// Calculations on top of the raw PM5 data.
const pad = (n) => String(n).padStart(2, "0");
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
export const std = (a) => {
  if (a.length < 2) return null;
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};
export const mmss = (s) => (s == null || !isFinite(s) || s < 0 ? "—" : `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`);
export const mmssTenth = (s) => (s == null || !isFinite(s) || s < 0 ? "—" : `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}.${Math.floor((s % 1) * 10)}`);
export const hms = (s) => {
  if (s == null || !isFinite(s)) return "—";
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(Math.floor(s % 60))}` : mmss(s);
};

// C2 formulas (CSAFE spec, Pace Conversions): pace in sec/500m
export const wattsFromPace = (p500) => (p500 > 0 ? 2.8 / Math.pow(p500 / 500, 3) : null);
export const calHrFromWatts = (w) => (w > 0 ? w * 4 * 0.8604 + 300 : null);
export const NEWTON_PER_LBF = 4.44822;

export function summaryRows(S, strokes, L) {
  if (!S.length) return [];
  const rows = [];
  const add = (label, value) => { if (value != null && value !== "—" && !String(value).includes("NaN")) rows.push({ label, value }); };
  const last = S.at(-1), T = last.t, D = last.dist;
  const col = (k, ok = (v) => v > 0) => S.map((s) => s[k]).filter((v) => v != null && ok(v));
  const paces = col("pace"), powers = col("power"), spms = col("spm"), hrs = col("hr"), drags = col("drag");
  const avgPace = D > 0 && T > 0 ? (T / D) * 500 : mean(paces);
  const avgPower = L.averagePower > 0 ? L.averagePower : mean(powers);
  const avgHr = mean(hrs);

  add("Duration", hms(T));
  if (D != null) add("Distance", `${Math.round(D)} m`);
  if (avgPace) add("Average pace", `${mmssTenth(avgPace)} /500m`);
  if (D > 0 && T > 0) add("Average speed", `${((D / T) * 3.6).toFixed(2)} km/h`);
  if (paces.length) {
    add("Best pace", `${mmssTenth(Math.min(...paces))} /500m`);
    add("Slowest pace", `${mmssTenth(Math.max(...paces))} /500m`);
    add("Pace consistency (std dev)", `±${std(paces)?.toFixed(1)} s`);
  }
  // first half vs second half
  const h = S.findIndex((s) => s.t >= T / 2 && s.dist > 0);
  if (h > 0 && D > S[h].dist && S[h].t > 0) {
    const p1 = (S[h].t / S[h].dist) * 500, p2 = ((T - S[h].t) / (D - S[h].dist)) * 500, diff = p2 - p1;
    add("1st half → 2nd half pace", `${mmss(p1)} → ${mmss(p2)} (${diff < 0 ? "negative" : "positive"} split, ${Math.abs(diff).toFixed(1)}s)`);
  }
  if (avgPower) add("Average power", `${Math.round(avgPower)} W`);
  if (powers.length) add("Peak power (1 Hz)", `${Math.round(Math.max(...powers))} W`);
  if (avgPace) add("Power at average pace (formula)", `${Math.round(wattsFromPace(avgPace))} W`);
  if (spms.length) { add("Average stroke rate", `${mean(spms).toFixed(1)} spm`); add("Max stroke rate", `${Math.max(...spms)} spm`); }
  if (hrs.length) {
    add("Average heart rate", `${Math.round(avgHr)} bpm`);
    add("Max / min heart rate", `${Math.max(...hrs)} / ${Math.min(...hrs)} bpm`);
    const hh = S.findIndex((s) => s.t >= T / 2);
    const a = S.slice(0, hh).map((s) => s.hr).filter((v) => v > 0), b = S.slice(hh).map((s) => s.hr).filter((v) => v > 0);
    if (a.length > 5 && b.length > 5) add("Heart-rate drift (2nd vs 1st half)", `${((mean(b) / mean(a) - 1) * 100).toFixed(1)} %`);
    if (avgPower) add("Efficiency (watts per bpm)", (avgPower / avgHr).toFixed(2));
    if (D > 0 && T > 0) add("Distance per heartbeat", `${(D / ((avgHr * T) / 60)).toFixed(2)} m`);
  }
  // work & energy
  let workJ = 0;
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], b = S[i], dt = b.t - a.t;
    if (a.power != null && b.power != null && dt > 0 && dt <= 5) workJ += ((a.power + b.power) / 2) * dt;
  }
  if (!workJ && avgPower) workJ = avgPower * T;
  if (workJ) add("Total work", `${(workJ / 1000).toFixed(1)} kJ`);
  const cal = L.totalCalories ?? L.calories;
  if (cal != null) add("Calories (PM5)", `${cal} cal`);
  if (avgPower) {
    add("Calories/hr at average power", `${Math.round(calHrFromWatts(avgPower))} cal/hr`);
    add("Calories (estimated from power)", `${Math.round((calHrFromWatts(avgPower) * T) / 3600)} cal`);
  }
  if (drags.length) add("Average drag factor", mean(drags).toFixed(0));
  // strokes
  const total = strokes.length ? strokes.at(-1).n : L.strokeCount;
  if (total) {
    add("Total strokes", total);
    if (D > 0) add("Distance per stroke (overall)", `${(D / total).toFixed(2)} m`);
  }
  const sm = (k) => mean(strokes.map((s) => s[k]).filter((v) => v != null && v > 0));
  if (strokes.length) {
    const m = { dl: sm("driveLength"), dt: sm("driveTime"), rt: sm("recovery"), ratio: sm("ratio"), pk: sm("peakN"), av: sm("avgN"), fr: sm("forceRatio"), wj: sm("workJ"), sl: sm("strokeDist"), ds: sm("driveSpeed") };
    if (m.dl) add("Average drive length", `${m.dl.toFixed(2)} m`);
    if (m.dt) add("Average drive time", `${m.dt.toFixed(2)} s`);
    if (m.rt) add("Average recovery time", `${m.rt.toFixed(2)} s`);
    if (m.ratio) add("Average drive : recovery", `1 : ${m.ratio.toFixed(2)}`);
    if (m.ds) add("Average drive speed", `${m.ds.toFixed(2)} m/s`);
    if (m.pk) add("Average peak force", `${m.pk.toFixed(0)} N`);
    if (m.av) add("Average force", `${m.av.toFixed(0)} N`);
    if (m.fr) add("Force ratio (avg / peak)", m.fr.toFixed(2));
    if (m.wj) add("Average work per stroke", `${m.wj.toFixed(0)} J`);
    if (m.sl) add("Average stroke distance", `${m.sl.toFixed(2)} m`);
    const sl = strokes.map((s) => s.strokeDist).filter((v) => v > 0);
    if (sl.length > 3) add("Stroke distance consistency", `±${std(sl).toFixed(2)} m`);
  }
  if (avgPace) for (const d of [2000, 5000, 6000]) add(`${d} m at average pace`, hms((d / 500) * avgPace));
  return rows;
}

// Split table every `len` metres (interpolates the time at each boundary)
export function splits(S, len) {
  const pts = S.filter((s) => s.dist != null && s.t != null);
  if (pts.length < 2) return [];
  const maxD = pts.at(-1).dist, out = [];
  const timeAt = (d) => {
    const i = pts.findIndex((p) => p.dist >= d);
    if (i <= 0) return pts[0].t;
    const a = pts[i - 1], b = pts[i];
    return b.dist === a.dist ? b.t : a.t + ((d - a.dist) / (b.dist - a.dist)) * (b.t - a.t);
  };
  let d0 = 0;
  for (let end = len; d0 < maxD; end += len) {
    const d1 = Math.min(end, maxD);
    if (d1 - d0 < len * 0.25 && out.length) break;
    const t0 = timeAt(d0), t1 = timeAt(d1);
    const inside = pts.filter((p) => p.dist > d0 && p.dist <= d1);
    const avg = (k) => mean(inside.map((p) => p[k]).filter((v) => v != null && v > 0));
    out.push({
      n: out.length + 1, label: `${Math.round(d1)}m`, time: t1 - t0,
      pace: ((t1 - t0) / (d1 - d0)) * 500, power: avg("power"), spm: avg("spm"), hr: avg("hr"),
    });
    d0 = d1;
  }
  return out;
}

export function hrZones(S, maxHr) {
  const names = ["Z1 50–60%", "Z2 60–70%", "Z3 70–80%", "Z4 80–90%", "Z5 90–100%"];
  const secs = [0, 0, 0, 0, 0];
  for (let i = 1; i < S.length; i++) {
    const hr = S[i].hr, dt = S[i].t - S[i - 1].t;
    if (!hr || dt <= 0 || dt > 5) continue;
    const r = hr / maxHr;
    const z = r >= 0.9 ? 4 : r >= 0.8 ? 3 : r >= 0.7 ? 2 : r >= 0.6 ? 1 : r >= 0.5 ? 0 : -1;
    if (z >= 0) secs[z] += dt;
  }
  return names.map((zone, i) => ({ zone, minutes: +(secs[i] / 60).toFixed(2), seconds: secs[i] }));
}
