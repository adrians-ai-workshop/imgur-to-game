// Scenery: sky, water, Skyway, landmarks, signs, ramps, vegetation, wildlife.
import { stationAt, rangeRibbon, ROAD_HALF_W } from './track.js';
export function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function canvasTex(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export function signTexture(THREE, lines, tab) {
  return canvasTex(THREE, 512, 320, (g, w, h) => {
    g.fillStyle = '#0a6b2e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      g.font = `bold ${ln.big ? 64 : 44}px Arial`;
      g.fillText(ln.t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 62);
    });
    if (tab) {
      g.fillStyle = '#f2c200'; g.fillRect(w - 118, 0, 110, 64);
      g.fillStyle = '#111'; g.font = 'bold 34px Arial'; g.textBaseline = 'top';
      g.fillText(tab, w - 63, 10);
    }
  });
}
export function windowsTexture(THREE, base, lit) {
  return canvasTex(THREE, 128, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h - 8; y += 16) for (let x = 6; x < w - 6; x += 14) {
      g.fillStyle = Math.random() < lit ? '#ffd98a' : 'rgba(180,210,235,0.55)';
      g.fillRect(x, y, 9, 9);
    }
  });
}
function ribbonRange(THREE, track, s0, s1, offC, halfW, yFn, vScale = 12) {
  const pos = [], uv = [], idx = [];
  const steps = Math.max(2, Math.ceil((s1 - s0) / 8));
  for (let k = 0; k <= steps; k++) {
    const st = stationAt(track, s0 + (s1 - s0) * (k / steps));
    const y = yFn(st);
    pos.push(st.x + st.rx * (offC - halfW), y, st.z + st.rz * (offC - halfW));
    pos.push(st.x + st.rx * (offC + halfW), y, st.z + st.rz * (offC + halfW));
    uv.push(0, k * 8 / vScale, 1, k * 8 / vScale);
  }
  for (let i = 0; i < steps; i++) { const a = i * 2, b = a + 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
function wallRange(THREE, track, s0, s1, off, height, yFn) {
  const pos = [], idx = [];
  const steps = Math.max(2, Math.ceil((s1 - s0) / 8));
  for (let k = 0; k <= steps; k++) {
    const st = stationAt(track, s0 + (s1 - s0) * (k / steps));
    const y = yFn(st);
    pos.push(st.x + st.rx * off, y, st.z + st.rz * off);
    pos.push(st.x + st.rx * off, y + height, st.z + st.rz * off);
  }
  for (let i = 0; i < steps; i++) { const a = i * 2, b = a + 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
function placeAt(st, lat, yOff, obj, yawExtra = 0) {
  obj.position.set(st.x + st.rx * lat, st.y + yOff, st.z + st.rz * lat);
  obj.rotation.y = Math.atan2(st.tx, st.tz) + yawExtra;
  return obj;
}
const WATER_LEGS = [[0, 7], [14, 15]]; // control-index ranges with no ground
export function isWaterS(track, s) {
  return WATER_LEGS.some(([a, b]) => s >= track.controlS[a] - 20 && s <= track.controlS[b] + 20);
}

export function buildWorld(THREE, scene, track) {
  const rng = mulberry(20261223);
  const anim = { clouds: [], ship: null, birds: [], jet: null, water: null, boltMats: [] };
  const M = {
    concrete: new THREE.MeshLambertMaterial({ color: 0xb8b2a6 }),
    concreteDark: new THREE.MeshLambertMaterial({ color: 0x8f8a80 }),
    yellow: new THREE.MeshLambertMaterial({ color: 0xf2b705 }),
    steel: new THREE.MeshLambertMaterial({ color: 0x9aa3ab }),
    white: new THREE.MeshLambertMaterial({ color: 0xf4f1e8 }),
    deckGrey: new THREE.MeshLambertMaterial({ color: 0x6f7276 }),
    shipWhite: new THREE.MeshLambertMaterial({ color: 0xf5f5f0 }),
    shipBlue: new THREE.MeshLambertMaterial({ color: 0x1d5fa8 }),
    gold: new THREE.MeshLambertMaterial({ color: 0xd9a521, emissive: 0x553a00 }),
  };
  const skyTex = canvasTex(THREE, 64, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2f7fd6'); gr.addColorStop(0.55, '#7ec3ee');
    gr.addColorStop(0.78, '#ffd9a0'); gr.addColorStop(1, '#ffb36b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  sky.position.y = 100; scene.add(sky);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(260, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false }));
  sun.position.set(4200, 2600, -5200); sun.lookAt(0, 0, 0); scene.add(sun);
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });
  for (let i = 0; i < 14; i++) {
    const grp = new THREE.Group();
    const n = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(90 + rng() * 130, 10, 8), cloudMat);
      puff.scale.y = 0.5; puff.position.set(j * 150 - n * 70, rng() * 20, rng() * 60 - 30);
      grp.add(puff);
    }
    grp.position.set(-4500 + rng() * 9000, 650 + rng() * 450, -5500 + rng() * 7500);
    scene.add(grp); anim.clouds.push(grp);
  }
  const waterMat = new THREE.MeshPhongMaterial({ color: 0x17708c, shininess: 140, specular: 0x99ddff, transparent: true, opacity: 0.94 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), waterMat);
  water.rotation.x = -Math.PI / 2; water.position.set(500, -1.4, -1600); scene.add(water);
  anim.water = water;
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x4e8a3f, side: THREE.DoubleSide });
  for (let i = 0; i < track.stations.length - 1; i++) {
    const s0 = track.stations[i].s, s1 = track.stations[i + 1].s;
    if (isWaterS(track, s0)) continue;
    scene.add(new THREE.Mesh(rangeRibbon(track, s0, s1, -150, 150, -0.5, 30),
      groundMat));
  }
  return { M, anim, cs: track.controlS };
}


