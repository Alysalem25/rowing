import db from "@/lib/db";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";

export async function PATCH(req, { params }) {
  const { id } = await params;
  const b = await req.json();
  const cur = db.prepare("SELECT * FROM workouts WHERE id = ?").get(id);
  if (!cur) return NextResponse.json({ error: "مش موجود" }, { status: 404 });
  db.prepare("UPDATE workouts SET title = ?, note = ?, done = ?, day = ? WHERE id = ?").run(
    b.title ?? cur.title,
    b.note ?? cur.note,
    b.done == null ? cur.done : b.done ? 1 : 0,
    b.day ?? cur.day,
    id
  );
  const row = db.prepare("SELECT * FROM workouts WHERE id = ?").get(id);
  return NextResponse.json({ ...row, done: !!row.done });
}

export async function DELETE(_req, { params }) {
  const { id } = await params;
  db.prepare("DELETE FROM workouts WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
