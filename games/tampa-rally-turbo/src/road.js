// road.js - road surface, barriers, embankments and exit ramp stubs.
// Everything is generated as aligned BufferGeometry strips from the track
// centreline, chunked for frustum culling. No per-frame allocation.

import * as THREE from "../vendor/three.module.min.js";

export const ROAD_HALF = 7;      // 14 m race surface (3 lanes + shoulders)
export const LAT_MAX = 5.9;      // car centre limit before barrier contact
const CHUNK = 160;               // samples per chunk (320 m)
const V_TILE = 24;               // metres of road per texture tile

// One CanvasTexture tile: asphalt grain, worn lane paint, shoulder tint,
// expansion joint. u spans the 14 m width, v repeats every 24 m.
function makeAsphaltTexture() {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 384;
  const g = cv.getContext("2d");
  g.fillStyle = "#3b3b40";
  g.fillRect(0, 0, 256, 384);
  // grain
  for (let i = 0; i < 5200; i++) {
    const v = 46 + ((i * 2654435761) % 26);
    g.fillStyle = `rgb(${v},${v},${v + 3})`;
    const x = (i * 97) % 256, y = (i * 61) % 384;
    g.fillRect(x, y, 1 + (i % 2), 1);
  }
  // shoulders slightly darker
  g.fillStyle = "rgba(20,20,24,0.28)";
  g.fillRect(0, 0, 27, 384);
  g.fillRect(226, 0, 30, 384);
  // left yellow edge line (worn)
  g.fillStyle = "#c9a53c";
  g.fillRect(27, 0, 8, 384);
  // white dashed lane lines: 4 m dash / 8 m gap inside the 24 m tile
  g.fillStyle = "#c9c9cd";
  for (const u of [93, 160]) {
    g.fillRect(u, 0, 7, 64);
    g.fillRect(u, 192, 7, 64);
  }
  // right white edge line
  g.fillRect(224, 0, 7, 384);
  // wear speckle over the paint
  for (let i = 0; i < 900; i++) {
    g.fillStyle = "rgba(40,40,44,0.5)";
    const x = (i * 173) % 256, y = (i * 271) % 384;
    g.fillRect(x, y, 2, 1);
  }
  // expansion joint at the tile boundary
  g.fillStyle = "#26262a";
  g.fillRect(0, 0, 256, 3);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

const DISTRICT_LAND = {
  "Manatee Coast": [0.72, 0.66, 0.48],
  "Sunshine Skyway": [0.72, 0.66, 0.48],
  "St. Petersburg": [0.42, 0.5, 0.3],
  "Howard Frankland Bridge": [0.4, 0.45, 0.3],
  "Westshore": [0.46, 0.48, 0.38],
  "Downtown Tampa": [0.46, 0.47, 0.4],
  "Malfunction Junction": [0.46, 0.47, 0.4],
  "Ybor City": [0.44, 0.42, 0.34],
  "I-75 Split": [0.44, 0.42, 0.34],
  "Brandon - Riverview": [0.3, 0.44, 0.24],
  "Manatee County": [0.32, 0.46, 0.26],
  "Manatee Return": [0.3, 0.44, 0.24],
  "Skyway Approach": [0.68, 0.62, 0.45],
};
export function buildRoad(track, scene) {
  const group = new THREE.Group();
  group.name = "road";
  const N = track.N, DS = track.DS;
  const { px, py, pz, rx, rz, land } = track;
  const segMeta = track.segMeta;

  const roadMat = new THREE.MeshStandardMaterial({
    map: makeAsphaltTexture(), roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide,
  });
  const structMat = new THREE.MeshStandardMaterial({ color: 0x8f8f89, roughness: 0.95, side: THREE.DoubleSide });
  const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1.0, side: THREE.DoubleSide });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x35353a, roughness: 0.95, side: THREE.DoubleSide });

  function pushQuad(pos, idx, a, b, c, d) {
    const base = pos.length / 3;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function finishGeo(pos, idx, cols) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    if (cols) geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }

  const stubs = [];

  for (let c0 = 0; c0 < N; c0 += CHUNK) {
    const c1 = Math.min(N, c0 + CHUNK);
    const n = c1 - c0;
    const rPos = [], rIdx = [], rUv = [];
    const sPos = [], sIdx = [];
    const lPos = [], lIdx = [], lCol = [];
    const lVert = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const j = (c0 + i) % N;
      const y = py[j];
      const lx = px[j] - rx[j] * ROAD_HALF, lz = pz[j] - rz[j] * ROAD_HALF;
      const qx = px[j] + rx[j] * ROAD_HALF, qz = pz[j] + rz[j] * ROAD_HALF;
      rPos.push(lx, y, lz, qx, y, qz);
      rUv.push(0, (i * DS) / V_TILE, 1, (i * DS) / V_TILE);
      // structure per sample: 10 vertices
      //  0 left wall base   1 left wall top   2 left cap inner
      //  3 right wall base  4 right wall top  5 right cap inner
      //  6 left skirt top   7 left skirt bottom
      //  8 right skirt top  9 right skirt bottom
      const hy = y + 1.05;
      const lcx = px[j] - rx[j] * (ROAD_HALF - 0.45), lcz = pz[j] - rz[j] * (ROAD_HALF - 0.45);
      const rcx = px[j] + rx[j] * (ROAD_HALF - 0.45), rcz = pz[j] + rz[j] * (ROAD_HALF - 0.45);
      sPos.push(
        lx, y, lz, lx, hy, lz, lcx, hy, lcz,
        qx, y, qz, qx, hy, qz, rcx, hy, rcz,
        lx, y, lz, lx, y - 2.6, lz,
        qx, y, qz, qx, y - 2.6, qz,
      );
      if (land[j]) {
        const meta = segMeta[track.segIdx[j]];
        const pal = DISTRICT_LAND[meta.district] || [0.4, 0.45, 0.3];
        const hsh = Math.abs(Math.sin((c0 + i) * 12.9898) * 43758.5453) % 1;
        const k = 0.86 + 0.28 * hsh;
        const ly = y - 1.35;
        const ox = rx[j] * (ROAD_HALF + 78), oz = rz[j] * (ROAD_HALF + 78);
        lVert[i] = lPos.length / 3;
        lPos.push(px[j] - ox, ly, pz[j] - oz, px[j] + ox, ly, pz[j] + oz);
        lCol.push(pal[0] * k, pal[1] * k, pal[2] * k, pal[0] * k, pal[1] * k, pal[2] * k);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      rIdx.push(a, b, d, a, d, c);
      const o = i * 10, p = o + 10;
      // left wall + cap
      sIdx.push(o, o + 1, p + 1, o, p + 1, p);
      sIdx.push(o + 1, o + 2, p + 2, o + 1, p + 2, p + 1);
      // right wall + cap
      sIdx.push(o + 3, o + 4, p + 4, o + 3, p + 4, p + 3);
      sIdx.push(o + 4, o + 5, p + 5, o + 4, p + 5, p + 4);
      // skirts
      sIdx.push(o, o + 7, p + 7, o, p + 7, p);
      sIdx.push(o + 3, o + 9, p + 9, o + 3, p + 9, p + 3);
      if (lVert[i] >= 0 && lVert[i + 1] >= 0) {
        const la = lVert[i], lb = lVert[i + 1];
        lIdx.push(la, la + 1, lb + 1, la, lb + 1, lb);
      }
    }
    const roadGeo = finishGeo(rPos, rIdx);
    roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(rUv, 2));
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.matrixAutoUpdate = false;
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    const addStatic = (pos, idx, mat, cols) => {
      if (!pos.length) return;
      const mesh = new THREE.Mesh(finishGeo(pos, idx, cols), mat);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    };
    addStatic(sPos, sIdx, structMat);
    addStatic(lPos, lIdx, landMat, lCol);
  }
  // Visible diverging pavement for every blocked exit, with a gore-side
  // taper. Scenery adds cones, striped barricades and signage at `stubs`.
  for (const e of track.exits) {
    if (e.kind !== "blocked") continue;
    const pos = [], idx = [];
    const steps = 12, dlen = 5;
    const sgn = e.side === "L" ? -1 : 1;
    const nx = e.rx * sgn, nz = e.rz * sgn;
    let prevL = null, prevR = null;
    let mouth = null;
    for (let k = 0; k <= steps; k++) {
      const straight = e.side === "S";
      const along = (straight ? 6 : ROAD_HALF * 0.2) + k * dlen;
      const out = (straight ? ROAD_HALF * 0.75 : ROAD_HALF * 0.35) + k * (straight ? 1.1 : 2.1);
      const cx = e.x + e.tx * along + nx * out;
      const cz = e.z + e.tz * along + nz * out;
      const cy = e.y - 0.02;
      const w = 2.7 - k * 0.12;
      const L = [cx + e.tz * w, cy, cz - e.tx * w];
      const R = [cx - e.tz * w, cy, cz + e.tx * w];
      if (k === 3) mouth = { x: cx, z: cz, y: cy, dx: e.tx, dz: e.tz };
      if (prevL) pushQuad(pos, idx, prevL, prevR, R, L);
      prevL = L; prevR = R;
    }
    const mesh = new THREE.Mesh(finishGeo(pos, idx), rampMat);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    stubs.push({ exit: e, mouth });
  }

  // Start/finish band, laid just above the pavement to avoid z-fighting.
  {
    const p = track.sampleAt(track.startS, {});
    const pos = [], idx = [];
    const y = p.y + 0.04;
    const a = [p.x - p.rx * ROAD_HALF + p.tx * 0.6, y, p.z - p.rz * ROAD_HALF + p.tz * 0.6];
    const b = [p.x + p.rx * ROAD_HALF + p.tx * 0.6, y, p.z + p.rz * ROAD_HALF + p.tz * 0.6];
    const c = [p.x + p.rx * ROAD_HALF - p.tx * 0.6, y, p.z + p.rz * ROAD_HALF - p.tz * 0.6];
    const d = [p.x - p.rx * ROAD_HALF - p.tx * 0.6, y, p.z - p.rz * ROAD_HALF - p.tz * 0.6];
    pushQuad(pos, idx, a, b, c, d);
    const mat = new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: 0.55, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(finishGeo(pos, idx), mat);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  scene.add(group);
  return { group, stubs };
}