export function buildSkywayAndHoward(THREE, scene, track, ctx) {
  const { M, anim, cs } = ctx;
  for (const pi of [3, 5]) {
    const st = stationAt(track, cs[pi]);
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 6.2, 131, 4, 1), M.concrete);
    pylon.rotation.y = Math.PI / 4; pylon.position.set(st.x, 63.6, st.z);
    pylon.castShadow = true; scene.add(pylon);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 26), M.concreteDark);
    beam.position.set(st.x, 118, st.z); beam.rotation.y = Math.atan2(st.tx, st.tz); scene.add(beam);
  }
  const cablePts = [];
  for (let s = cs[0] + 40; s < cs[7] - 20; s += 34) {
    const st = stationAt(track, s);
    const ax = st.x - st.rx * 14, az = st.z - st.rz * 14, ay = st.y + 1.2;
    for (const pi of [3, 5]) {
      const pst = stationAt(track, cs[pi]);
      const d = Math.abs(s - cs[pi]);
      if (d < 60 || d > 620) continue;
      cablePts.push(ax, ay, az, pst.x, 128 - (d / 620) * 34, pst.z);
    }
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
  scene.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xffc400 })));
  scene.add(new THREE.Mesh(ribbonRange(THREE, track, cs[0], cs[7], -28, 10.5, (st) => st.y - 2.4, 12),
    new THREE.MeshLambertMaterial({ color: 0x55585c })));
  scene.add(new THREE.Mesh(wallRange(THREE, track, cs[0], cs[7], -38.5, 1.1, (st) => st.y - 2.4), M.concreteDark));
  for (const pi of [1, 6]) {
    const st = stationAt(track, cs[pi]);
    const pier = new THREE.Group();
    pier.add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 46), M.deckGrey));
    for (let k = -2; k <= 2; k++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1, 46), M.steel);
      rail.position.set(2, 0.7, k * 9); pier.add(rail);
      const angler = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.1, 3, 6),
        new THREE.MeshLambertMaterial({ color: 0xcc3333 }));
      angler.position.set(0, 1, k * 9); pier.add(angler);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4), M.steel);
      rod.position.set(1, 1.9, k * 9); rod.rotation.z = 0.7; pier.add(rod);
    }
    pier.position.set(st.x + st.rx * 20, 2.2, st.z + st.rz * 20);
    pier.rotation.y = Math.atan2(st.tx, st.tz); scene.add(pier);
  }
  const lampGeo = new THREE.CylinderGeometry(0.18, 0.24, 12, 6);
  const lampMat = new THREE.MeshLambertMaterial({ color: 0x666d73 });
  for (let s = cs[14]; s < cs[15]; s += 55) {
    for (const side of [-1, 1]) {
      const st = stationAt(track, s);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(st.x + st.rx * side * 14, st.y + 6, st.z + st.rz * side * 14);
      scene.add(lamp);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 1.6), M.yellow);
      head.position.set(st.x + st.rx * side * 13, st.y + 12, st.z + st.rz * side * 13);
      scene.add(head);
    }
  }
  // Cruise ship: independent time-based crossing under the main span.
  const ship = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 210), M.shipBlue); hull.position.y = 3; ship.add(hull);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 8, 12, 1, false, 0, Math.PI), M.shipBlue);
  bow.rotation.z = Math.PI / 2; bow.rotation.y = Math.PI / 2; bow.position.set(0, 3, 112); ship.add(bow);
  for (let d = 0; d < 6; d++) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(26, 4.2, 175 - d * 6), M.shipWhite);
    deck.position.set(0, 9 + d * 4.2, -6); ship.add(deck);
    const band = new THREE.Mesh(new THREE.BoxGeometry(26.4, 1.1, 175 - d * 6),
      new THREE.MeshLambertMaterial({ color: 0x223344, emissive: 0x222222 }));
    band.position.set(0, 10.6 + d * 4.2, -6); ship.add(band);
    for (let b = -1; b <= 1; b += 2) {
      const boat = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 4, 3, 6), M.white);
      boat.rotation.x = Math.PI / 2; boat.position.set(b * 13.5, 9 + d * 4.2, -40 + (d % 2) * 80); ship.add(boat);
    }
  }
  for (const fx of [-8, 8]) {
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 9, 10), M.shipWhite);
    funnel.position.set(fx, 36, -62); ship.add(funnel);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 1.6, 10), M.yellow);
    cap.position.set(fx, 40.4, -62); ship.add(cap);
  }
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(34, 120),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
  wake.rotation.x = -Math.PI / 2; wake.position.set(0, 0.4, -165); ship.add(wake);
  ship.position.set(-900, 0, 250); scene.add(ship); anim.ship = ship;
}


