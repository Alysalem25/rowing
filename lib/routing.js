import { decodePolyline } from "./geo";

const VALHALLA = "https://valhalla1.openstreetmap.de/route";
const valhallaBody = (from, to) => JSON.stringify({
  locations: [{ lat: from[0], lon: from[1] }, { lat: to[0], lon: to[1] }],
  costing: "pedestrian",
  directions_options: { units: "kilometers" },
});

async function valhalla(url, from, to, signal) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: valhallaBody(from, to), signal });
  if (!res.ok) throw new Error(`${res.status}`);
  const legs = (await res.json())?.trip?.legs;
  if (!legs?.length) throw new Error("no route");
  return legs.flatMap((l) => decodePolyline(l.shape, 6));
}

async function osrm(from, to, signal) {
  const url = `https://router.project-osrm.org/route/v1/foot/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${res.status}`);
  const coords = (await res.json())?.routes?.[0]?.geometry?.coordinates;
  if (!coords?.length) throw new Error("no route");
  return coords.map(([lon, lat]) => [lat, lon]);
}

// Tries, in order: walking route (direct) -> walking route (through our own /api/route, no browser limits)
// -> road route from the public OSRM demo server. Throws if all fail.
export async function fetchRoute(from, to, signal) {
  const errors = [];
  const attempts = [
    ["Walking route · OpenStreetMap / Valhalla", () => valhalla(VALHALLA, from, to, signal)],
    ["Walking route · OpenStreetMap / Valhalla", () => valhalla("/api/route", from, to, signal)],
    ["Road route · OpenStreetMap / OSRM demo", () => osrm(from, to, signal)],
  ];
  for (const [source, run] of attempts) {
    try { return { coords: await run(), source }; } catch (e) { errors.push(`${source.split("·")[1].trim()}: ${e.message}`); }
  }
  throw new Error(errors.join(" | "));
}
