// track.js - route definition for TAMPA BAY RALLY // TURBO.
// Pure math module (no three.js) so it can be unit-tested headlessly.
// World axes: +x = east, +y = up, +z = north.
// Heading convention: 0 deg = north (+z), positive = right (east).
//
// The loop is built with a "turtle" of tangent straights and circular arcs.
// Because every arc is exactly tangent to its straights and the Howard
// Frankland crossing is a single straight segment, its centreline is
// mathematically collinear (no procedural bends, sway or steering force).

const DEG = Math.PI / 180;

// Route segments, in racing order. One continuous clockwise lap.
// y0/y1 are deck elevations in metres, eased with a smoothstep inside each
// segment so grade is continuous at the joins.
export const SEGMENTS = [
  { id: "approach-s",       kind: "S", len: 650,  y0: 5,    y1: 9,    land: false, district: "Manatee Coast",           road: "I-275 N" },
  { id: "skyway-climb",     kind: "S", len: 1150, y0: 9,    y1: 64,   land: false, district: "Sunshine Skyway",         road: "I-275 N" },
  { id: "skyway-desc",      kind: "S", len: 1150, y0: 64,   y1: 7,    land: false, district: "Sunshine Skyway",         road: "I-275 N" },
  { id: "landfall",         kind: "S", len: 350,  y0: 7,    y1: 3,    land: true,  district: "St. Petersburg",          road: "I-275 N" },
  { id: "stpete",           kind: "S", len: 1100, y0: 3,    y1: 3,    land: true,  district: "St. Petersburg",          road: "I-275 N" },
  { id: "stpete-turn",      kind: "A", deg: 75,   r: 430,   y0: 3,    y1: 3,    land: true,  district: "St. Petersburg",          road: "I-275 N" },
  { id: "hf-approach",      kind: "S", len: 200,  y0: 3,    y1: 8,    land: false, district: "Howard Frankland Bridge", road: "I-275 N" },
  { id: "howard-frankland", kind: "S", len: 3200, y0: 8,    y1: 8,    land: false, district: "Howard Frankland Bridge", road: "I-275 N" },
  { id: "westshore",        kind: "A", deg: 55,   r: 520,   y0: 8,    y1: 4,    land: true,  district: "Westshore",             road: "I-275 N" },
  { id: "downtown",         kind: "S", len: 950,  y0: 4,    y1: 3,    land: true,  district: "Downtown Tampa",          road: "I-275 N" },
  { id: "junction",         kind: "A", deg: -30,  r: 600,   y0: 3,    y1: 3,    land: true,  district: "Malfunction Junction",  road: "I-4 E" },
  { id: "i4-ybor",          kind: "S", len: 1500, y0: 3,    y1: 2,    land: true,  district: "Ybor City",               road: "I-4 E" },
  { id: "i75-split",        kind: "A", deg: 70,   r: 500,   y0: 2,    y1: 2,    land: true,  district: "I-75 Split",            road: "I-75 S" },
  { id: "i75-south",        kind: "S", len: 4300, y0: 2,    y1: 1.5,  land: true,  district: "Brandon - Riverview",     road: "I-75 S" },
  { id: "exit-228",         kind: "A", deg: 95,   r: 450,   y0: 1.5,  y1: 2,    land: true,  district: "Manatee County",           road: "I-275 N" },
  { id: "manatee-return",   kind: "S", len: 6610, y0: 2,    y1: 2.5,  land: true,  district: "Manatee Return",          road: "I-275 N" },
  { id: "return-turn",      kind: "A", deg: 95,   r: 450,   y0: 2.5,  y1: 5,    land: true,  district: "Skyway Approach",           road: "I-275 N" },
  { id: "final-approach",   kind: "S", len: 768,  y0: 5,    y1: 5,    land: true,  district: "Skyway Approach",           road: "I-275 N" },
];

