import db from "@/lib/db";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";

export async function GET(req) {
  const week = new URL(req.url).searchParams.get("week");
  if (!week) return NextResponse.json({ error: "week مطلوب" }, { status: 400 });
  const rows = db.prepare("SELECT * FROM workouts WHERE week_start = ? ORDER BY day, id").all(week);
  return NextResponse.json(rows.map((r) => ({ ...r, done: !!r.done })));
}

export async function POST(req) {
  const { week_start, day, title, note = "" } = await req.json();
  if (!week_start || day == null || !title?.trim())
    return NextResponse.json({ error: "اكتب اسم التمرينة واختار اليوم" }, { status: 400 });
  const info = db
    .prepare("INSERT INTO workouts (week_start, day, title, note) VALUES (?, ?, ?, ?)")
    .run(week_start, Number(day), title.trim(), note);
  const row = db.prepare("SELECT * FROM workouts WHERE id = ?").get(info.lastInsertRowid);
  return NextResponse.json({ ...row, done: !!row.done }, { status: 201 });
}
