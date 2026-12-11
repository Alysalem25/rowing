"use client";
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { angleLerp, buildRoute, covered, pointAt } from "@/lib/geo";
import { fetchWalkingRoute } from "@/lib/routing";
import { idbGet, idbSet } from "@/lib/kv";
import { createSimulator, SCENARIOS } from "@/lib/pm5/simulator";
import { hms, mmss } from "@/lib/pm5/analysis";
import { parseTime } from "@/lib/utils";

// Approximate landmark coordinates; the routing service snaps them to the nearest walkable road.
const PRESETS = [
  { id: "qaitbay-library", name: "Qaitbay Citadel → Bibliotheca Alexandrina", from: [31.2138, 29.8854], to: [31.2089, 29.9092] },
  { id: "library-stanley", name: "Bibliotheca Alexandrina → Stanley Bridge", from: [31.2089, 29.9092], to: [31.2335, 29.9485] },
  { id: "qaitbay-stanley", name: "Qaitbay Citadel → Stanley Bridge", from: [31.2138, 29.8854], to: [31.2335, 29.9485] },
  { id: "stanley-montaza", name: "Stanley Bridge → Montaza Palace", from: [31.2335, 29.9485], to: [31.2896, 30.0156] },
];
const TILES = {
  dark: { url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", attr: "© OpenStreetMap contributors © CARTO", sub: "abcd" },
  sat: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr: "Tiles © Esri", sub: "" },
};
const BOAT = `<div class="boat"><svg viewBox="0 0 44 44" width="44" height="44"><circle cx="22" cy="22" r="20" class="boat-ring"/><path d="M22 4C27 14 27 30 22 41C17 30 17 14 22 4Z" fill="#ff5a1f" stroke="#fff" stroke-width="2"/><path d="M8 19H36" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg></div>`;

const normalize = (L) => ({
  t: L.elapsedTime ?? L.workTime ?? 0,
  dist: L.distance ?? L.workDistance ?? 0,
  pace: L.currentPace ?? L.pace ?? 0,
  spm: L.strokeRate ?? L.cadence ?? 0,
  power: L.strokePower ?? L.power ?? null,
  hr: L.heartRate > 0 && L.heartRate < 255 ? L.heartRate : null,
});