// Start/finish line sits at the end of the first (approach) segment,
// on the south base of the Sunshine Skyway facing north.
export const START_SEGMENT = "approach-s";
// Off-course exits and interchange ramps. `at` is the fraction along the
// segment. side: L/R (or S=straight-through) relative to travel. kind:
//  - "blocked": visible diverging ramp, gore, cones and striped barricade
//  - "route":   the race line itself (signed, never barricaded)
// Sign tables follow the FDOT directional checklists in the design brief.
export const EXITS = [
  // I-275 N through St. Petersburg
  { seg: "stpete", at: 0.04, side: "R", num: "16",  dest: "Skyway Lane", kind: "blocked" },
  { seg: "stpete", at: 0.16, side: "R", num: "17",  dest: "US 19 / Bayway / Gulf Beaches", kind: "blocked" },
  { seg: "stpete", at: 0.28, side: "L", num: "18",  dest: "26th Ave S", kind: "blocked" },
  { seg: "stpete", at: 0.40, side: "R", num: "20",  dest: "31st St S", kind: "blocked" },
  { seg: "stpete", at: 0.54, side: "R", num: "22",  dest: "I-175 / Tropicana Field", kind: "blocked", major: true },
  { seg: "stpete", at: 0.65, side: "L", num: "23",  dest: "I-375 / The Pier", kind: "blocked" },
  { seg: "stpete", at: 0.75, side: "R", num: "24",  dest: "22nd Ave N", kind: "blocked" },
  { seg: "stpete", at: 0.84, side: "L", num: "25",  dest: "38th Ave N", kind: "blocked" },
  { seg: "stpete", at: 0.92, side: "R", num: "26A", dest: "54th Ave N", kind: "blocked" },
  { seg: "stpete-turn", at: 0.45, side: "R", num: "26B", dest: "54th Ave N", kind: "blocked" },
  { seg: "stpete-turn", at: 0.9, side: "L", num: "28", dest: "Gandy Blvd", kind: "blocked" },
  { seg: "downtown", at: 0.06, side: "L", num: "30", dest: "Roosevelt / Gateway", kind: "blocked" },
  { seg: "downtown", at: 0.20, side: "R", num: "39", dest: "TPA / Clearwater", kind: "blocked", major: true },
  { seg: "downtown", at: 0.36, side: "R", num: "40B", dest: "Lois Ave", kind: "blocked" },
  { seg: "downtown", at: 0.52, side: "L", num: "41A", dest: "Dale Mabry Hwy", kind: "blocked" },
  { seg: "downtown", at: 0.68, side: "R", num: "42", dest: "Armenia / Howard Ave", kind: "blocked" },
  { seg: "downtown", at: 0.84, side: "L", num: "44", dest: "Downtown Tampa", kind: "blocked" },
  // Malfunction Junction - Exit 45B onto I-4 EAST is the race line.
  { seg: "junction", at: 0.1, side: "L", num: "", dest: "I-275 North / Ocala", kind: "blocked", major: true },
  { seg: "junction", at: 0.5, side: "R", num: "45B", dest: "I-4 East / Orlando", kind: "route", major: true },
  // I-4 E through Ybor and the fairgrounds
  { seg: "i4-ybor", at: 0.12, side: "L", num: "1",  dest: "Ybor City", kind: "blocked" },
  { seg: "i4-ybor", at: 0.36, side: "R", num: "2",  dest: "Selmon Expressway", kind: "blocked" },
  { seg: "i4-ybor", at: 0.58, side: "L", num: "3",  dest: "US 41", kind: "blocked" },
  { seg: "i4-ybor", at: 0.76, side: "R", num: "5",  dest: "MLK Jr Boulevard", kind: "blocked" },
  { seg: "i4-ybor", at: 0.90, side: "L", num: "6",  dest: "Orient Road", kind: "blocked" },
  { seg: "i4-ybor", at: 0.985, side: "R", num: "7", dest: "US 301", kind: "blocked" },
  // Exit 9 split: I-75 SOUTH is the race line.
  { seg: "i75-split", at: 0.05, side: "L", num: "", dest: "I-75 North / Ocala", kind: "blocked", major: true },
  { seg: "i75-split", at: 0.5, side: "R", num: "9", dest: "I-75 South / Naples", kind: "route", major: true },
  // I-75 S toward the Manatee return
  { seg: "i75-south", at: 0.06, side: "L", num: "260", dest: "MLK Jr Blvd", kind: "blocked" },
  { seg: "i75-south", at: 0.17, side: "R", num: "257", dest: "Brandon Blvd", kind: "blocked" },
  { seg: "i75-south", at: 0.29, side: "L", num: "256", dest: "Selmon Expressway", kind: "blocked" },
  { seg: "i75-south", at: 0.41, side: "R", num: "254", dest: "US 301", kind: "blocked" },
  { seg: "i75-south", at: 0.53, side: "L", num: "250", dest: "Gibsonton Dr", kind: "blocked" },
  { seg: "i75-south", at: 0.65, side: "R", num: "246", dest: "Big Bend Rd", kind: "blocked" },
  { seg: "i75-south", at: 0.75, side: "L", num: "240A", dest: "Sun City Center", kind: "blocked" },
  { seg: "i75-south", at: 0.85, side: "R", num: "240B", dest: "Ruskin", kind: "blocked" },
  { seg: "i75-south", at: 0.94, side: "L", num: "229", dest: "Parrish", kind: "blocked" },
  // Exit 228 onto I-275 N (the return leg west toward the Skyway).
  { seg: "exit-228", at: 0.05, side: "S", num: "", dest: "I-75 South / Naples", kind: "blocked", major: true },
  { seg: "exit-228", at: 0.5, side: "R", num: "228", dest: "I-275 North / St. Petersburg", kind: "route", major: true },
  // Manatee return
  { seg: "manatee-return", at: 0.18, side: "R", num: "2", dest: "US 41 / Palmetto", kind: "blocked" },
  { seg: "manatee-return", at: 0.88, side: "R", num: "", dest: "Sunshine Skyway - South Terminal", kind: "route", major: true },
];
// Uniform sample spacing for the finished track, in metres.
export const DS = 2;

