"use client";
import { useEffect, useRef, useState } from "react";
import { PM5 } from "@/lib/pm5/ble";
import { PM5HID } from "@/lib/pm5/hid";
import { pm5fields, pm5printables } from "@/lib/pm5/fields";
import { measurements } from "@/lib/store";
import { calcPace, fmtPace, fmtTime, toKey } from "@/lib/utils";

const BLE_GROUPS = {
  0x31: "General status",
  0x32: "Additional status",
  0x33: "Additional status 2",
  0x35: "Stroke data",
  0x36: "Additional stroke data",
  0x37: "Split / interval",
  0x38: "Additional split / interval",
  0x39: "End of workout",
  0x3a: "End of workout (additional)",
  0x3b: "Heart-rate belt",
  0x3c: "End of workout (additional 2)",
};
const HID_GROUPS = { workout: "Workout (USB)", stroke: "Stroke (USB)" };

function show(key, v, erg) {
  const f = pm5fields[key];
  if (!f) return String(v);
  try {
    return f.printable(v, erg);
  } catch {
    return String(v);
  }
}
const rawText = (v) =>
  typeof v === "number" && !Number.isInteger(v) ? v.toFixed(3) : String(v);

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function toCsv(rows) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v) =>
    v == null
      ? ""
      : /[",\n]/.test(String(v))
        ? `"${String(v).replace(/"/g, '""')}"`
        : String(v);
  return [
    cols.join(","),
    ...rows.map((r) => cols.map((c) => esc(r[c])).join(",")),
  ].join("\n");
}

function buildSession(L) {
  const distM = L.distance ?? L.workDistance;
  const t = L.elapsedTime ?? L.workTime;
  if (!distM || !t) return null;
  const bike = [192, 193, 194, 207].includes(L.ergMachineType);
  const type = bike ? "bike" : "rowing";
  const km = +(distM / 1000).toFixed(2);
  const time_sec = Math.round(t);
  return {
    type,
    date: toKey(new Date()),
    distance: km,
    time_sec,
    pace: calcPace(type, km, time_sec),
    watts: L.averagePower ?? L.splitAveragePower ?? null,
    note: "From PM5",
  };
}

