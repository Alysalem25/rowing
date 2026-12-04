import path from "path";

// قاعدة البيانات ملف محلي اسمه data.db جوه فولدر المشروع
const g = globalThis;
if (!g.__rowingDb) {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite"); // مدمج في Node، مفيش تثبيت
  const db = new DatabaseSync(path.join(process.cwd(), "data.db"));
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_start TEXT NOT NULL,
      day INTEGER NOT NULL,
      title TEXT NOT NULL,
      note TEXT DEFAULT '',
      done INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_workouts_week ON workouts(week_start);
    CREATE TABLE IF NOT EXISTS measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,          -- rowing | bike | run
      date TEXT NOT NULL,
      distance REAL,               -- كم
      time_sec INTEGER,            -- الوقت بالثواني
      pace REAL,                   -- rowing: ث/500م ، run: ث/كم ، bike: كم/س
      watts REAL,
      note TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  g.__rowingDb = db;
}
export default g.__rowingDb;
