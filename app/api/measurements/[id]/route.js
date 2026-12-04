import db from "@/lib/db";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";

export async function DELETE(_req, { params }) {
  const { id } = await params;
  db.prepare("DELETE FROM measurements WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
