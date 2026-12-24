// Track core: closed centreline from control points.
// X = east, Z = south (north = -Z), Y = up. Units: metres.
// Howard Frankland leg (14 -> 15) uses pure linear interpolation, so every
// resampled station on the open-water span lies exactly on the straight line
// joining its endpoints. All other legs use Catmull-Rom.
export const CONTROL_POINTS = [
  [0, 1600, 8], [0, 1200, 10], [0, 800, 26], [0, 460, 54], [0, 250, 64],
  [0, 70, 60], [0, -220, 28], [0, -520, 10],
  [-90, -820, 6], [-280, -1120, 5], [-540, -1420, 5], [-800, -1720, 5],
  [-1000, -2120, 5], [-1170, -2620, 5],
  [-1280, -3120, 5], [-1580, -4340, 5], // Howard Frankland STRAIGHT span
  [-1680, -4860, 5], [-1570, -5340, 5], [-1360, -5840, 6],
  [-1050, -6240, 6], [-640, -6540, 7], [-300, -6680, 7],
  [120, -6760, 7], [620, -6800, 6], [1220, -6780, 6], [1920, -6800, 6],
  [2620, -6760, 6], [3320, -6720, 6],
  [3620, -6400, 6], [3860, -5660, 5], [3910, -4760, 5], [3860, -3860, 5],
  [3810, -2960, 5], [3760, -2060, 5], [3700, -1160, 5], [3540, -280, 5],
  [3280, 520, 5], [2840, 1120, 5], [2220, 1620, 6], [1420, 1760, 6],
  [680, 1760, 7], [280, 1660, 8], [0, 1780, 8],
];
export const HOWARD_LEG = 14;
export const ROAD_HALF_W = 11;
export const DISTRICTS = [
  [0.00, 'SUNSHINE SKYWAY · I-275 N'], [0.11, 'ST. PETERSBURG · I-275 N'],
  [0.22, 'PINELLAS / GANDY · I-275 N'], [0.30, 'HOWARD FRANKLAND · I-275 N'],
  [0.38, 'WESTSHORE · TPA · I-275 N'], [0.45, 'DOWNTOWN TAMPA · I-275 N'],
  [0.50, 'MALFUNCTION JUNCTION · I-4 E'], [0.58, 'YBOR CITY · I-4 E'],
  [0.66, 'ORIENT RD · I-4 E / I-75 S'], [0.76, 'BRANDON · I-75 S'],
  [0.86, 'RUSKIN · I-75 S'], [0.93, 'MANATEE · I-275 N'],
];
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function crPoint(a, b, c, d, t) {
  return [catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t), catmull(a[2], b[2], c[2], d[2], t)];
}
export function buildStations(step = 5) {
  const n = CONTROL_POINTS.length, dense = [];
  for (let i = 0; i < n; i++) {
    const a = CONTROL_POINTS[i], b = CONTROL_POINTS[(i + 1) % n];
    const prev = CONTROL_POINTS[(i - 1 + n) % n], next = CONTROL_POINTS[(i + 2) % n];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const count = Math.max(2, Math.ceil(segLen / 12));
    for (let k = 0; k < count; k++) {
      const t = k / count;
      if (i === HOWARD_LEG) dense.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      else dense.push(crPoint(prev, a, b, next, t));
    }
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const p = dense[i % dense.length], q = dense[i - 1];
    cum.push(cum[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
  }
  const length = cum[cum.length - 1];
  const controlS = CONTROL_POINTS.map((pt) => {
    let best = 0, bd = Infinity;
    for (let i = 0; i < dense.length; i++) {
      const d = Math.hypot(dense[i][0] - pt[0], dense[i][1] - pt[1], dense[i][2] - pt[2]);
      if (d < bd) { bd = d; best = i; }
    }
    return cum[best];
  });
  const at = (s) => {
    const ss = ((s % length) + length) % length;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= ss) lo = mid; else hi = mid; }
    const p = dense[lo], q = dense[(lo + 1) % dense.length];
    const f = cum[lo + 1] > cum[lo] ? (ss - cum[lo]) / (cum[lo + 1] - cum[lo]) : 0;
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
  };
  const stations = [];
  for (let s = 0; s < length; s += step) {
    const p = at(s), ahead = at(s + 2), behind = at(s - 2);
    let tx = ahead[0] - behind[0], tz = ahead[1] - behind[1];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const pitch = Math.atan2(ahead[2] - behind[2], Math.hypot(ahead[0] - behind[0], ahead[1] - behind[1]) || 1);
    const pa = at(s + 25), pb = at(s - 25);
    const ax = pa[0] - pb[0], az = pa[1] - pb[1], al = Math.hypot(ax, az) || 1;
    const curv = Math.abs(tx * (az / al) - tz * (ax / al)) / 50;
    stations.push({ s, x: p[0], z: p[1], y: p[2], tx, tz, pitch, curv, rx: -tz, rz: tx });
  }
  return { stations, length, controlS, at };
}
export function stationAt(track, s) {
  const { stations, length } = track;
  const sn = (((s % length) + length) % length);
  const i = Math.min(stations.length - 1, Math.floor(sn / 5));
  const a = stations[i], b = stations[(i + 1) % stations.length];
  const span = i + 1 < stations.length ? b.s - a.s : length - a.s;
  const f = span > 0 ? Math.max(0, Math.min(1, (sn - a.s) / span)) : 0;
  const L = (u, v) => u + (v - u) * f;
  let tx = L(a.tx, b.tx), tz = L(a.tz, b.tz), rx = L(a.rx, b.rx), rz = L(a.rz, b.rz);
  const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  return {
    s: sn, x: L(a.x, b.x), z: L(a.z, b.z), y: L(a.y, b.y),
    tx, tz, pitch: L(a.pitch, b.pitch), curv: L(a.curv, b.curv), rx, rz,
  };
}
export function districtAt(track, s) {
  const f = (((s % track.length) + track.length) % track.length) / track.length;
  let d = DISTRICTS[0][1];
  for (const [fr, name] of DISTRICTS) if (f >= fr) d = name;
  return d;
}

