export const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export const TYPES = {
  rowing: { label: "Rowing", icon: "🚣", paceLabel: "Avg pace /500m", paceHint: "2:05" },
  bike: { label: "Bike", icon: "🚴", paceLabel: "Avg speed (km/h)", paceHint: "28.5" },
  run: { label: "Run", icon: "🏃", paceLabel: "Avg pace /km", paceHint: "5:30" },
};

export const QUOTES = [
  "Every stroke gets you closer.",
  "Pain is temporary. Pride is forever.",
  "You don't have to be fastest. Just don't stop.",
  "Today's session is tomorrow's result.",
  "Water carves stone through persistence, not force.",
  "Your body can. Convince your mind.",
  "Keep going. The last 500m decide everything.",
  "Big watts are built one stroke at a time.",
];

const pad = (n) => String(n).padStart(2, "0");
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Week starts on Saturday
export function weekStartOf(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return addDays(d, -((d.getDay() + 1) % 7));
}

export const fmtShort = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const fmtLong = (k) => fromKey(k).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// "1:05:30" | "32:10" | "45" (minutes) -> seconds
export function parseTime(s) {
  if (s === "" || s == null) return null;
  const parts = String(s).trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 1) return Math.round(parts[0] * 60);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}
export function fmtTime(sec) {
  if (sec == null) return "—";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
export function fmtPace(type, v) {
  if (v == null) return "—";
  return type === "bike" ? `${(+v).toFixed(1)} km/h` : `${fmtTime(v)} ${type === "rowing" ? "/500m" : "/km"}`;
}
// Auto-calculate pace when left empty
export function calcPace(type, distanceKm, timeSec) {
  if (!distanceKm || !timeSec) return null;
  if (type === "rowing") return Math.round(timeSec / (distanceKm * 2));
  if (type === "run") return Math.round(timeSec / distanceKm);
  return +((distanceKm / timeSec) * 3600).toFixed(1);
}
export function parsePace(type, s) {
  if (s === "" || s == null) return null;
  return type === "bike" ? Number(s) : parseTime(s);
}
