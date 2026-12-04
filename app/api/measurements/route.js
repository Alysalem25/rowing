import db from "@/lib/db";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";

export async function GET(req) {
  const type = new URL(req.url).searchParams.get("type");
  const rows = type
    ? db.prepare("SELECT * FROM measurements WHERE type = ? ORDER BY date DESC, id DESC").all(type)
    : db.prepare("SELECT * FROM measurements ORDER BY date DESC, id DESC").all();
  return NextResponse.json(rows);
}

export async function POST(req) {
  const b = await req.json();
  if (!["rowing", "bike", "run"].includes(b.type) || !b.date)
    return NextResponse.json({ error: "النوع والتاريخ مطلوبين" }, { status: 400 });
  const info = db
    .prepare("INSERT INTO measurements (type, date, distance, time_sec, pace, watts, note) VALUES (?,?,?,?,?,?,?)")
    .run(b.type, b.date, b.distance ?? null, b.time_sec ?? null, b.pace ?? null, b.watts ?? null, b.note ?? "");
  const row = db.prepare("SELECT * FROM measurements WHERE id = ?").get(info.lastInsertRowid);
  return NextResponse.json(row, { status: 201 });
}
