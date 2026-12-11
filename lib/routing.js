import { decodePolyline } from "./geo";

// Walking route from the public Valhalla server run by FOSSGIS (OpenStreetMap data).
// Please keep usage light: routes are cached locally and requested once per route.
export async function fetchWalkingRoute(from, to, signal) {
  const res = await fetch("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      locations: [{ lat: from[0], lon: from[1] }, { lat: to[0], lon: to[1] }],
      costing: "pedestrian",
      directions_options: { units: "kilometers" },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Routing service answered ${res.status}`);
  const json = await res.json();
  const legs = json?.trip?.legs;
  if (!legs?.length) throw new Error("No route found");
  return legs.flatMap((l) => decodePolyline(l.shape, 6));
}
