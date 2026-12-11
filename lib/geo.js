// Route geometry: all distances are real great-circle metres (haversine).
const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function haversine(a, b) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearing(a, b) {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

// coords: [[lat, lon], ...] -> route with cumulative distance table
export function buildRoute(coords) {
  const pts = coords.filter((c, i) => i === 0 || c[0] !== coords[i - 1][0] || c[1] !== coords[i - 1][1]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine(pts[i - 1], pts[i]));
  return { coords: pts, cum, length: cum[cum.length - 1] || 0 };
}

// Position and heading after travelling `d` metres along the route.
export function pointAt(route, d) {
  const { coords, cum, length } = route;
  const x = Math.max(0, Math.min(length, d));
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= x) lo = mid; else hi = mid; }
  const a = coords[lo], b = coords[Math.min(lo + 1, coords.length - 1)];
  const seg = cum[Math.min(lo + 1, cum.length - 1)] - cum[lo];
  const f = seg > 0 ? (x - cum[lo]) / seg : 0;
  return { lat: a[0] + (b[0] - a[0]) * f, lon: a[1] + (b[1] - a[1]) * f, bearing: bearing(a, b), index: lo };
}

// Route portion already covered (for drawing the progress line)
export function covered(route, d) {
  const p = pointAt(route, d);
  return [...route.coords.slice(0, p.index + 1), [p.lat, p.lon]];
}

// Shortest-way angle smoothing (degrees)
export function angleLerp(from, to, k) {
  const diff = ((to - from + 540) % 360) - 180;
  return (from + diff * k + 360) % 360;
}

// Decodes an encoded polyline (Valhalla uses precision 6, Google uses 5)
export function decodePolyline(str, precision = 6) {
  const factor = 10 ** precision;
  const out = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, byte;
      do { byte = str.charCodeAt(i++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lon += delta;
    }
    out.push([lat / factor, lon / factor]);
  }
  return out;
}