function smoothstep(f) { return f * f * (3 - 2 * f); }
function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

// Build the full centreline. Returns typed-array samples plus helpers.
export function buildTrack(step = DS) {
  const raw = [];
  const segMeta = [];
  let x = 0, z = -650, hdg = 0, s = 0; // turtle starts 650 m south of the line
  for (const seg of SEGMENTS) {
    const len = seg.kind === "A" ? seg.r * Math.abs(seg.deg) * DEG : seg.len;
    const degPerM = seg.kind === "A" ? seg.deg / len : 0;
    const s0 = s;
    let acc = 0;
    while (acc < len - 1e-9) {
      const ds = Math.min(step, len - acc);
      hdg += degPerM * ds;
      const hr = hdg * DEG;
      x += Math.sin(hr) * ds;
      z += Math.cos(hr) * ds;
      acc += ds; s += ds;
      const f = acc / len;
      const y = seg.y0 + (seg.y1 - seg.y0) * smoothstep(f);
      raw.push({ x, y, z, s, seg: seg.id });
    }
    segMeta.push({ ...seg, len, s0, s1: s });
  }

  // Closure correction: the turtle end should meet the turtle start exactly.
  // A linear positional ramp removes the residual (< a metre over 25 km)
  // without introducing any visible bend.
  const L = s;
  const ex = x - 0, ez = z - (-650);
  for (const p of raw) {
    const k = p.s / L;
    p.x -= ex * k;
    p.z -= ez * k;
  }

  // Uniform resample at exactly DS metres, wrapping seamlessly at the line.
  const N = Math.round(L / DS);
  const px = new Float64Array(N), py = new Float64Array(N), pz = new Float64Array(N);
  const segIdx = new Uint16Array(N), land = new Uint8Array(N);
  const segById = new Map(segMeta.map((m, i) => [m.id, i]));
  let ri = 0;
  for (let j = 0; j < N; j++) {
    const target = j * DS;
    while (ri < raw.length - 2 && raw[ri + 1].s < target) ri++;
    const a = raw[ri], b = raw[ri + 1];
    const f = b.s > a.s ? (target - a.s) / (b.s - a.s) : 0;
    // Negate map-east on output: the world is right-handed (+y up, +z north),
    // so rendered -x is east. This keeps the loop clockwise and makes a
    // designed right-hand arc curve to the driver's right on screen.
    px[j] = -(a.x + (b.x - a.x) * f);
    py[j] = a.y + (b.y - a.y) * f;
    pz[j] = a.z + (b.z - a.z) * f;
    segIdx[j] = segById.get(a.seg);
    land[j] = a.seg === "howard-frankland" || a.seg === "hf-approach" ? 0 : (SEGMENTS[segById.get(a.seg)].land ? 1 : 0);
  }
  // tangent / right / curvature arrays
  const tx = new Float64Array(N), tz = new Float64Array(N);
  const rx = new Float64Array(N), rz = new Float64Array(N);
  const curv = new Float64Array(N), grade = new Float64Array(N);
  for (let j = 0; j < N; j++) {
    const a = (j - 1 + N) % N, b = (j + 1) % N;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const m = Math.hypot(dx, dz) || 1;
    tx[j] = dx / m; tz[j] = dz / m;
    rx[j] = -tz[j]; rz[j] = tx[j]; // driver's right in the rendered view
    grade[j] = (py[b] - py[a]) / (2 * DS);
  }
  for (let j = 0; j < N; j++) {
    const a = (j - 1 + N) % N, b = (j + 1) % N;
    const h0 = Math.atan2(tx[a], tz[a]), h1 = Math.atan2(tx[b], tz[b]);
    curv[j] = wrapPi(h1 - h0) / (2 * DS);
  }

  const length = N * DS;
  const startS = segMeta.find((m) => m.id === START_SEGMENT).s1;

  const scratch = { x: 0, y: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0, curv: 0, grade: 0, seg: null, i: 0 };
  function sampleAt(sv, out = scratch) {
    let u = sv % length; if (u < 0) u += length;
    const fi = u / DS;
    const j = Math.floor(fi) % N;
    const k = (j + 1) % N;
    const f = fi - Math.floor(fi);
    out.x = px[j] + (px[k] - px[j]) * f;
    out.y = py[j] + (py[k] - py[j]) * f;
    out.z = pz[j] + (pz[k] - pz[j]) * f;
    let dx = tx[j] + (tx[k] - tx[j]) * f, dz = tz[j] + (tz[k] - tz[j]) * f;
    const m = Math.hypot(dx, dz) || 1;
    out.tx = dx / m; out.tz = dz / m;
    out.rx = -out.tz; out.rz = out.tx; // driver's right
    out.curv = curv[j] + (curv[k] - curv[j]) * f;
    out.grade = grade[j] + (grade[k] - grade[j]) * f;
    out.i = j;
    out.seg = segMeta[segIdx[j]];
    return out;
  }

  function posAt(sv, lat, out = scratch) {
    sampleAt(sv, out);
    out.x += out.rx * lat;
    out.z += out.rz * lat;
    return out;
  }

  // Resolve every exit to a world anchor.
  const exits = EXITS.map((e) => {
    const meta = segMeta.find((m) => m.id === e.seg);
    const sv = meta.s0 + e.at * meta.len;
    const p = sampleAt(sv, {});
    return { ...e, s: sv, x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz, rx: p.rx, rz: p.rz, segMeta: meta };
  });

  return {
    N, DS, length, startS, segMeta, exits,
    px, py, pz, tx, tz, rx, rz, curv, grade, segIdx, land,
    sampleAt, posAt,
    segRange(id) { const m = segMeta.find((mm) => mm.id === id); return m ? { s0: m.s0, s1: m.s1, len: m.len } : null; },
  };
}