// ---- Geometry helpers (THREE injected by main.js via bindThree) ----
let _mk = null;
export function bindThree(THREE) {
  _mk = {
    geo: (pos, uv, idx) => {
      const g = new THREE.BufferGeometry();
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx); g.computeVertexNormals(); return g;
    },
    tex: (c) => new THREE.CanvasTexture(c),
    repeat: THREE.RepeatWrapping,
  };
}
export function makeAsphaltTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3d3f44'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = `rgba(${140 + Math.random() * 80},${140 + Math.random() * 80},${140 + Math.random() * 80},${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  g.fillStyle = '#c9c9c4'; g.fillRect(4, 0, 5, 256); g.fillRect(247, 0, 5, 256);
  g.fillStyle = '#e8d44d'; g.fillRect(82, 20, 5, 90); g.fillRect(169, 20, 5, 90);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 3, 256);
  const tex = _mk.tex(c); tex.wrapS = tex.wrapT = _mk.repeat; tex.anisotropy = 4; return tex;
}
export function ribbonGeometry(stations, halfW, yOff = 0, vScale = 12) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    pos.push(st.x - st.rx * halfW, st.y + yOff, st.z - st.rz * halfW);
    pos.push(st.x + st.rx * halfW, st.y + yOff, st.z + st.rz * halfW);
    uv.push(0, st.s / vScale, 1, st.s / vScale);
  }
  for (let i = 0; i < stations.length; i++) {
    const a = i * 2, b = ((i + 1) % stations.length) * 2;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return _mk.geo(pos, uv, idx);
}
export function wallRibbonGeometry(stations, offset, height, yOff = 0) {
  const pos = [], idx = [];
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    pos.push(st.x + st.rx * offset, st.y + yOff, st.z + st.rz * offset);
    pos.push(st.x + st.rx * offset, st.y + yOff + height, st.z + st.rz * offset);
  }
  for (let i = 0; i < stations.length; i++) {
    const a = i * 2, b = ((i + 1) % stations.length) * 2;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return _mk.geo(pos, null, idx);
}
// A sub-range ribbon (closed=false) for ramps / ground patches.
export function rangeRibbon(track, s0, s1, offL, offR, y, vScale = 14) {
  const pos = [], uv = [], idx = [];
  const steps = Math.max(2, Math.ceil((s1 - s0) / 8));
  for (let k = 0; k <= steps; k++) {
    const st = stationAt(track, s0 + (s1 - s0) * (k / steps));
    pos.push(st.x + st.rx * offL, y, st.z + st.rz * offL);
    pos.push(st.x + st.rx * offR, y, st.z + st.rz * offR);
    uv.push(0, k * 8 / vScale, 1, k * 8 / vScale);
  }
  for (let i = 0; i < steps; i++) { const a = i * 2, b = a + 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  return _mk.geo(pos, uv, idx);
}

