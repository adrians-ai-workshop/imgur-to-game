// test.js - headless integrity tests for the route (no three.js needed).
import { buildTrack, SEGMENTS, EXITS } from "./src/track.js";

const out = [];
let failures = 0;
function check(name, cond, info = "") {
  out.push(`${cond ? "PASS" : "FAIL"}  ${name}${info ? "  [" + info + "]" : ""}`);
  if (!cond) failures++;
}

const t = buildTrack();

check("sample count", t.N > 9000, `N=${t.N}`);
check("length in 23-27 km", t.length > 23000 && t.length < 27000, `${(t.length / 1000).toFixed(2)} km`);
check("segments built", t.segMeta.length === SEGMENTS.length);
check("start line at approach end", Math.abs(t.startS - 650) < 2, `startS=${t.startS.toFixed(1)}`);

let finite = true;
for (let i = 0; i < t.N; i += 37) {
  if (!Number.isFinite(t.px[i]) || !Number.isFinite(t.py[i]) || !Number.isFinite(t.pz[i]) || !Number.isFinite(t.curv[i])) {
    finite = false;
    break;
  }
}
check("samples finite", finite);

// Lap closure: the end must meet the start exactly.
{
  const a = t.sampleAt(t.length - 0.01, {});
  const b = t.sampleAt(0, {});
  const gap = Math.hypot(a.x - b.x, a.z - b.z);
  check("lap closes", gap < 0.5, `gap=${gap.toFixed(4)} m`);
  const dot = a.tx * b.tx + a.tz * b.tz;
  check("heading continuous at line", Math.abs(dot - 1) < 1e-4, `dot=${dot.toFixed(6)}`);
}

// Howard Frankland: one perfectly straight, level, collinear span.
{
  const hfIdx = [];
  for (let i = 0; i < t.N; i++) {
    if (t.segMeta[t.segIdx[i]].id === "howard-frankland") hfIdx.push(i);
  }
  check("HF has samples", hfIdx.length > 1000, `n=${hfIdx.length}`);
  const i0 = hfIdx[0], i1 = hfIdx[hfIdx.length - 1];
  const ax = t.px[i0], az = t.pz[i0];
  const abx = t.px[i1] - ax, abz = t.pz[i1] - az;
  const abLen = Math.hypot(abx, abz);
  let maxDev = 0, yMin = 1e9, yMax = -1e9;
  for (const i of hfIdx) {
    const d = Math.abs((t.px[i] - ax) * abz - (t.pz[i] - az) * abx) / abLen;
    if (d > maxDev) maxDev = d;
    if (t.py[i] < yMin) yMin = t.py[i];
    if (t.py[i] > yMax) yMax = t.py[i];
  }
  check("HF centreline collinear with its endpoints", maxDev < 0.75, `maxDev=${maxDev.toFixed(3)} m`);
  check("HF level", Math.abs(yMax - yMin) < 0.01, `y=${yMin.toFixed(3)}..${yMax.toFixed(3)}`);
  let maxTurn = 0;
  // Skip the boundary samples: their central differences reach into the
  // neighbouring arc by construction. The interior must be perfectly straight.
  for (let k = 2; k < hfIdx.length - 2; k++) {
    const i = hfIdx[k], j = hfIdx[k - 1];
    const dot = t.tx[i] * t.tx[j] + t.tz[i] * t.tz[j];
    const ang = Math.acos(Math.min(1, Math.max(-1, dot)));
    if (ang > maxTurn) maxTurn = ang;
  }
  check("HF tangent constant (no drift force)", maxTurn < 0.0005, `max=${(maxTurn * 180 / Math.PI).toFixed(5)} deg`);
}

// Sunshine Skyway height profile.
{
  let yMax = -1e9, yMinClimb = 1e9;
  for (let i = 0; i < t.N; i++) {
    const id = t.segMeta[t.segIdx[i]].id;
    if (id === "skyway-climb" || id === "skyway-desc") {
      if (t.py[i] > yMax) yMax = t.py[i];
      if (id === "skyway-climb" && t.py[i] < yMinClimb) yMinClimb = t.py[i];
    }
  }
  check("Skyway crest near 64 m", Math.abs(yMax - 64) < 0.6, `max=${yMax.toFixed(2)}`);
  check("Skyway base near 9 m", yMinClimb > 8.5 && yMinClimb < 9.5, `min=${yMinClimb.toFixed(2)}`);
  const climb = t.segRange("skyway-climb");
  const gradeAvg = (64 - 9) / climb.len;
  check("Skyway average grade <= 6%", gradeAvg <= 0.06, `${(gradeAvg * 100).toFixed(2)}%`);
}

// Exits resolve to real anchors.
{
  let ok = true;
  for (const e of t.exits) {
    if (!(e.s >= 0 && e.s < t.length) || !Number.isFinite(e.x) || !Number.isFinite(e.z)) ok = false;
  }
  check("exits resolve", ok, `${t.exits.length} exits`);
  const routeExits = t.exits.filter((e) => e.kind === "route" && e.dest.startsWith("I-"));
  check("three interstate race transitions signed", routeExits.length === 3, routeExits.map((e) => e.num).join(","));
}

// Wrap-around sampling behaves.
{
  const a = t.sampleAt(-1, {});
  const b = t.sampleAt(t.length - 1, {});
  check("negative s wraps", Math.hypot(a.x - b.x, a.z - b.z) < 1e-3);
}

// Handedness: the rendered world is right-handed (+y up, +z north), so the
// driver's right must be (-tz, tx) and designed turns must curve correctly.
{
  const s0 = t.sampleAt(t.startS + 5, {});
  check("start straight faces +z (north)", s0.tz > 0.99 && Math.abs(s0.tx) < 0.02,
    `t=(${s0.tx.toFixed(3)},${s0.tz.toFixed(3)})`);
  check("right vector points to the driver's right (-x when facing +z)",
    s0.rx < -0.98 && Math.abs(s0.rz) < 0.02, `r=(${s0.rx.toFixed(3)},${s0.rz.toFixed(3)})`);
  const tr = t.segRange("stpete-turn"); // designed 75-deg RIGHT arc
  const midR = t.sampleAt((tr.s0 + tr.s1) / 2, {});
  check("designed right arc has negative rendered curvature", midR.curv < 0, `k=${midR.curv.toFixed(6)}`);
  const jl = t.segRange("junction"); // designed 30-deg LEFT arc
  const midL = t.sampleAt((jl.s0 + jl.s1) / 2, {});
  check("designed left arc has positive rendered curvature", midL.curv > 0, `k=${midL.curv.toFixed(6)}`);
  // A right turn must move the car toward -x when heading north at the start.
  const r = t.sampleAt(t.startS + 5, {});
  check("lateral offset right = screen right", r.x + r.rx < r.x, "rx<0 at start");
}

document.getElementById("out").textContent =
  out.join("\n") + `\n\n${failures ? failures + " FAILURES" : "ALL TESTS PASSED"}`;
document.title = failures ? "FAIL" : "PASS";
window.__TBR_TEST_DONE = true;