export default function ErgLive() {
  const [status, setStatus] = useState("idle"); // idle | connecting | connected
  const [kind, setKind] = useState(null);
  const [info, setInfo] = useState({});
  const [error, setError] = useState("");
  const [, setTick] = useState(0);
  const [saved, setSaved] = useState(false);
  const mon = useRef(null);
  const groups = useRef({});
  const latest = useRef({});
  const rec = useRef([]);
  const dirty = useRef(false);
  const autoSaved = useRef(false);

  // re-render at most 4x/second, however fast the erg sends data
  useEffect(() => {
    const id = setInterval(() => {
      if (dirty.current) {
        dirty.current = false;
        setTick((n) => n + 1);
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  // keep the screen on while connected
  useEffect(() => {
    if (status !== "connected" || !navigator.wakeLock) return;
    let lock;
    navigator.wakeLock
      .request("screen")
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, [status]);

  useEffect(
    () => () => {
      try {
        mon.current?.connected() && mon.current.disconnect();
      } catch {}
    },
    [],
  );

  function onData(e) {
    const grp =
      e.type === "multiplexed-information"
        ? (BLE_GROUPS[e.raw?.getUint8(0)] ?? "Other")
        : (HID_GROUPS[e.type] ?? e.type);
    groups.current[grp] = { ...groups.current[grp], ...e.data };
    Object.assign(latest.current, e.data);
    if (rec.current.length < 100000)
      rec.current.push({
        time: new Date().toISOString(),
        group: grp,
        ...e.data,
      });
    dirty.current = true;
    const ws = e.data.workoutState;
    if ((ws === 10 || ws === 11 || ws === 12) && !autoSaved.current) {
      const s = buildSession(latest.current);
      if (s) {
        autoSaved.current = true;
        measurements.add(s).then(() => setSaved(true));
      }
    }
    if ((ws === 0 || ws === 1) && autoSaved.current) {
      autoSaved.current = false; // a new workout started, allow saving again
      setSaved(false);
    }
  }

  async function connect(which) {
    setError("");
    setSaved(false);
    if (which === "ble" && !navigator.bluetooth)
      return setError(
        "Web Bluetooth isn't available in this browser. Use Chrome or Edge on Android, Windows, macOS or Linux. (iPhone Safari doesn't support it. Try the Bluefy app.)",
      );
    if (which === "hid" && !navigator.hid)
      return setError(
        "Web HID (USB) isn't available here. Use Chrome or Edge on a desktop computer.",
      );
    try {
      mon.current?.connected() && mon.current.disconnect();
    } catch {}
    groups.current = {};
    latest.current = {};
    rec.current = [];
    const Klass = which === "ble" ? PM5 : PM5HID;
    const m = new Klass();
    mon.current = m;
    setKind(which);
    m.addEventListener("connecting", () => setStatus("connecting"));
    m.addEventListener("connected", (e) => {
      setInfo(e.data || {});
      setStatus("connected");
      for (const t of Klass.MESSAGE_EVENTS)
        Promise.resolve(m.addEventListener(t, onData)).catch((err) =>
          setError("Could not subscribe to data: " + err.message),
        );
    });
    m.addEventListener("disconnected", () => setStatus("idle"));
    try {
      await m.connect();
      if (!m.connected()) setStatus("idle");
    } catch (err) {
      setStatus("idle");
      if (err.name !== "NotFoundError") setError(err.message || String(err));
    }
  }

  function disconnect() {
    try {
      mon.current?.disconnect();
    } catch {}
  }

  const L = latest.current;
  const erg = L.ergMachineType;
  const t = L.elapsedTime ?? L.workTime;
  const tiles = [
    { label: "Time", v: t != null ? fmtTime(Math.floor(t)) : null, big: true },
    {
      label: "Distance",
      v:
        (L.distance ?? L.workDistance) != null
          ? Math.round(L.distance ?? L.workDistance) + " m"
          : null,
      big: true,
    },
    {
      label: "Pace",
      v:
        (L.currentPace ?? L.pace) != null
          ? pm5printables.pace(L.currentPace ?? L.pace, erg)
          : null,
      big: true,
    },
    {
      label: "Power",
      v:
        (L.strokePower ?? L.power) != null
          ? Math.round(L.strokePower ?? L.power) + " W"
          : null,
      big: true,
    },
    {
      label: "Stroke rate",
      v:
        (L.strokeRate ?? L.cadence) != null
          ? (L.strokeRate ?? L.cadence) + " spm"
          : null,
    },
    {
      label: "Heart rate",
      v: L.heartRate != null ? pm5printables.heartRate(L.heartRate) : null,
    },
    {
      label: "Avg pace",
      v: L.averagePace != null ? pm5printables.pace(L.averagePace, erg) : null,
    },
    {
      label: "Avg power",
      v: L.averagePower != null ? L.averagePower + " W" : null,
    },
    {
      label: "Calories",
      v:
        (L.totalCalories ?? L.calories) != null
          ? (L.totalCalories ?? L.calories) + " cal"
          : null,
    },
    { label: "Drag factor", v: L.dragFactor ?? null },
    { label: "Stroke count", v: L.strokeCount ?? null },
    {
      label: "Stroke state",
      v:
        L.strokeState != null ? pm5printables.strokeState(L.strokeState) : null,
    },
    {
      label: "Workout state",
      v:
        L.workoutState != null
          ? pm5printables.workoutState(L.workoutState)
          : null,
    },
  ];
  const session = buildSession(L);

  async function saveSession() {
    await measurements.add(session);
    setSaved(true);
  }

  return (
    <div className="narrow">
      <header className="pagehead">
        <h1>PM5 Live</h1>
        <p>Connect your Concept2 monitor and see every number it sends.</p>
      </header>

      <section className="panel">
        <div className="erg-status">
          <span
            className={
              "pill " +
              (status === "connected"
                ? "on"
                : status === "connecting"
                  ? "busy"
                  : "")
            }
          >
            {status === "connected"
              ? `Connected · ${kind === "ble" ? "Bluetooth" : "USB"}`
              : status === "connecting"
                ? "Connecting…"
                : "Not connected"}
          </span>
          {status === "idle" && (
            <>
              <button className="btn" onClick={() => connect("ble")}>
                📡 Connect Bluetooth
              </button>
              <button className="ghost" onClick={() => connect("hid")}>
                🔌 Connect USB
              </button>
            </>
          )}
          {status === "connected" && (
            <button className="ghost" onClick={disconnect}>
              Disconnect
            </button>
          )}
        </div>
        {error && <p className="err">{error}</p>}
        {status === "connected" && Object.keys(info).length > 0 && (
          <p className="erg-info">
            {Object.entries(info)
              .map(([k, v]) => `${k}: ${v}`)
              .join("  ·  ")}
          </p>
        )}
        {status === "idle" && (
          <p className="erg-help">
            On the PM5 go to <b>More Options → Turn Wireless ON</b>, then tap
            Connect Bluetooth and pick your PM5 (named “PM5 …”). Only one device
            can be connected to the PM5 at a time, so close other apps that use
            it. USB works on desktop Chrome/Edge only.
          </p>
        )}
      </section>

      {status === "connected" && (
        <>
          <div className="erg-tiles">
            {tiles.map((x) => (
              <div key={x.label} className={"tile" + (x.big ? " big" : "")}>
                <small>{x.label}</small>
                <b>{x.v ?? "—"}</b>
              </div>
            ))}
          </div>

          <div className="erg-actions">
            <button
              className="btn"
              disabled={!session || saved}
              onClick={saveSession}
            >
              {saved ? "Saved ✓" : "Save to Sessions"}
            </button>
            <button
              className="ghost"
              onClick={() =>
                download("pm5-data.csv", toCsv(rec.current), "text/csv")
              }
            >
              ⬇ CSV
            </button>
            <button
              className="ghost"
              onClick={() =>
                download(
                  "pm5-data.json",
                  JSON.stringify(rec.current),
                  "application/json",
                )
              }
            >
              ⬇ JSON
            </button>
            <button
              className="ghost"
              onClick={() => {
                rec.current = [];
              }}
            >
              Clear recording
            </button>
          </div>
          {session && (
            <p className="erg-help">
              Will save: {session.distance} km · {fmtTime(session.time_sec)} ·{" "}
              {fmtPace(session.type, session.pace)}
              {session.watts != null ? ` · ${session.watts} W` : ""}
            </p>
          )}
        </>
      )}

      {Object.keys(groups.current).length > 0 && (
        <>
          <h2 className="erg-h">All data</h2>
          {Object.entries(groups.current).map(([name, data]) => (
            <section key={name} className="group">
              <h3>{name}</h3>
              <table>
                <tbody>
                  {Object.entries(data).map(([k, v]) => (
                    <tr key={k}>
                      <td>{pm5fields[k]?.label ?? k}</td>
                      <td>{show(k, v, erg)}</td>
                      <td>{rawText(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
