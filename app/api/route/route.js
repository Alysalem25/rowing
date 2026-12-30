// Tiny pass-through to the public Valhalla routing server, so the browser never hits CORS limits.
// It only ever receives two coordinates, never any workout data.
export const dynamic = "force-dynamic";

export async function POST(req) {
  const body = await req.text();
  if (body.length > 2000) return new Response("Too large", { status: 413 });
  try {
    const r = await fetch("https://valhalla1.openstreetmap.de/route", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "stroke-log personal rowing app" },
      body,
    });
    return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return new Response("Routing server unreachable", { status: 502 });
  }
}
