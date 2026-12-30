"use client";
import "leaflet/dist/leaflet.css";
import "./focus.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { angleLerp, buildRoute, covered, pointAt } from "@/lib/geo";
import { fetchRoute } from "@/lib/routing";
import { idbGet, idbSet } from "@/lib/kv";
import { createSimulator, SCENARIOS } from "@/lib/pm5/simulator";
import { hms, mmss } from "@/lib/pm5/analysis";
import { parseTime } from "@/lib/utils";

// Approximate landmark coordinates; the routing service snaps them to the nearest road.
const PRESETS = [
  { id: "qaitbay-library", name: "Qaitbay Citadel → Bibliotheca Alexandrina", from: [31.2138, 29.8854], to: [31.2089, 29.9092] },
  { id: "library-stanley", name: "Bibliotheca Alexandrina → Stanley Bridge", from: [31.2089, 29.9092], to: [31.2335, 29.9485] },
  { id: "qaitbay-stanley", name: "Qaitbay Citadel → Stanley Bridge", from: [31.2138, 29.8854], to: [31.2335, 29.9485] },
  { id: "stanley-montaza", name: "Stanley Bridge → Montaza Palace", from: [31.2335, 29.9485], to: [31.2896, 30.0156] },
];
// CARTO now needs a free API key (carto.com/basemaps/apikey). Put it in NEXT_PUBLIC_CARTO_KEY.
// Without a key, "dark" falls back to plain OpenStreetMap tiles darkened with a CSS filter. No key needed.
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_KEY;
const TILES = {
  dark: CARTO_KEY
    ? { url: `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${CARTO_KEY}`, attr: "© OpenStreetMap contributors © CARTO", filter: false }
    : { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attr: "© OpenStreetMap contributors", filter: true },
  sat: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr: "Tiles © Esri", filter: false },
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

