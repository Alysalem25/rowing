// Fake PM5 data for testing the screens without an erg.
// Produces the same field names the real PM5 decoder uses, and is fully deterministic.
export const SCENARIOS = {
  steady: "Steady (2:05, 24 spm)",
  intervals: "Intervals (1 min hard / 1 min easy)",
  fade: "Fade (slows down over time)",
};

export function createSimulator({ scenario = "steady", pace = 125, spm = 24, seed = 7 } = {}) {
  let t = 0, dist = 0, strokeAcc = 0, cal = 0, workSum = 0, s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 - 0.5; }; // -0.5..0.5

  const paceAt = (time) => {
    if (scenario === "intervals") return pace + (Math.floor(time / 60) % 2 === 0 ? -8 : 10);
    if (scenario === "fade") return pace + Math.min(25, (time / 60) * 1.5);
    return pace + Math.sin(time / 37) * 1.5;
  };
  const spmAt = (time) => {
    if (scenario === "intervals") return spm + (Math.floor(time / 60) % 2 === 0 ? 4 : -3);
    if (scenario === "fade") return spm - Math.min(4, time / 600);
    return spm + Math.sin(time / 23) * 0.8;
  };

  let last = {};
  return {
    step(dt) {
      if (dt <= 0) return;
      t += dt;
      const p = Math.max(80, paceAt(t) + rnd() * 1.6);
      const speed = 500 / p;
      const watts = 2.8 / Math.pow(p / 500, 3);
      const rate = spmAt(t) + rnd() * 1.2;
      dist += speed * dt;
      strokeAcc += (rate / 60) * dt;
      cal += ((watts * 4 * 0.8604 + 300) / 3600) * dt;
      workSum += watts * dt;
      last = {
        elapsedTime: t,
        distance: dist,
        currentPace: p,
        averagePace: dist > 0 ? (t / dist) * 500 : 0,
        strokeRate: Math.round(rate),
        strokePower: Math.round(watts * (1 + rnd() * 0.1)),
        averagePower: Math.round(workSum / t),
        heartRate: Math.round(100 + 65 * (1 - Math.exp(-t / 240)) + (scenario === "intervals" ? (Math.floor(t / 60) % 2 === 0 ? 6 : -4) : 0)),
        totalCalories: Math.round(cal),
        strokeCount: Math.floor(strokeAcc),
        dragFactor: 118,
        workoutState: 1,
      };
    },
    snapshot: () => ({ ...last }),
  };
}
