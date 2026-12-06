const K = { w: "sl_workouts", m: "sl_measurements" };

const read = (k) => {
  try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const nextId = (arr) => arr.reduce((m, r) => Math.max(m, r.id), 0) + 1;

export const workouts = {
  async list(week) {
    return read(K.w).filter((r) => r.week_start === week).sort((a, b) => a.day - b.day || a.id - b.id);
  },
  async add({ week_start, day, title, note = "" }) {
    const all = read(K.w);
    const row = { id: nextId(all), week_start, day: Number(day), title: title.trim(), note, done: false };
    write(K.w, [...all, row]);
    return row;
  },
  async update(id, body) {
    write(K.w, read(K.w).map((r) => (r.id === id ? { ...r, ...body } : r)));
  },
  async remove(id) {
    write(K.w, read(K.w).filter((r) => r.id !== id));
  },
};

export const measurements = {
  async list() {
    return read(K.m).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  },
  async add(data) {
    const all = read(K.m);
    const row = { id: nextId(all), ...data };
    write(K.m, [...all, row]);
    return row;
  },
  async remove(id) {
    write(K.m, read(K.m).filter((r) => r.id !== id));
  },
};

// Backup helpers
export function exportData() {
  const blob = new Blob([JSON.stringify({ workouts: read(K.w), measurements: read(K.m) }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "stroke-log-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function importData(file) {
  const d = JSON.parse(await file.text());
  if (!Array.isArray(d.workouts) || !Array.isArray(d.measurements)) throw new Error("Invalid backup file");
  write(K.w, d.workouts);
  write(K.m, d.measurements);
}