export default function FocusMode({ latestRef, connected, plan, onClose }) {
  const mapEl = useRef(null);
  const map = useRef(null), Lf = useRef(null), boat = useRef(null);
  const routeLine = useRef(null), doneLine = useRef(null), cpLayer = useRef(null), pins = useRef(null), tile = useRef(null);
  const routeRef = useRef(null), dataRef = useRef(null), disp = useRef(0), head = useRef(0);
  const follow = useRef(true), doneRef = useRef(false), lastCp = useRef(0), customStep = useRef(0), customPts = useRef([]);
  const sim = useRef(createSimulator()), simOn = useRef(false), speedX = useRef(5);
  const connectedRef = useRef(connected), modeRef = useRef("auto");

  const [hud, setHud] = useState({ t: 0, dist: 0, pace: 0, spm: 0, power: null, hr: null, src: "sim" });
  const [sheet, setSheet] = useState(false);
  const [mode, setMode] = useState("auto");
  const [style, setStyle] = useState("dark");
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [routeInfo, setRouteInfo] = useState({ state: "loading", length: 0, note: "" });
  const [simRunning, setSimRunning] = useState(false);
  const [speed, setSpeed] = useState(5);
  const [scenario, setScenario] = useState("steady");
  const [simPace, setSimPace] = useState("2:05");
  const [toast, setToast] = useState("");
  const [following, setFollowing] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => { connectedRef.current = connected; }, [connected]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { speedX.current = speed; }, [speed]);

  const say = useCallback((text, ms = 3500) => { setToast(text); setTimeout(() => setToast((t) => (t === text ? "" : t)), ms); }, []);

  // ---- route loading (cached in IndexedDB, one request per route) ----
  const loadRoute = useCallback(async (from, to) => {
    const L = Lf.current;
    setRouteInfo({ state: "loading", length: 0, note: "" });
    const key = `route:${from.map((n) => n.toFixed(4))}:${to.map((n) => n.toFixed(4))}`;
    let coords = await idbGet(key), note = "", fallback = false;
    if (!coords) {
      try { coords = await fetchWalkingRoute(from, to); idbSet(key, coords); }
      catch (e) { coords = [from, to]; fallback = true; note = `Routing unavailable (${e.message}). Showing a straight line.`; }
    } else note = "Loaded from the local cache.";
    const r = buildRoute(coords);
    routeRef.current = r; disp.current = 0; lastCp.current = 0;
    if (L && map.current) {
      routeLine.current?.remove(); doneLine.current?.remove(); cpLayer.current?.remove(); pins.current?.remove();
      routeLine.current = L.polyline(r.coords, { color: "#86a9bf", weight: 5, opacity: 0.7, dashArray: fallback ? "8 8" : null }).addTo(map.current);
      doneLine.current = L.polyline([r.coords[0]], { color: "#ff5a1f", weight: 6 }).addTo(map.current);
      const step = r.length > 12000 ? 1000 : 500;
      cpLayer.current = L.layerGroup().addTo(map.current);
      for (let d = step; d < r.length; d += step)
        { const p = pointAt(r, d); L.circleMarker([p.lat, p.lon], { radius: 4, color: "#ffc233", weight: 2, fillOpacity: 1, fillColor: "#061a2e" }).bindTooltip(`${d / 1000} km`).addTo(cpLayer.current); }
      pins.current = L.layerGroup([
        L.circleMarker(r.coords[0], { radius: 8, color: "#fff", fillColor: "#2dd4bf", fillOpacity: 1 }),
        L.circleMarker(r.coords[r.coords.length - 1], { radius: 8, color: "#fff", fillColor: "#ff5a1f", fillOpacity: 1 }).bindTooltip("Finish", { permanent: true, direction: "top" }),
      ]).addTo(map.current);
      map.current.fitBounds(routeLine.current.getBounds(), { padding: [40, 40] });
      boat.current?.setLatLng(r.coords[0]);
    }
    setRouteInfo({ state: fallback ? "fallback" : "ready", length: r.length, note });
  }, []);

  // ---- map setup ----
  useEffect(() => {
    let dead = false, ro;
    (async () => {
      const L = (await import("leaflet")).default;
      if (dead || !mapEl.current) return;
      Lf.current = L;
      const m = L.map(mapEl.current, { zoomControl: false, attributionControl: true, zoomSnap: 0.5 });
      map.current = m;
      m.attributionControl.setPosition("bottomleft");
      tile.current = L.tileLayer(TILES.dark.url, { attribution: TILES.dark.attr, subdomains: TILES.dark.sub || "abc", maxZoom: 19 }).addTo(m);
      m.setView([31.2138, 29.8854], 15);
      boat.current = L.marker([31.2138, 29.8854], { icon: L.divIcon({ className: "boat-wrap", html: BOAT, iconSize: [44, 44], iconAnchor: [22, 22] }), zIndexOffset: 1000, interactive: false }).addTo(m);
      m.on("dragstart", () => { follow.current = false; setFollowing(false); });
      m.on("click", (e) => {
        if (!customStep.current) return;
        const pt = [e.latlng.lat, e.latlng.lng];
        customPts.current[customStep.current - 1] = pt;
        if (customStep.current === 1) { customStep.current = 2; say("Now tap the destination", 4000); }
        else { customStep.current = 0; loadRoute(customPts.current[0], customPts.current[1]); }
      });
      ro = new ResizeObserver(() => m.invalidateSize());
      ro.observe(mapEl.current);
      const p = PRESETS[0];
      loadRoute(p.from, p.to);
    })();
    return () => { dead = true; ro?.disconnect(); map.current?.remove(); map.current = null; };
  }, [loadRoute, say]);

  // ---- tile style ----
  useEffect(() => {
    if (!tile.current || !map.current) return;
    const t = TILES[style];
    tile.current.setUrl(t.url);
    tile.current.options.subdomains = t.sub || "abc";
    map.current.attributionControl.removeAttribution(TILES.dark.attr).removeAttribution(TILES.sat.attr).addAttribution(t.attr);
  }, [style]);

  // ---- data tick (10 Hz) ----
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      const now = performance.now();
      const live = latestRef.current;
      const hasPm5 = connectedRef.current && (live.distance != null || live.workDistance != null);
      const src = modeRef.current === "auto" ? (hasPm5 ? "pm5" : "sim") : modeRef.current;
      let d;
      if (src === "sim") {
        if (simOn.current) sim.current.step(0.1 * speedX.current);
        d = { ...normalize(sim.current.snapshot()), at: now, live: false };
      } else {
        const nd = normalize(live), prev = dataRef.current;
        d = { ...nd, at: prev && prev.src === "pm5" && prev.dist === nd.dist ? prev.at : now, live: true };
      }
      d.src = src;
      dataRef.current = d;

      const r = routeRef.current;
      if (r) {
        const step = r.length > 12000 ? 1000 : 500;
        const cp = Math.floor(d.dist / step);
        if (cp < lastCp.current) lastCp.current = cp;
        if (cp > lastCp.current && d.dist < r.length) { lastCp.current = cp; say(`📍 ${(cp * step) / 1000} km · ${d.pace > 0 ? mmss(d.pace) + " /500m" : ""}`); }
        if (d.dist >= r.length && r.length > 0 && !doneRef.current) { doneRef.current = true; say("🏁 Route complete!", 6000); }
        if (d.dist < r.length - 50) doneRef.current = false;
      }
      if (++n % 3 === 0) {
        setHud({ t: d.t, dist: d.dist, pace: d.pace, spm: d.spm, power: d.power, hr: d.hr, src });
        if (r && doneLine.current) doneLine.current.setLatLngs(covered(r, disp.current));
      }
    }, 100);
    return () => clearInterval(id);
  }, [latestRef, say]);

  // ---- smooth boat movement (every animation frame, no network) ----
  useEffect(() => {
    let raf, last = performance.now(), lastPan = 0;
    const loop = (now) => {
      const dt = Math.min(0.2, (now - last) / 1000); last = now;
      const d = dataRef.current, r = routeRef.current;
      if (d && r && boat.current && map.current) {
        const speedMs = d.pace > 0 ? 500 / d.pace : 0;
        const age = Math.min(1.5, (performance.now() - d.at) / 1000);
        const target = Math.min(r.length, d.dist + (d.live ? speedMs * age : 0));
        if (Math.abs(target - disp.current) > 30) disp.current = target;
        else disp.current += (target - disp.current) * (1 - Math.exp(-dt * 6));
        const p = pointAt(r, disp.current);
        boat.current.setLatLng([p.lat, p.lon]);
        head.current = angleLerp(head.current, p.bearing, 1 - Math.exp(-dt * 4));
        const el = boat.current.getElement()?.firstChild;
        if (el) el.style.transform = `rotate(${head.current}deg)`;
        if (follow.current && now - lastPan > 100) { map.current.setView([p.lat, p.lon], map.current.getZoom(), { animate: false }); lastPan = now; }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- keep the screen on while focus mode is open ----
  useEffect(() => {
    let lock;
    navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);

  // ---- controls ----
  const resetSim = (opts = {}) => {
    const pace = parseTime(opts.pace ?? simPace) || 125;
    sim.current = createSimulator({ scenario: opts.scenario ?? scenario, pace });
    disp.current = 0; lastCp.current = 0; doneRef.current = false;
  };
  const startSim = () => { simOn.current = true; setSimRunning(true); };
  const pauseSim = () => { simOn.current = false; setSimRunning(false); };
  const pickPreset = (id) => {
    setPresetId(id);
    if (id === "custom") { customStep.current = 1; customPts.current = []; setSheet(false); say("Tap the map for the start point", 4500); return; }
    const p = PRESETS.find((x) => x.id === id);
    loadRoute(p.from, p.to);
  };
  const useMyLocation = () => {
    if (!navigator.geolocation) return setMsg("Location is not available on this device.");
    navigator.geolocation.getCurrentPosition(
      (pos) => { customPts.current = [[pos.coords.latitude, pos.coords.longitude]]; customStep.current = 2; setPresetId("custom"); setSheet(false); say("Start set to your location. Tap the destination", 5000); },
      () => setMsg("Location permission denied. Pick the start on the map instead."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };
  const recenter = () => { follow.current = true; setFollowing(true); };
  const fullscreen = async () => {
    try { await document.documentElement.requestFullscreen(); setMsg(""); } catch { setMsg("Full screen is not available here."); }
  };
  const lockOrientation = async (o) => {
    try {
      if (o === "auto") screen.orientation.unlock();
      else { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); await screen.orientation.lock(o); }
      setMsg("");
    } catch { setMsg("Orientation lock isn't supported here. Just rotate your phone: the layout adapts."); }
  };
  const close = () => { try { document.fullscreenElement && document.exitFullscreen(); screen.orientation?.unlock?.(); } catch {} onClose(); };

  const r = routeRef.current;
  const len = routeInfo.length;
  const pct = len > 0 ? Math.min(100, (hud.dist / len) * 100) : 0;
  const left = len > 0 ? Math.max(0, len - hud.dist) : 0;
  const paceDelta = plan?.targetPace && hud.pace > 0 ? hud.pace - plan.targetPace : null;
  const showStart = hud.src === "sim" && !simRunning && hud.dist === 0;

  return (
    <div className="focus">
      <div ref={mapEl} className="focus-map" />

      <div className="hud">
        <div className="hud-card tl"><small>Distance</small><b>{hud.dist >= 1000 ? (hud.dist / 1000).toFixed(2) : Math.round(hud.dist)}<i>{hud.dist >= 1000 ? " km" : " m"}</i></b><span>{len ? `${Math.round(left)} m to go` : ""}</span></div>
        <div className={"hud-card tr" + (paceDelta != null ? (Math.abs(paceDelta) <= 2 ? " ok" : Math.abs(paceDelta) <= 5 ? " warn" : " bad") : "")}>
          <small>Pace /500m</small><b>{hud.pace > 0 ? mmss(hud.pace) : "--:--"}</b>
          <span>{plan?.targetPace ? `target ${mmss(plan.targetPace)}` : hud.power != null ? `${hud.power} W` : ""}</span>
        </div>
        <div className="hud-card bl"><small>Time</small><b>{hms(hud.t)}</b><span>{hud.hr ? `❤ ${hud.hr}` : ""}</span></div>
        <div className="hud-card br"><small>Stroke rate</small><b>{hud.spm || "--"}</b><span>spm{plan?.targetSpm ? ` · target ${plan.targetSpm}` : ""}</span></div>
        <div className="hud-bar"><i style={{ width: pct + "%" }} /><em>{pct.toFixed(0)}% · {hud.src === "sim" ? "TEST DATA" : "PM5 LIVE"}</em></div>
      </div>

      <div className="focus-top">
        <button onClick={() => setSheet((s) => !s)} aria-label="Menu">☰</button>
        {!following && <button onClick={recenter} aria-label="Follow boat">🎯</button>}
        <button onClick={close} aria-label="Close">✕</button>
      </div>

      {toast && <div className="focus-toast">{toast}</div>}
      {showStart && <button className="focus-start" onClick={() => { resetSim(); startSim(); }}>▶ Start test</button>}

      {sheet && (
        <div className="sheet">
          <h3>Focus mode</h3>

          <h4>Data source</h4>
          <div className="seg">
            {[["auto", "Auto"], ["pm5", "PM5"], ["sim", "Test data"]].map(([k, l]) => (
              <button key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{l}</button>
            ))}
          </div>
          <p className="hint">Auto uses the PM5 when it is connected and sending data, otherwise the test data.</p>

          <h4>Test data</h4>
          <div className="seg">
            <button onClick={simRunning ? pauseSim : startSim}>{simRunning ? "⏸ Pause" : "▶ Start"}</button>
            <button onClick={() => { pauseSim(); resetSim(); }}>↺ Reset</button>
          </div>
          <div className="seg">
            {[1, 5, 20, 60].map((s) => <button key={s} className={speed === s ? "on" : ""} onClick={() => setSpeed(s)}>×{s}</button>)}
          </div>
          <label>Scenario
            <select value={scenario} onChange={(e) => { setScenario(e.target.value); resetSim({ scenario: e.target.value }); }}>
              {Object.entries(SCENARIOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Test pace /500m
            <input value={simPace} onChange={(e) => setSimPace(e.target.value)} onBlur={() => resetSim()} />
          </label>
          <p className="hint">×1 is real time. ×60 finishes a 6 km route in about 25 seconds.</p>

          <h4>Route</h4>
          <select value={presetId} onChange={(e) => pickPreset(e.target.value)}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="custom">Custom: tap the map…</option>
          </select>
          <button className="ghost" onClick={useMyLocation}>📍 Start from my location</button>
          <p className="hint">
            {routeInfo.state === "loading" ? "Finding the route…" : `Route length: ${(routeInfo.length / 1000).toFixed(2)} km${routeInfo.state === "fallback" ? " (straight line)" : ""}. ${routeInfo.note}`}
          </p>

          <h4>Map</h4>
          <div className="seg">
            <button className={style === "dark" ? "on" : ""} onClick={() => setStyle("dark")}>Dark</button>
            <button className={style === "sat" ? "on" : ""} onClick={() => setStyle("sat")}>Satellite</button>
          </div>

          <h4>Screen</h4>
          <div className="seg">
            <button onClick={fullscreen}>⛶ Full screen</button>
            <button onClick={() => lockOrientation("portrait")}>Portrait</button>
            <button onClick={() => lockOrientation("landscape")}>Landscape</button>
            <button onClick={() => lockOrientation("auto")}>Auto</button>
          </div>
          {msg && <p className="err">{msg}</p>}
          <button className="btn wide" onClick={() => setSheet(false)}>Done</button>
        </div>
      )}
    </div>
  );
}
