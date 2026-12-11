import { NEWTON_PER_LBF } from "./analysis";

// Raw merged stroke objects -> per-stroke metrics (also used for the live view)
export function strokeListFrom(strokes) {
  return [...strokes].sort((a, b) => a.n - b.n).map((s) => {
    const cyc = s.driveTime + s.strokeRecoveryTime;
    return {
      n: s.n,
      t: s.elapsedTime ?? null,
      driveLength: s.driveLength,
      driveTime: s.driveTime,
      recovery: s.strokeRecoveryTime,
      ratio: s.driveTime > 0 ? s.strokeRecoveryTime / s.driveTime : null,
      spm: cyc > 0 ? 60 / cyc : null,
      strokeDist: s.strokeDistance,
      peakN: s.peakDriveForce != null ? s.peakDriveForce * NEWTON_PER_LBF : null,
      avgN: s.averageDriveForce != null ? s.averageDriveForce * NEWTON_PER_LBF : null,
      forceRatio: s.peakDriveForce > 0 ? s.averageDriveForce / s.peakDriveForce : null,
      workJ: s.workPerStroke != null ? s.workPerStroke / 10 : null, // 0.1 J per count
      power: s.strokePower ?? null,
      calHr: s.strokeCaloricBurnRate ?? null,
      driveSpeed: s.driveTime > 0 ? s.driveLength / s.driveTime : null,
    };
  });
}

// Rebuilds what the live screen showed at a moment in time, from the saved raw events.
export const eventTimes = (rec) => rec.map((e) => Date.parse(e.time));
export function stateAt(rec, times, ts) {
  const L = {}, G = {};
  for (let i = 0; i < rec.length; i++) {
    if (times[i] > ts) break;
    const { time, group, ...data } = rec[i];
    Object.assign(L, data);
    G[group] = { ...G[group], ...data };
  }
  return { L, G };
}

// Last 1 Hz sample at or before elapsed time t
export function sampleAt(samples, t) {
  let lo = 0, hi = samples.length - 1, best = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (samples[mid].t <= t) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  return best < 0 ? null : samples[best];
}

// Everything needed to show a saved workout exactly as it was live
export function buildRecord({ id, summary, plan, info, samples, strokes, rec, groups, latest }) {
  return {
    id, version: 1, savedAt: new Date().toISOString(),
    summary, plan: plan ?? null, info: info ?? {},
    samples, strokes: Object.values(strokes), rec, groups, latest,
  };
}