export default function FocusMode({ latestRef, status, onConnect, plan, onClose }) {
  const connected = status === "connected";
  const mapEl = useRef(null);
  const map = useRef(null), Lf = useRef(null), boat = useRef(null);
  const glow = useRef(null), routeLine = useRef(null), doneGlow = useRef(null), doneLine = useRef(null), cpLayer = useRef(null), pins = useRef(null), tile = useRef(null);
  const routeRef = useRef(null), dataRef = useRef(null), disp = useRef(0), head = useRef(0);
  const follow = useRef(true), doneRef = useRef(false), lastCp = useRef(0), customStep = useRef(0), customPts = useRef([]);
  const sim = useRef(createSimulator()), simOn = useRef(false), speedX = useRef(5);
  const connectedRef = useRef(connected), modeRef = useRef("auto"), planRef = useRef(plan), fitRef = useRef(true);

  const [hud, setHud] = useState({ t: 0, dist: 0, pace: 0, spm: 0, power: null, hr: null, src: "sim" });
  const [sheet, setSheet] = useState(false);
  const [mode, setMode] = useState("auto");
  const [style, setStyle] = useState("dark");
  const [fit, setFit] = useState(true);
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [routeInfo, setRouteInfo] = useState({ state: "loading", length: 0, note: "" });
  const [simRunning, setSimRunning] = useState(false);
  const [speed, setSpeed] = useState(5);
  const [scenario, setScenario] = useState("steady");
  const [simPace, setSimPace] = useState("2:05");
  const [toast, setToast] = useState("");
  const [following, setFollowing] = useState(true);
  const [msg, setMsg] = useState("");
  const [mapErr, setMapErr] = useState("");

  useEffect(() => { connectedRef.current = connected; }, [connected]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { speedX.current = speed; }, [speed]);
  useEffect(() => { planRef.current = plan; }, [plan]);
  useEffect(() => { fitRef.current = fit; }, [fit]);

  const say = useCallback((text, ms = 3500) => { setToast(text); setTimeout(() => setToast((t) => (t === text ? "" : t)), ms); }, []);

  // The distance the whole route stands for: the workout distance if "fit" is on, else the route length.
  const goalOf = () => {
    const r = routeRef.current, p = planRef.current;
    return fitRef.current && p?.mode === "distance" && p.total > 0 ? p.total : r?.length || 0;
  };

  // ---- checkpoint markers (positions follow the goal, so they match erg metres) ----
  const drawMarkers = useCallback(() => {
    const L = Lf.current, r = routeRef.current;
    if (!L || !map.current || !r) return;
    cpLayer.current?.remove();
    const goal = goalOf(), scale = goal > 0 ? r.length / goal : 1, step = goal > 12000 ? 1000 : 500;
    cpLayer.current = L.layerGroup().addTo(map.current);
    for (let d = step; d < goal - 1; d += step) {
      const p = pointAt(r, d * scale);
      L.circleMarker([p.lat, p.lon], { radius: 5, color: "#ffc233", weight: 2, fillOpacity: 1, fillColor: "#061a2e" }).bindTooltip(`${d / 1000} km`).addTo(cpLayer.current);
    }
  }, []);
  useEffect(() => { drawMarkers(); }, [fit, plan?.total, plan?.mode, routeInfo.length, drawMarkers]);

  // ---- route loading (cached in IndexedDB; one request per route) ----
  const loadRoute = useCallback(async (from, to) => {
    const L = Lf.current;
    setRouteInfo({ state: "loading", length: 0, note: "" });
    const key = `route:${from.map((n) => n.toFixed(4))}:${to.map((n) => n.toFixed(4))}`;
    let hit = await idbGet(key), fallback = false, note;
    if (hit?.coords) note = `${hit.source} · saved on this device`;
    else {
      try { hit = await fetchRoute(from, to); idbSet(key, hit); note = hit.source; }
      catch (e) { hit = { coords: [from, to] }; fallback = true; note = `No routing service reachable (${e.message}). Showing a straight line.`; }
    }
    const r = buildRoute(hit.coords);
    routeRef.current = r; disp.current = 0; lastCp.current = 0; doneRef.current = false;
    if (L && map.current) {
      [glow, routeLine, doneGlow, doneLine, pins].forEach((x) => x.current?.remove());
      const dash = fallback ? "8 8" : null;
      glow.current = L.polyline(r.coords, { color: "#2dd4bf", weight: 16, opacity: 0.16, lineCap: "round", interactive: false }).addTo(map.current);
      routeLine.current = L.polyline(r.coords, { color: "#9fc3d6", weight: 5, opacity: 0.9, dashArray: dash, lineCap: "round", interactive: false }).addTo(map.current);
      doneGlow.current = L.polyline([r.coords[0]], { color: "#ff5a1f", weight: 16, opacity: 0.28, lineCap: "round", interactive: false }).addTo(map.current);
      doneLine.current = L.polyline([r.coords[0]], { color: "#ff5a1f", weight: 6, lineCap: "round", interactive: false }).addTo(map.current);
      pins.current = L.layerGroup([
        L.circleMarker(r.coords[0], { radius: 9, color: "#fff", weight: 3, fillColor: "#2dd4bf", fillOpacity: 1 }).bindTooltip("Start", { permanent: true, direction: "top", className: "pin-tip" }),
        L.circleMarker(r.coords[r.coords.length - 1], { radius: 9, color: "#fff", weight: 3, fillColor: "#ff5a1f", fillOpacity: 1 }).bindTooltip("Finish 🏁", { permanent: true, direction: "top", className: "pin-tip" }),
      ]).addTo(map.current);
      map.current.fitBounds(routeLine.current.getBounds(), { padding: [50, 50] });
      boat.current?.setLatLng(r.coords[0]);
    }
    setRouteInfo({ state: fallback ? "fallback" : "ready", length: r.length, note });
  }, []);

  // ---- base map tiles (re-created when the style changes) ----
  const tileStats = useRef({ bad: 0, good: 0 });
  const applyTiles = useCallback((key) => {
    const L = Lf.current, m = map.current;
    if (!L || !m) return;
    tile.current?.remove();
    const t = TILES[key];
    tileStats.current = { bad: 0, good: 0 };
    const layer = L.tileLayer(t.url, { attribution: t.attr, maxZoom: 19, className: t.filter ? "tiles-dark" : "" }).addTo(m);
    layer.bringToBack();
    layer.on("tileerror", () => { const s = tileStats.current; s.bad++; if (s.bad >= 4 && !s.good) setMapErr("Map tiles are not loading. Check your internet connection, or try the other map style in the menu."); });
    layer.on("tileload", () => { tileStats.current.good++; setMapErr(""); });
    tile.current = layer;
  }, []);

  // ---- map setup ----
  useEffect(() => {
    let dead = false, ro;
    (async () => {
      let L;
      try { L = (await import("leaflet")).default; } catch (e) { if (!dead) setMapErr("The map library could not load: " + (e.message || e)); return; }
      if (dead || !mapEl.current) return;
      Lf.current = L;
      try {
      const m = L.map(mapEl.current, { zoomControl: false, attributionControl: true, zoomSnap: 0.5 });
      map.current = m;
      m.attributionControl.setPosition("bottomleft");
      m.setView([31.2138, 29.8854], 15);
      applyTiles("dark");
      boat.current = L.marker([31.2138, 29.8854], { icon: L.divIcon({ className: "boat-wrap", html: BOAT, iconSize: [44, 44], iconAnchor: [22, 22] }), zIndexOffset: 1000, interactive: false }).addTo(m);
      m.on("dragstart", () => { follow.current = false; setFollowing(false); });
      m.on("click", (e) => {
        if (!customStep.current) return;
        customPts.current[customStep.current - 1] = [e.latlng.lat, e.latlng.lng];
        if (customStep.current === 1) { customStep.current = 2; say("Now tap the destination", 4000); }
        else { customStep.current = 0; loadRoute(customPts.current[0], customPts.current[1]); }
      });
      ro = new ResizeObserver(() => m.invalidateSize());
      ro.observe(mapEl.current);
      loadRoute(PRESETS[0].from, PRESETS[0].to);
      } catch (e) { setMapErr("The map could not start: " + (e.message || e)); }
    })();
    return () => { dead = true; ro?.disconnect(); map.current?.remove(); map.current = null; };
  }, [loadRoute, say, applyTiles]);

  // ---- tile style ----
  useEffect(() => { applyTiles(style); }, [style, applyTiles]);

  // ---- data tick (10 Hz): PM5 when connected and sending, else test data ----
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

      const goal = goalOf();
      if (goal > 0) {
        const step = goal > 12000 ? 1000 : 500, cp = Math.floor(d.dist / step);
        if (cp < lastCp.current) lastCp.current = cp;
        if (cp > lastCp.current && d.dist < goal) { lastCp.current = cp; say(`📍 ${(cp * step) / 1000} km${d.pace > 0 ? " · " + mmss(d.pace) + " /500m" : ""}`); }
        if (d.dist >= goal && !doneRef.current) { doneRef.current = true; say("🏁 Finished!", 6000); }
        if (d.dist < goal - 50) doneRef.current = false;
      }
      if (++n % 3 === 0) {
        setHud({ t: d.t, dist: d.dist, pace: d.pace, spm: d.spm, power: d.power, hr: d.hr, src });
        const r = routeRef.current;
        if (r && doneLine.current) { const c = covered(r, disp.current); doneLine.current.setLatLngs(c); doneGlow.current?.setLatLngs(c); }
        const ring = boat.current?.getElement()?.querySelector(".boat-ring");
        if (ring && d.spm > 0) ring.style.animationDuration = 60 / d.spm + "s"; // the boat pulses once per stroke
      }
    }, 100);
    return () => clearInterval(id);
  }, [latestRef, say]);

  // ---- smooth boat movement (every frame, no network) ----
  useEffect(() => {
    let raf, last = performance.now(), lastPan = 0;
    const loop = (now) => {
      const dt = Math.min(0.2, (now - last) / 1000); last = now;
      const d = dataRef.current, r = routeRef.current;
      if (d && r && boat.current && map.current) {
        const goal = goalOf(), scale = goal > 0 ? r.length / goal : 1;
        const speedMs = d.pace > 0 ? 500 / d.pace : 0;
        const age = Math.min(1.5, (performance.now() - d.at) / 1000);
        const target = Math.min(r.length, (d.dist + (d.live ? speedMs * age : 0)) * scale);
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

  // ---- screen stays on ----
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
  const fullscreen = async () => { try { await document.documentElement.requestFullscreen(); setMsg(""); } catch { setMsg("Full screen is not available here."); } };
  const lockOrientation = async (o) => {
    try {
      if (o === "auto") screen.orientation.unlock();
      else { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); await screen.orientation.lock(o); }
      setMsg("");
    } catch { setMsg("Orientation lock isn't supported here. Just rotate your phone: the layout adapts."); }
  };
  const close = () => { try { document.fullscreenElement && document.exitFullscreen(); screen.orientation?.unlock?.(); } catch {} onClose(); };

  const goal = goalOf();
  const fitActive = fit && plan?.mode === "distance" && plan.total > 0;
  const pct = goal > 0 ? Math.min(100, (hud.dist / goal) * 100) : 0;
  const left = goal > 0 ? Math.max(0, goal - hud.dist) : 0;
  const paceDelta = plan?.targetPace && hud.pace > 0 ? hud.pace - plan.targetPace : null;
  const showStart = hud.src === "sim" && !simRunning && hud.dist === 0;
  const beat = hud.spm > 0 ? 60 / hud.spm + "s" : "2.5s";

  return (
    <div className="focus" style={{ position: "fixed", inset: 0, zIndex: 100, background: "#04121f" }}>
      <div ref={mapEl} className="focus-map" style={{ position: "absolute", inset: 0, zIndex: 0 }} />
      {mapErr && <div className="focus-note">{mapErr}</div>}

      <div className="hud">
        <div className="hud-card tl"><small>Distance</small><b>{Math.round(hud.dist)}<i> m</i></b><span>{goal ? `${Math.round(left)} m to go` : ""}</span></div>
        <div className={"hud-card tr" + (paceDelta != null ? (Math.abs(paceDelta) <= 2 ? " ok" : Math.abs(paceDelta) <= 5 ? " warn" : " bad") : "")}>
          <small>Pace /500m</small><b>{hud.pace > 0 ? mmss(hud.pace) : "--:--"}</b>
          <span>{paceDelta != null ? `${paceDelta < 0 ? "▲" : "▼"} ${Math.abs(paceDelta).toFixed(1)}s vs ${mmss(plan.targetPace)}` : hud.power != null ? `${hud.power} W` : ""}</span>
        </div>
        <div className="hud-card bl"><small>Time</small><b>{hms(hud.t)}</b><span>{hud.hr ? `❤ ${hud.hr} bpm` : hud.power != null ? `${hud.power} W` : ""}</span></div>
        <div className="hud-card br" style={{ "--beat": beat }}>
          <small><em className="beat" />Stroke rate</small><b>{hud.spm || "--"}</b><span>spm{plan?.targetSpm ? ` · target ${plan.targetSpm}` : ""}</span>
        </div>
        <div className="hud-bar"><i style={{ width: pct + "%" }} /><em>{pct.toFixed(0)}% · {hud.src === "sim" ? "TEST DATA" : "● PM5 LIVE"}</em></div>
      </div>

      <div className="focus-top">
        <button onClick={() => setSheet((s) => !s)} aria-label="Menu">☰</button>
        {!following && <button onClick={recenter} aria-label="Follow boat">🎯</button>}
        <button onClick={close} aria-label="Close">✕</button>
      </div>

      {!connected && (
        <button className="focus-connect" disabled={status === "connecting"} onClick={onConnect}>
          {status === "connecting" ? "Connecting…" : "📡 Connect PM5"}
        </button>
      )}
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
          <p className="hint">{connected ? "PM5 connected. Auto shows your real data as soon as the PM5 sends it." : "Not connected. Auto shows test data until you connect the PM5."}</p>

          <h4>Route</h4>
          <select value={presetId} onChange={(e) => pickPreset(e.target.value)}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="custom">Custom: tap the map…</option>
          </select>
          <button className="ghost" onClick={useMyLocation}>📍 Start from my location</button>
          <label className="check-row">
            <input type="checkbox" checked={fit} onChange={(e) => setFit(e.target.checked)} />
            Fit the route to my workout distance{fitActive ? ` (${plan.total} m)` : ""}
          </label>
          <p className="hint">
            {routeInfo.state === "loading" ? "Finding the route…" : `Route: ${(routeInfo.length / 1000).toFixed(2)} km. ${routeInfo.note}`}
            {fit && !fitActive ? " Set a distance workout and the boat reaches the finish exactly when you do." : ""}
          </p>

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

          <h4>Map</h4>
          <div className="seg">
            <button className={style === "dark" ? "on" : ""} onClick={() => setStyle("dark")}>Dark</button>
            <button className={style === "sat" ? "on" : ""} onClick={() => setStyle("sat")}>Satellite</button>
          </div>
          <p className="hint">{CARTO_KEY ? "Dark style: CARTO (with your key)." : "Dark style: OpenStreetMap, darkened. Add a free CARTO key for the original dark map."}</p>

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