export function buildLandmarks(THREE, scene, track, ctx) {
  const { M, anim, cs } = ctx;
  const rng = mulberry(77);
  const tower = (w, h, d, tex, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ map: tex }));
    m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.castShadow = true; scene.add(m); return m;
  };
  const winA = windowsTexture(THREE, '#2a3d52', 0.4);
  const winB = windowsTexture(THREE, '#3d3428', 0.5);
  const winC = windowsTexture(THREE, '#22333a', 0.35);
  const at = (ci, lat, yOff = 0) => {
    const st = stationAt(track, cs[ci]);
    return { st, x: st.x + st.rx * lat, z: st.z + st.rz * lat, y: Math.max(0, st.y - 1) + yOff };
  };
  // St. Pete skyline (east side) + Tropicana Field dome on the right.
  for (let i = 0; i < 9; i++) {
    const p = at(10 + (i % 3), 90 + rng() * 70, 0);
    tower(18 + rng() * 14, 30 + rng() * 55, 18 + rng() * 12, [winA, winB, winC][i % 3], p.x, p.y, p.z, rng());
  }
  {
    const p = at(11, 62);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(58, 62, 12, 24), M.white);
    base.position.set(p.x, p.y + 6, p.z); scene.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(56, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0xf8f6ee, side: THREE.DoubleSide }));
    dome.scale.y = 0.55; dome.position.set(p.x, p.y + 12, p.z); dome.rotation.z = 0.32; scene.add(dome);
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.2, 34, 1.2), M.steel);
      const a = i / 8 * Math.PI * 2;
      rib.position.set(p.x + Math.cos(a) * 44, p.y + 24, p.z + Math.sin(a) * 44);
      rib.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); scene.add(rib);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(46, 8),
      new THREE.MeshBasicMaterial({ map: signTexture(THREE, [{ t: 'TROPICANA FIELD', big: true }]) }));
    sign.position.set(p.x + 20, p.y + 10, p.z + 40); sign.lookAt(at(11, 0).x, p.y + 8, at(11, 0).z); scene.add(sign);
  }
  // TPA: control tower + terminal north of the highway, plus a jet.
  {
    const p = at(17, -72);
    tower(34, 10, 26, winC, p.x, p.y, p.z);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 34, 10), M.white);
    mast.position.set(p.x + 22, p.y + 17, p.z - 14); scene.add(mast);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 3.4, 5, 10),
      new THREE.MeshLambertMaterial({ color: 0x88bbee, emissive: 0x223344 }));
    cab.position.set(p.x + 22, p.y + 36, p.z - 14); scene.add(cab);
    const jet = new THREE.Group();
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.4, 30, 8), M.white);
    fus.rotation.x = Math.PI / 2; jet.add(fus);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 7), M.shipBlue); jet.add(wing);
    jet.position.set(p.x - 500, 230, p.z - 500); scene.add(jet); anim.jet = jet;
  }
  // Downtown Tampa skyline + Truist Place (right side, clear sightline).
  for (let i = 0; i < 12; i++) {
    const p = at(19 + (i % 3), 95 + rng() * 80, 0);
    tower(20 + rng() * 16, 45 + rng() * 80, 20 + rng() * 14, [winA, winB, winC][i % 3], p.x, p.y, p.z, rng() * 0.4);
  }
  {
    const p = at(20, 62);
    const st = stationAt(track, cs[20]);
    tower(30, 72, 30, winA, p.x, p.y, p.z);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(24, 48, 24),
      new THREE.MeshLambertMaterial({ map: winB }));
    upper.position.set(p.x, p.y + 72 + 24, p.z); upper.rotation.y = 0.62; upper.castShadow = true; scene.add(upper);
    // Stepped pyramid / ziggurat: the LED display. White bolt lies ON the steps.
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    anim.boltMats.push(boltMat);
    const blue = new THREE.MeshLambertMaterial({ color: 0x0a3fd8, emissive: 0x062a9e });
    const widths = [38, 32, 26, 20, 14], steps = [];
    let y = p.y + 120;
    widths.forEach((w, i) => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 5.2, w), blue);
      step.position.set(p.x, y + 2.6, p.z); step.castShadow = true; scene.add(step); steps.push(step); y += 5.2;
    });
    const letter = new THREE.Mesh(new THREE.PlaneGeometry(26, 6),
      new THREE.MeshBasicMaterial({ map: signTexture(THREE, [{ t: 'TRUIST', big: true }]) }));
    letter.position.set(p.x - st.rx * 16, p.y + 60, p.z - st.rz * 16);
    letter.lookAt(p.x - st.rx * 60, p.y + 60, p.z - st.rz * 60); scene.add(letter);
    // Bolt: thin emissive boxes stepped down the road-facing (front) face,
    // following the pyramid slope so it stays on the roof panels.
    let bx = p.x - 9, by = p.y + 128.5;
    const segs = [[0, -4.6], [4.5, -2.2], [-4.5, -4.6], [4.5, -2.2], [-4.5, -4.6], [3.5, -1.8]];
    segs.forEach(([dx, dy]) => {
      const halfW = widths[Math.min(4, Math.max(0, Math.floor((by - (p.y + 120)) / 5.2)))] / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx, dy), 1.2, 0.5), boltMat);
      // place on the front face: offset toward the road (negative right)
      const off = halfW + 0.4;
      m.position.set(p.x - st.rx * off + st.tx * dx * 0.6, by + dy / 2, p.z - st.rz * off + st.tz * dx * 0.6);
      m.rotation.y = Math.atan2(st.tx, st.tz) + Math.PI / 2;
      scene.add(m);
      bx += dx; by += dy;
    });
  }
}


