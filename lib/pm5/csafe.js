// Minimal CSAFE writer for the Concept2 PM5 over Bluetooth (control service).
// Command codes verified against the open-source ErgometerJS driver (Apache-2.0).
export const CONTROL_SERVICE = "ce060020-43e5-11e4-916c-0800200c9a66";
export const TX_CHAR = "ce060021-43e5-11e4-916c-0800200c9a66"; // app -> PM5
export const RX_CHAR = "ce060022-43e5-11e4-916c-0800200c9a66"; // PM5 -> app

const START = 0xf1, STOP = 0xf2, STUFF = 0xf3, SETPMCFG = 0x76;

export const WORKOUT_TYPE = { fixedDistanceNoSplits: 2, fixedDistanceSplits: 3, fixedTimeNoSplits: 4, fixedTimeSplits: 5 };
export const DURATION = { time: 0x00, distance: 0x80 };
export const SCREEN = { workout: 1 };
export const SCREEN_VALUE = { prepareToRow: 1, terminate: 2 };

const be32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const sub = (id, data) => [id, data.length, ...data];

// PM5 proprietary "set configuration" sub-commands
export const pm = {
  workoutType: (t) => sub(0x01, [t]),
  duration: (type, value) => sub(0x03, [type, ...be32(value)]),
  split: (type, value) => sub(0x05, [type, ...be32(value)]),
  targetPace: (centiseconds) => sub(0x06, be32(centiseconds)),
  screen: (screenType, value) => sub(0x13, [screenType, value]),
  configure: (programming = true) => sub(0x14, [programming ? 1 : 0]),
};

// Wrap one or more sub-commands in a SETPMCFG command and build a frame
export function setPmFrame(...subs) {
  const body = subs.flat();
  return frame([SETPMCFG, body.length, ...body]);
}

// CSAFE frame: F1 | contents | checksum(XOR of contents) | F2, with F0..F3 byte-stuffing
export function frame(contents) {
  let chk = 0;
  for (const b of contents) chk ^= b;
  const out = [START];
  for (const b of [...contents, chk]) {
    if (b >= 0xf0 && b <= 0xf3) out.push(STUFF, b - 0xf0);
    else out.push(b);
  }
  out.push(STOP);
  return Uint8Array.from(out);
}

export const chunk = (bytes, size = 20) => {
  const parts = [];
  for (let i = 0; i < bytes.length; i += size) parts.push(bytes.slice(i, i + size));
  return parts;
};
export const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(" ");

const PREV = ["accepted", "rejected", "bad frame", "not ready"];
const STATE = { 0: "error", 1: "ready", 2: "idle", 3: "have id", 5: "in use", 6: "paused", 7: "finished", 8: "manual", 9: "offline" };
export function parseReply(bytes) {
  const a = [...bytes];
  const s = a.indexOf(START), e = a.lastIndexOf(STOP);
  if (s < 0 || e < 0 || e <= s) return null;
  const c = [];
  for (let i = s + 1; i < e; i++) c.push(a[i] === STUFF ? 0xf0 + a[++i] : a[i]);
  const chk = c.pop();
  const status = c[0];
  return {
    checksumOk: c.reduce((x, y) => x ^ y, 0) === chk,
    prev: PREV[(status >> 4) & 3],
    state: STATE[status & 15] ?? `state ${status & 15}`,
  };
}

// plan: { mode: "distance" | "time", total (m or s), split (m or s, 0 = none), targetPace (s/500m, optional), sendPace }
export function buildWorkoutFrames(plan) {
  const isDist = plan.mode === "distance";
  const durType = isDist ? DURATION.distance : DURATION.time;
  const unit = isDist ? 1 : 100; // time is sent in 1/100 s
  const hasSplit = plan.split > 0;
  const type = isDist
    ? (hasSplit ? WORKOUT_TYPE.fixedDistanceSplits : WORKOUT_TYPE.fixedDistanceNoSplits)
    : (hasSplit ? WORKOUT_TYPE.fixedTimeSplits : WORKOUT_TYPE.fixedTimeNoSplits);
  const frames = [setPmFrame(pm.workoutType(type), pm.duration(durType, Math.round(plan.total * unit)))];
  const tail = [];
  if (hasSplit) tail.push(pm.split(durType, Math.round(plan.split * unit)));
  if (plan.sendPace && plan.targetPace > 0) tail.push(pm.targetPace(Math.round(plan.targetPace * 100)));
  tail.push(pm.configure(true), pm.screen(SCREEN.workout, SCREEN_VALUE.prepareToRow));
  frames.push(setPmFrame(...tail));
  return frames;
}
export const endWorkoutFrames = () => [setPmFrame(pm.screen(SCREEN.workout, SCREEN_VALUE.terminate))];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Writes frames to the PM5 (20-byte packets) and collects its replies.
// `monitor` is the connected PM5 (Bluetooth) object from lib/pm5/ble.js.
export async function sendFrames(monitor, frames, log = () => {}) {
  const tx = await monitor._getCharacteristic({ id: TX_CHAR, service: { id: CONTROL_SERVICE } });
  const rx = await monitor._getCharacteristic({ id: RX_CHAR, service: { id: CONTROL_SERVICE } });
  let buf = [];
  const onRx = (e) => buf.push(...new Uint8Array(e.target.value.buffer));
  rx.addEventListener("characteristicvaluechanged", onRx);
  await rx.startNotifications();
  const results = [];
  try {
    for (const f of frames) {
      buf = [];
      log(`→ ${hex(f)}`);
      for (const part of chunk(f)) await tx.writeValue(part);
      for (let i = 0; i < 30 && !buf.includes(STOP); i++) await sleep(50); // wait up to 1.5 s
      const reply = buf.length ? parseReply(buf) : null;
      log(buf.length ? `← ${hex(buf)}${reply ? `  (${reply.prev}, PM5 ${reply.state})` : ""}` : "← no reply");
      results.push(reply);
      await sleep(150);
    }
  } finally {
    rx.removeEventListener("characteristicvaluechanged", onRx);
    try { await rx.stopNotifications(); } catch {}
  }
  return results;
}