export function buildEastLandmarks(THREE, scene, track, ctx) {
  const { M, anim, cs } = ctx;
  const rng = mulberry(4242);
  const at = (ci, lat, yOff = 0) => {
    const st = stationAt(track, cs[ci]);
    return { st, x: st.x + st.rx * lat, z: st.z + st.rz * lat, y: Math.max(0, st.y - 1) + yOff };
  };
  // Malfunction Junction: stacked crossing decks + columns + gantry.
  {
    const p = at(21, 34, 8);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 170), M.deckGrey);
    deck.position.set(p.x, p.y + 10, p.z); deck.rotation.y = Math.atan2(p.st.tx, p.st.tz) + 1.1; scene.add(deck);
    for (let k = -3; k <= 3; k++) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 11, 8), M.concrete);
      col.position.set(p.x + Math.cos(k * 0.5) * 4, p.y + 5, p.z + k * 24); scene.add(col);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(20, 7),
      new THREE.MeshBasicMaterial({ map: signTexture(THREE, [{ t: 'I-4 EAST', big: true }, { t: 'Orlando' }], '45B') }));
    sign.position.set(p.x, p.y + 15, p.z); sign.lookAt(at(21, 0).x, p.y + 12, at(21, 0).z); scene.add(sign);
  }
  // Ybor brick industrial + distant Busch Gardens coaster hills (north side).
  for (let i = 0; i < 8; i++) {
    const p = at(23 + (i % 3), -48 - rng() * 30);
    const b = new THREE.Mesh(new THREE.BoxGeometry(24, 10 + rng() * 8, 18),
      new THREE.MeshLambertMaterial({ color: 0x9a4a32 }));
    b.position.set(p.x, p.y + 6, p.z); b.rotation.y = rng(); scene.add(b);
  }
  {
    const p = at(24, -160);
    const hillMat = new THREE.MeshLambertMaterial({ color: 0xcc5533 });
    for (let i = 0; i < 3; i++) {
      const hill = new THREE.Mesh(new THREE.TorusGeometry(28 + i * 8, 3, 6, 16, Math.PI), hillMat);
      hill.position.set(p.x + i * 55 - 50, p.y + 2, p.z); hill.rotation.y = 0.4; scene.add(hill);
    }
    const loop = new THREE.Mesh(new THREE.TorusGeometry(14, 2.4, 6, 18), hillMat);
    loop.position.set(p.x + 80, p.y + 14, p.z); scene.add(loop);
  }
  // Hard Rock: hotel tower + warm marquee + guitar landmark (LEFT, Orient Rd).
  {
    const p = at(26, -58);
    const towerM = new THREE.Mesh(new THREE.BoxGeometry(26, 82, 26),
      new THREE.MeshLambertMaterial({ map: windowsTexture(THREE, '#5a4322', 0.65) }));
    towerM.position.set(p.x, p.y + 41, p.z); towerM.castShadow = true; scene.add(towerM);
    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(24, 7),
      new THREE.MeshBasicMaterial({ map: signTexture(THREE, [{ t: 'HARD ROCK', big: true }, { t: 'HOTEL & CASINO' }]) }));
    marquee.position.set(p.x, p.y + 88, p.z); marquee.lookAt(at(26, 0).x, p.y + 84, at(26, 0).z); scene.add(marquee);
    const shape = new THREE.Shape();
    shape.moveTo(-4, -8); shape.bezierCurveTo(-7, -2, -5, 4, -2, 6);
    shape.lineTo(-1.2, 16); shape.lineTo(1.2, 16); shape.lineTo(2, 6);
    shape.bezierCurveTo(5, 4, 7, -2, 4, -8); shape.bezierCurveTo(2, -11, -2, -11, -4, -8);
    const guitar = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }),
      new THREE.MeshLambertMaterial({ color: 0x221100, emissive: 0x442200 }));
    guitar.position.set(p.x + 26, p.y + 16, p.z); guitar.scale.set(1.6, 1.6, 1.6); scene.add(guitar);
  }
  // MIDFLORIDA Amphitheatre: white tensile canopy + masts (RIGHT).
  {
    const p = at(26, 58);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 34, 20, 1, true, 0, Math.PI),
      new THREE.MeshLambertMaterial({ color: 0xf7f4ea, side: THREE.DoubleSide }));
    canopy.rotation.z = Math.PI / 2; canopy.position.set(p.x, p.y + 20, p.z); scene.add(canopy);
    for (let i = 0; i < 4; i++) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 30, 6), M.steel);
      mast.position.set(p.x - 18 + i * 12, p.y + 15, p.z); scene.add(mast);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(34, 7),
      new THREE.MeshBasicMaterial({ map: signTexture(THREE, [{ t: 'MIDFLORIDA CU', big: true }, { t: 'AMPHITHEATRE' }]) }));
    sign.position.set(p.x, p.y + 12, p.z); sign.lookAt(at(26, 0).x, p.y + 10, at(26, 0).z); scene.add(sign);
  }
  // Start/finish gantry + checkered stripe at s = 0.
  {
    const st = stationAt(track, 0);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 8, 8), M.steel);
      post.position.set(st.x + st.rx * side * 13.5, st.y + 4, st.z + st.rz * side * 13.5); scene.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(28, 1, 1), M.yellow);
    beam.position.set(st.x, st.y + 8, st.z); beam.rotation.y = Math.atan2(st.tx, st.tz); scene.add(beam);
    const stripeTex = canvasTex(THREE, 256, 32, (g, w, h) => {
      for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 32, y * 16, 32, 16);
      }
    });
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_W * 2, 4),
      new THREE.MeshBasicMaterial({ map: stripeTex }));
    stripe.rotation.x = -Math.PI / 2; stripe.rotation.z = Math.atan2(st.tx, st.tz) + Math.PI / 2;
    stripe.position.set(st.x, st.y + 0.08, st.z); scene.add(stripe);
  }
  return { at };
}


const EXITS = [
  [1, 1, [{ t: 'Skyway Lane' }], '16'], [2, 1, [{ t: 'US 19 · Bayway' }, { t: 'Gulf Beaches' }], '17'],
  [3, 1, [{ t: '26th Ave S' }], '18'], [4, 1, [{ t: '31st St S' }], '20'],
  [5, 1, [{ t: 'I-175 · Tropicana Field' }], '22'], [6, 1, [{ t: 'I-375 · The Pier' }], '23'],
  [9, 1, [{ t: '22nd Ave N' }], '24'], [10, 1, [{ t: '38th Ave N' }], '25'],
  [11, 1, [{ t: '54th Ave N' }], '26'], [13, 1, [{ t: 'Gandy Blvd' }], '28'],
  [16, 1, [{ t: 'Roosevelt · Gateway' }], '30'], [17, 1, [{ t: 'TPA · Clearwater' }], '39'],
  [18, 1, [{ t: 'Lois Ave' }], '40B'], [19, 1, [{ t: 'Dale Mabry' }], '41A'],
  [20, 1, [{ t: 'Armenia · Howard' }], '42'], [21, 1, [{ t: 'Downtown' }], '44'],
  [21, -1, [{ t: 'I-4 EAST', big: true }, { t: 'Orlando' }], '45B'],
  [23, 1, [{ t: 'Ybor City' }], '1'], [24, 1, [{ t: 'Selmon Expressway' }], '2'],
  [25, 1, [{ t: 'US 41' }], '3'], [26, 1, [{ t: 'MLK Jr Blvd' }], '5'],
  [27, 1, [{ t: 'Orient Rd' }], '6'], [28, 1, [{ t: 'US 301' }], '7'],
  [29, -1, [{ t: 'I-75 SOUTH', big: true }, { t: 'Naples' }], '9'],
  [30, 1, [{ t: 'MLK Jr Blvd' }], '260'], [31, 1, [{ t: 'Brandon' }], '257'],
  [32, 1, [{ t: 'Selmon Expressway' }], '256'], [33, 1, [{ t: 'US 301' }], '254'],
  [34, 1, [{ t: 'Gibsonton' }], '250'], [35, 1, [{ t: 'Big Bend Rd' }], '246'],
  [36, 1, [{ t: 'Sun City Center' }], '240A'], [37, 1, [{ t: 'Ruskin' }], '240B'],
  [38, 1, [{ t: 'Parrish' }], '229'], [39, -1, [{ t: 'I-275 NORTH', big: true }, { t: 'St. Petersburg' }], '228'],
  [40, 1, [{ t: 'US 41 · Palmetto' }], '2'],
];
export function buildSignsAndVegetation(THREE, scene, track, ctx) {
  const { M, anim, cs } = ctx;
  const rng = mulberry(9911);
  const coneGeo = new THREE.ConeGeometry(0.35, 0.9, 8);
  const coneMat = new THREE.MeshLambertMaterial({ color: 0xff6600 });
  const postGeo = new THREE.CylinderGeometry(0.22, 0.22, 7, 6);
  for (const [ci, side, lines, tab] of EXITS) {
    const st = stationAt(track, cs[ci]);
    const gx = st.x + st.rx * side * 14.5, gz = st.z + st.rz * side * 14.5;
    for (const px of [-6, 6]) {
      const post = new THREE.Mesh(postGeo, M.steel);
      post.position.set(gx - st.tz * px, st.y + 3.5, gz + st.tx * px); scene.add(post);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 8),
      new THREE.MeshBasicMaterial({ map: signTexture(THREE, lines, tab), side: THREE.DoubleSide }));
    sign.position.set(gx, st.y + 7.4, gz);
    sign.rotation.y = Math.atan2(st.tx, st.tz); scene.add(sign);
    const rampPts = [];
    for (let k = 0; k <= 6; k++) {
      const f = k / 6, lat = side * (ROAD_HALF_W + 1 + f * f * 26);
      rampPts.push(new THREE.Vector3(st.x + st.rx * lat - st.tx * k * 3.2, st.y + 0.05, st.z + st.rz * lat - st.tz * k * 3.2));
    }
    const rp = [], ridx = [];
    rampPts.forEach((p, i) => {
      rp.push(p.x - st.rx * 2.8, p.y, p.z - st.rz * 2.8, p.x + st.rx * 2.8, p.y, p.z + st.rz * 2.8);
      if (i < rampPts.length - 1) { const a = i * 2; ridx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    });
    const rampGeo = new THREE.BufferGeometry();
    rampGeo.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    rampGeo.setIndex(ridx); rampGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(rampGeo, new THREE.MeshLambertMaterial({ color: 0x4a4d52 })));
    const end = rampPts[rampPts.length - 1];
    const bar = new THREE.Mesh(new THREE.BoxGeometry(8, 1.1, 0.5), new THREE.MeshLambertMaterial({ color: 0xffcc00 }));
    bar.position.set(end.x, st.y + 0.7, end.z); bar.rotation.y = Math.atan2(st.tx, st.tz); scene.add(bar);
    for (let k = 0; k < 4; k++) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(end.x + (k - 1.5) * 2.4, st.y + 0.45, end.z); scene.add(cone);
    }
  }

  const spots = [];
  for (let i = 0; i < 900; i++) {
    const s = rng() * track.length;
    if (isWaterS(track, s)) continue;
    const side = rng() < 0.5 ? -1 : 1;
    spots.push({ s, lat: side * (18 + rng() * 55), sc: 0.8 + rng() * 0.9 });
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.42, 5.5, 6),
    new THREE.MeshLambertMaterial({ color: 0x7a5c3d }), spots.length);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 1),
    new THREE.MeshLambertMaterial({ color: 0x2e7d32 }), spots.length);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  spots.forEach((sp, i) => {
    const st = stationAt(track, sp.s);
    const x = st.x + st.rx * sp.lat, z = st.z + st.rz * sp.lat;
    dummy.position.set(x, 2.7 * sp.sc, z); dummy.scale.setScalar(sp.sc); dummy.rotation.y = rng() * 3;
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 6.4 * sp.sc, z); dummy.scale.set(sp.sc * 1.5, sp.sc * 0.8, sp.sc * 1.5);
    dummy.updateMatrix(); crowns.setMatrixAt(i, dummy.matrix);
    crowns.setColorAt(i, col.setHSL(0.32 + rng() * 0.06, 0.55, 0.28 + rng() * 0.14));
  });
  scene.add(trunks); scene.add(crowns);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const makeBird = (x, y, z, r, h) => {
    const b = new THREE.Group();
    for (const sgn of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), birdMat);
      wing.position.x = sgn * 1.3; b.add(wing);
    }
    b.position.set(x, y, z); scene.add(b);
    anim.birds.push({ grp: b, cx: x, cz: z, r, h, ph: rng() * 6.28, spd: 0.12 + rng() * 0.08 });
  };
  for (let i = 0; i < 5; i++) makeBird(-140 + i * 60, 26, -100 - i * 30, 90 + i * 20, 26);
  for (let i = 0; i < 6; i++) makeBird(3850, 8, -3000 + i * 120, 40 + i * 8, 8);
}
export function updateScenery(anim, t, dt) {
  if (anim.ship) anim.ship.position.x = ((t * 13) % 1800) - 900;
  for (const c of anim.clouds) { c.position.x += dt * 6; if (c.position.x > 5200) c.position.x = -5200; }
  for (const b of anim.birds) {
    b.ph += dt * b.spd * 3;
    b.grp.position.set(b.cx + Math.cos(b.ph) * b.r, b.h + Math.sin(b.ph * 2) * 2, b.cz + Math.sin(b.ph) * b.r);
    b.grp.rotation.y = -b.ph;
  }
  if (anim.jet) {
    const a = t * 0.07;
    anim.jet.position.set(-1500 + Math.cos(a) * 700, 240 + Math.sin(t * 0.4) * 30, -5300 + Math.sin(a) * 700);
    anim.jet.rotation.set(0, -a, 0.35);
  }
  if (anim.water) anim.water.position.x = 500 + Math.sin(t * 0.15) * 4;
}

