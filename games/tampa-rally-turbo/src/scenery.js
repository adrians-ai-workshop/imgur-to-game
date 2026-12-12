// scenery.js - the world: sky, water, the Sunshine Skyway with its golden
// cable plane, cruise ship, fishing piers, Tropicana Field, skylines,
// Truist Place with its illuminated stepped pyramid, TPA, Malfunction
// Junction, Ybor, the fairgrounds landmarks, wetlands and all signage.
// Landmarks are anchored to real track samples, so nothing depends on
// hardcoded map coordinates.

import * as THREE from "../vendor/three.module.min.js";

const V = new THREE.Vector3();

function canvasTexture(w, h, draw) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Accumulates transformed box geometry into one static mesh.
class BoxAcc {
  constructor() { this.pos = []; this.idx = []; }
  box(w, h, d, x, y, z, ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const base = this.pos.length / 3;
    const corners = [
      [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd],
      [-hw, hh, -hd], [hw, hh, -hd], [hw, hh, hd], [-hw, hh, hd],
    ];
    for (const [cx, cy, cz] of corners) {
      this.pos.push(x + cx * c + cz * s, y + cy, z - cx * s + cz * c);
    }
    const f = (a, b, c2, d) => this.idx.push(base + a, base + b, base + c2, base + a, base + c2, base + d);
    f(0, 1, 2, 3); f(4, 5, 6, 7); f(0, 1, 5, 4); f(2, 3, 7, 6); f(0, 3, 7, 4); f(1, 2, 6, 5);
  }
  mesh(mat, shadows = true) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setIndex(this.idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    m.matrixAutoUpdate = false;
    return m;
  }
}

function fitText(g, text, maxW, baseSize, font = "Arial") {
  let size = baseSize;
  g.font = `bold ${size}px ${font}`;
  while (g.measureText(text).width > maxW && size > 10) {
    size -= 2;
    g.font = `bold ${size}px ${font}`;
  }
  return size;
}

// Green FDOT-style guide sign with exit tab, shield and optional arrow.
function makeGuideSign(num, dest, arrow) {
  return canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = "#00693e";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#f2f4f0";
    g.lineWidth = 8;
    g.strokeRect(10, 10, w - 20, h - 20);
    let textY = h / 2 + 18;
    if (num) {
      // exit number tab
      g.strokeStyle = "#f2f4f0";
      g.lineWidth = 5;
      g.strokeRect(w / 2 - 62, 26, 124, 62);
      g.fillStyle = "#f2f4f0";
      g.font = "bold 46px Arial";
      g.textAlign = "center";
      g.fillText(num, w / 2, 72);
      textY = h / 2 + 34;
    }
    // route shield when the destination begins with an interstate
    let textX = w / 2;
    const shieldMatch = dest.match(/^(I-\d+)\s*\/?\s*(.*)$/);
    if (shieldMatch) {
      const shieldW = 96, shieldX = 40;
      g.fillStyle = "#f2f4f0";
      g.beginPath();
      g.moveTo(shieldX, 108);
      g.lineTo(shieldX + shieldW, 96);
      g.lineTo(shieldX + shieldW, 150);
      g.quadraticCurveTo(shieldX + shieldW / 2, 196, shieldX, 150);
      g.closePath();
      g.fill();
      g.fillStyle = "#101418";
      g.font = "bold 40px Arial";
      g.textAlign = "center";
      g.fillText(shieldMatch[1], shieldX + shieldW / 2, 152);
      dest = shieldMatch[2] || dest;
      textX = w / 2 + 40;
    }
    g.fillStyle = "#f2f4f0";
    g.textAlign = "center";
    fitText(g, dest, arrow ? w - 190 : w - 90, 52);
    g.fillText(dest, textX, textY);
    if (arrow) {
      g.strokeStyle = "#f2f4f0";
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(w - 130, h - 60);
      g.lineTo(w - 60, h - 60);
      g.lineTo(w - 60, h - 110);
      g.stroke();
      g.beginPath();
      g.moveTo(w - 88, h - 138);
      g.lineTo(w - 60, h - 96);
      g.lineTo(w - 32, h - 138);
      g.stroke();
    }
  });
}

function makeChevronTexture(rightTurn) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = "#f7b500";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#141414";
    g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = "#141414";
    g.save();
    g.translate(w / 2, h / 2);
    if (!rightTurn) g.scale(-1, 1);
    // bent shaft with an up-pointing arrowhead
    g.strokeStyle = "#141414";
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(-36, 24);
    g.lineTo(2, 24);
    g.quadraticCurveTo(26, 24, 26, -4);
    g.stroke();
    g.fillStyle = "#141414";
    g.beginPath();
    g.moveTo(26, -32);
    g.lineTo(45, 4);
    g.lineTo(7, 4);
    g.closePath();
    g.fill();
    g.restore();
  });
}
function makeBannerTexture() {
  return canvasTexture(1024, 192, (g, w, h) => {
    g.fillStyle = "#101828";
    g.fillRect(0, 0, w, h);
    // checker bands top and bottom
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = (x / 32) % 2 ? "#f2f4f0" : "#141414";
      g.fillRect(x, 0, 32, 26);
      g.fillStyle = (x / 32) % 2 ? "#141414" : "#f2f4f0";
      g.fillRect(x, h - 26, 32, 26);
    }
    g.fillStyle = "#f2f4f0";
    g.textAlign = "center";
    fitText(g, "TAMPA BAY RALLY // TURBO", w - 120, 64);
    g.fillText("TAMPA BAY RALLY // TURBO", w / 2, 92);
    g.fillStyle = "#ffd23e";
    g.font = "bold 34px Arial";
    g.fillText("START / FINISH", w / 2, 146);
  });
}

function makeStripeTexture() {
  return canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = "#f2f4f0";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#e8641b";
    for (let x = -64; x < w + 64; x += 64) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 32, h);
      g.lineTo(x + 64, 0);
      g.lineTo(x + 32, 0);
      g.closePath();
      g.fill();
    }
  });
}

function makeLetterTexture(text, bg, fg, size = 64) {
  return canvasTexture(1024, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitText(g, text, w - 60, size);
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

export function buildScenery(scene, track, stubs = []) {
  const root = new THREE.Group();
  root.name = "scenery";
  scene.add(root);

  const at = (segId, frac, lat) => {
    const r = track.segRange(segId);
    const s = r.s0 + (r.s1 - r.s0) * frac;
    const p = track.sampleAt(s, {});
    return {
      x: p.x + p.rx * lat, y: p.y, z: p.z + p.rz * lat,
      tx: p.tx, tz: p.tz, rx: p.rx, rz: p.rz, s,
    };
  };
  const headingOf = (a) => Math.atan2(a.tx, a.tz);

  // ---------------- sky, sun, clouds ----------------
  {
    const skyGeo = new THREE.SphereGeometry(5200, 24, 16);
    const pos = skyGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const zenith = new THREE.Color(0x2e63a5);
    const horizon = new THREE.Color(0xf0b070);
    const below = new THREE.Color(0xc98a55);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / 5200;
      if (t >= 0) c.copy(horizon).lerp(zenith, Math.pow(t, 0.55));
      else c.copy(horizon).lerp(below, Math.min(1, -t * 3));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    skyGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false,
    }));
    sky.renderOrder = -10;
    root.add(sky);

    // sun disc + glow, low in the west for late-afternoon light
    const sunDir = new THREE.Vector3(-0.62, 0.3, -0.42).normalize();
    const sunPos = sunDir.clone().multiplyScalar(4800);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(210, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false, depthWrite: false }));
    sun.position.copy(sunPos);
    sun.lookAt(0, 0, 0);
    root.add(sun);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(430, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd9a0, fog: false, depthWrite: false,
        transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending,
      }));
    glow.position.copy(sunPos.clone().multiplyScalar(0.999));
    glow.lookAt(0, 0, 0);
    root.add(glow);

    // dimensional clouds
    const cloudGroup = new THREE.Group();
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xf7e6d2, fog: false });
    for (let i = 0; i < 14; i++) {
      const cl = new THREE.Group();
      const ang = (i / 14) * Math.PI * 2 + (i % 3) * 0.4;
      const dist = 2400 + (i * 379) % 2100;
      cl.position.set(Math.cos(ang) * dist, 540 + (i * 137) % 420, Math.sin(ang) * dist);
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(cloudGeo, cloudMat);
        const r = 90 + ((i * 31 + p * 57) % 130);
        m.scale.set(r * 1.7, r * 0.42, r);
        m.position.set((p - puffs / 2) * r * 1.3, (p % 2) * 18, ((i + p) % 3) * 30);
        cl.add(m);
      }
      cloudGroup.add(cl);
    }
    root.add(cloudGroup);
    root.userData.cloudGroup = cloudGroup;
  }

  // ---------------- water with moving highlights ----------------
  let sparkleTex = null;
  {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(44000, 44000),
      new THREE.MeshStandardMaterial({ color: 0x17606e, roughness: 0.22, metalness: 0.08 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0;
    root.add(water);

    sparkleTex = canvasTexture(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = (i * 197) % w, y = (i * 83) % h;
        const len = 6 + (i % 18);
        g.fillStyle = `rgba(255,240,210,${0.25 + (i % 5) * 0.08})`;
        g.fillRect(x, y, len, 1.6);
      }
    });
    sparkleTex.wrapS = sparkleTex.wrapT = THREE.RepeatWrapping;
    sparkleTex.repeat.set(90, 90);
    const sparkle = new THREE.Mesh(
      new THREE.PlaneGeometry(44000, 44000),
      new THREE.MeshBasicMaterial({
        map: sparkleTex, transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    sparkle.rotation.x = -Math.PI / 2;
    sparkle.position.y = 0.08;
    root.add(sparkle);
  }

  // ---------------- lamp instancing helper ----------------
  const lampPositions = [];
  function addLampRuns(segIds, every, lat) {
    for (const id of segIds) {
      const r = track.segRange(id);
      for (let s = r.s0 + 30; s < r.s1; s += every) {
        const p = track.sampleAt(s, {});
        const side = lampPositions.length % 2 === 0 ? 1 : -1;
        lampPositions.push({ x: p.x + p.rx * lat * side, y: p.y, z: p.z + p.rz * lat * side });
      }
    }
  }
  addLampRuns(["approach-s", "skyway-climb", "skyway-desc", "hf-approach", "howard-frankland"], 78, 8.3);
  addLampRuns(["landfall", "stpete", "westshore", "downtown", "junction", "i4-ybor"], 62, 8.7);
  {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 9, 6);
    poleGeo.translate(0, 4.5, 0);
    const poleIM = new THREE.InstancedMesh(poleGeo,
      new THREE.MeshStandardMaterial({ color: 0x5a5e64, roughness: 0.6, metalness:0.5 }), lampPositions.length);
    const headGeo = new THREE.BoxGeometry(0.5, 0.22, 1.5);
    headGeo.translate(0, 9, 0.5);
    const headIM = new THREE.InstancedMesh(headGeo,
      new THREE.MeshStandardMaterial({ color: 0xcfd2d6, emissive: 0xffe9b0, emissiveIntensity: 0.55, roughness: 0.4 }), lampPositions.length);
    const dummy = new THREE.Object3D();
    lampPositions.forEach((lp, i) => {
      dummy.position.set(lp.x, lp.y, lp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poleIM.setMatrixAt(i, dummy.matrix);
      headIM.setMatrixAt(i, dummy.matrix);
    });
    poleIM.instanceMatrix.needsUpdate = true;
    headIM.instanceMatrix.needsUpdate = true;
    root.add(poleIM, headIM);
  }

  // ---------------- Sunshine Skyway structure ----------------
  const crest = track.segRange("skyway-climb").s1;
  const skyRange = { s0: track.segRange("approach-s").s0, s1: track.segRange("skyway-desc").s1 };
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb6b1a2, roughness: 0.9 });
  const concreteDark = new THREE.MeshStandardMaterial({ color: 0x8f8a7c, roughness: 0.95 });

  {
    // approach piers wherever the deck is high over water
    const acc = new BoxAcc();
    for (let s = skyRange.s0 + 60; s < skyRange.s1 - 40; s += 110) {
      const p = track.sampleAt(s, {});
      if (p.y < 6) continue;
      const h = Math.atan2(p.tx, p.tz);
      for (const side of [-5.5, 5.5]) {
        acc.box(1.9, p.y - 1.2, 2.6, p.x + p.rx * side, (p.y - 1.2) / 2, p.z + p.rz * side, h);
      }
      acc.box(14.5, 1.7, 2.8, p.x, p.y - 2.1, p.z, h);
    }
    // cross beams tying the parallel deck over the main span
    const climbR = track.segRange("skyway-climb");
    for (let s = climbR.s0; s < skyRange.s1; s += 90) {
      const p = track.sampleAt(s, {});
      if (p.y < 20) continue;
      const h = Math.atan2(p.tx, p.tz);
      acc.box(46, 1.5, 2.2, p.x + p.rx * 15, p.y - 2.2, p.z + p.rz * 15, h);
    }
    root.add(acc.mesh(concrete));
  }
  {
    // two tapered pylons straddling the shipping channel at the crest
    const towerGeo = new THREE.CylinderGeometry(3.2, 6.6, 131, 4);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xc4bfae, roughness: 0.85 });
    const cableMat = new THREE.MeshStandardMaterial({
      color: 0xe8b33a, metalness: 0.75, roughness: 0.3, emissive: 0x2a1c02,
    });
    const cableGeo = new THREE.CylinderGeometry(0.32, 0.32, 1, 5);
    cableGeo.translate(0, 0.5, 0); // base at origin, scale along +y
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (const dt of [-183, 183]) {
      const ts = crest + dt;
      const p = track.sampleAt(ts, {});
      const tx = p.x + p.rx * -10, tz = p.z + p.rz * -10;
      const tower = new THREE.Mesh(towerGeo, towerMat);
      tower.position.set(tx, 65.5, tz);
      tower.rotation.y = Math.PI / 4;
      tower.castShadow = true;
      root.add(tower);
      // dense cable fans fore and aft along the single median plane (LEFT)
      const top = new THREE.Vector3(tx, 128, tz);
      for (const sgn of [-1, 1]) {
        for (let d = 45; d <= 225; d += 36) {
          const a = track.sampleAt(ts + sgn * d, {});
          const anchor = new THREE.Vector3(a.x + a.rx * -6.8, a.y + 1.3, a.z + a.rz * -6.8);
          dir.subVectors(anchor, top);
          const len = dir.length();
          const cable = new THREE.Mesh(cableGeo, cableMat);
          cable.position.copy(top);
          cable.quaternion.setFromUnitVectors(up, dir.normalize());
          cable.scale.set(1, len, 1);
          root.add(cable);
        }
      }
    }
  }

  {
    // separate empty parallel deck + deck edge girders over the crossing
    const pos = [], idx = [];
    const quad = (a, b, c, d) => {
      const base = pos.length / 3;
      pos.push(...a, ...b, ...c, ...d);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    const step = 8;
    for (let s = skyRange.s0; s < skyRange.s1 - step; s += step) {
      const a = track.sampleAt(s, {});
      const b = track.sampleAt(s + step, {});
      const ya = a.y - 0.55, yb = b.y - 0.55;
      quad(
        [a.x + a.rx * 23.5, ya, a.z + a.rz * 23.5],
        [a.x + a.rx * 36.5, ya, a.z + a.rz * 36.5],
        [b.x + b.rx * 36.5, yb, b.z + b.rz * 36.5],
        [b.x + b.rx * 23.5, yb, b.z + b.rz * 23.5],
      );
      for (const side of [-7.35, 7.35]) {
        const x1 = a.x + a.rx * side, z1 = a.z + a.rz * side;
        const x2 = b.x + b.rx * side, z2 = b.z + b.rz * side;
        quad([x1, a.y + 0.15, z1], [x1, a.y - 2.5, z1], [x2, b.y - 2.5, z2], [x2, b.y + 0.15, z2]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x6e6a60, roughness: 0.95, side: THREE.DoubleSide,
    }));
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }

  // ---------------- old-bridge fishing piers at both ends ----------------
  function buildPier(a) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.95 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.7, 84), wood);
    deck.position.y = 4.6;
    deck.castShadow = true;
    g.add(deck);
    const legGeo = new THREE.CylinderGeometry(0.35, 0.4, 5.6, 6);
    for (let z = -38; z <= 38; z += 9.5) {
      for (const x of [-3.2, 3.2]) {
        const leg = new THREE.Mesh(legGeo, wood);
        leg.position.set(x, 1.9, z);
        g.add(leg);
      }
    }
    const railMat = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.7 });
    for (const x of [-3.8, 3.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 84), railMat);
      rail.position.set(x, 5.4, 0);
      g.add(rail);
    }
    const fishColors = [0x2a6a8a, 0xc85a2a, 0x4a7a3a];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a878 });
    const rodMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a });
    for (let i = 0; i < 3; i++) {
      const fz = -26 + i * 26;
      const sx = i % 2 ? 2.6 : -2.6;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.4, 8),
        new THREE.MeshStandardMaterial({ color: fishColors[i] }));
      body.position.set(sx, 5.7, fz);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), skinMat);
      head.position.set(sx, 6.6, fz);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 5, 4), rodMat);
      rod.position.set(sx + (i % 2 ? -1.6 : 1.6), 7.4, fz + 1);
      rod.rotation.z = i % 2 ? 0.9 : -0.9;
      rod.rotation.x = 0.4;
      g.add(body, head, rod);
    }
    g.position.set(a.x, 0, a.z);
    g.rotation.y = headingOf(a);
    root.add(g);
  }
  buildPier(at("approach-s", 0.88, 42));
  buildPier(at("landfall", 0.5, -44));

  // ---------------- white cruise ship crossing the channel ----------------
  const ship = new THREE.Group();
  {
    const white = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.5 });
    const darkHull = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.6 });
    const glassBand = new THREE.MeshStandardMaterial({ color: 0x1a2a3a, metalness: 0.8, roughness: 0.25 });
    const addBox = (w, h2, d, y, mat, z = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h2, d), mat);
      m.position.set(0, y, z);
      ship.add(m);
      return m;
    };
    addBox(24, 6, 168, 3.2, darkHull);            // hull below the sheer line
    addBox(24.6, 5.5, 160, 8.6, white);           // hull band
    addBox(19, 9, 24, 8.5, white, 86);            // bow block
    for (let i = 0; i < 4; i++) {                 // stacked decks + window bands
      const w = 22 - i * 1.6, d = 148 - i * 12;
      addBox(w, 3.4, d, 13 + i * 3.7, white, -i * 3);
      addBox(w + 0.3, 1.1, d - 6, 13.8 + i * 3.7, glassBand, -i * 3);
    }
    const boatMat = new THREE.MeshStandardMaterial({ color: 0xf2f0e6, roughness: 0.6 });
    const boatGeo = new THREE.BoxGeometry(2, 1.5, 7);
    for (let i = 0; i < 4; i++) {
      for (const x of [-11.4, 11.4]) {
        const b = new THREE.Mesh(boatGeo, boatMat);
        b.position.set(x, 11.6, -40 + i * 24);
        ship.add(b);
      }
    }
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 8, 12), white);
    funnel.position.set(0, 30, -34);
    const funnelTop = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 1.6, 12), darkHull);
    funnelTop.position.set(0, 34.4, -34);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 9, 6), white);
    mast.position.set(0, 30, 66);
    ship.add(funnel, funnelTop, mast);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(20, 230),
      new THREE.MeshBasicMaterial({ color: 0xdfeef2, transparent: true, opacity: 0.3, depthWrite: false }));
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.14, -195);
    ship.add(wake);
    root.add(ship);
  }

  // ---------------- gliding birds: pelicans over the bay, seabirds over the HF ----------------
  const birds = [];
  function makeGull(scale) {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), m);
    body.scale.set(0.7, 0.6, 1.7);
    const wlGeo = new THREE.BoxGeometry(2.6, 0.07, 0.85);
    wlGeo.translate(-1.3, 0, 0);
    const wl = new THREE.Mesh(wlGeo, m);
    wl.position.set(-0.25, 0.08, 0);
    const wrGeo = new THREE.BoxGeometry(2.6, 0.07, 0.85);
    wrGeo.translate(1.3, 0, 0);
    const wr = new THREE.Mesh(wrGeo, m);
    wr.position.set(0.25, 0.08, 0);
    g.add(body, wl, wr);
    g.scale.setScalar(scale);
    g.userData.wings = [wl, wr];
    return g;
  }
  function addBirds(kind, count, segId, f0, f1, latSpread, yBase) {
    const r = track.segRange(segId);
    for (let i = 0; i < count; i++) {
      const mesh = makeGull(kind === "pelican" ? 1.5 : 0.9);
      const s = r.s0 + (f0 + ((f1 - f0) * i) / Math.max(1, count - 1)) * (r.s1 - r.s0);
      const p = track.sampleAt(s, {});
      const side = i % 2 ? 1 : -1;
      birds.push({
        mesh, kind,
        cx: p.x + p.rx * side * (latSpread + (i * 37) % 60),
        cz: p.z + p.rz * side * (latSpread + (i * 53) % 60),
        r: 40 + (i * 29) % 55,
        y: yBase + (i * 17) % 22,
        sp: 0.12 + (i % 5) * 0.025,
        ph: i * 1.7,
      });
      root.add(mesh);
    }
  }

  // ---------------- skylines (instanced, window-grid texture) ----------------
  const truistA = at("downtown", 0.45, 230);
  const windowTex = canvasTexture(64, 128, (g, w, h) => {
    g.fillStyle = "#c6c9cc";
    g.fillRect(0, 0, w, h);
    for (let ry = 0; ry < 14; ry++) {
      for (let cx = 0; cx < 5; cx++) {
        const v = 30 + ((ry * 7 + cx * 13) % 5) * 8;
        g.fillStyle = `rgb(${v},${v + 10},${v + 22})`;
        g.fillRect(cx * 12 + 3, ry * 9 + 3, 8, 6);
      }
    }
    g.strokeStyle = "#a8abae";
    g.lineWidth = 1;
    for (let ry = 0; ry < 14; ry++) {
      g.beginPath(); g.moveTo(0, ry * 9 + 1); g.lineTo(w, ry * 9 + 1); g.stroke();
    }
  });

  function addSkyline(opts) {
    const mat = new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.65, metalness: 0.2 });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, opts.count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0, guard = 0;
    while (placed < opts.count && guard++ < opts.count * 14) {
      const seg = opts.segs[placed % opts.segs.length];
      const r = track.segRange(seg.id);
      const s = r.s0 + (seg.f0 + Math.random() * (seg.f1 - seg.f0)) * (r.s1 - r.s0);
      const side = opts.sides[placed % opts.sides.length];
      const lat = side * (opts.latMin + Math.random() * (opts.latMax - opts.latMin));
      const p = track.sampleAt(s, {});
      const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
      let blocked = false;
      for (const ex of opts.exclude || []) {
        const dx = x - ex.x, dz = z - ex.z;
        if (dx * dx + dz * dz < ex.r * ex.r) { blocked = true; break; }
      }
      if (blocked) continue;
      const h = opts.hMin + Math.random() * (opts.hMax - opts.hMin);
      dummy.position.set(x, h / 2 + 1.0, z);
      dummy.scale.set(16 + Math.random() * 22, h, 16 + Math.random() * 22);
      dummy.rotation.set(0, Math.atan2(p.tx, p.tz) + (Math.random() - 0.5) * 0.35, 0);
      dummy.updateMatrix();
      im.setMatrixAt(placed, dummy.matrix);
      col.setHex(opts.palette[(Math.random() * opts.palette.length) | 0]);
      im.setColorAt(placed, col);
      placed++;
    }
    im.count = placed;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    root.add(im);
  }

  // St. Petersburg: lower waterfront towers with its own arrangement.
  addSkyline({
    segs: [{ id: "landfall", f0: 0.3, f1: 1 }, { id: "stpete", f0: 0.08, f1: 0.95 }],
    sides: [-1, 1], count: 90, hMin: 16, hMax: 52, latMin: 95, latMax: 330,
    palette: [0xd8dcd8, 0x9ab8c0, 0xc8ccd0, 0x7aa0ac, 0xe0ddd0],
  });
  // Westshore mid-rise growing out of the haze.
  addSkyline({
    segs: [{ id: "westshore", f0: 0.15, f1: 1 }],
    sides: [-1, 1], count: 34, hMin: 24, hMax: 58, latMin: 110, latMax: 340,
    palette: [0xb8c4cc, 0x8aa4b0, 0xd0d4d0],
  });
  // Downtown Tampa: layered massing, deliberate view corridor right for Truist.
  addSkyline({
    segs: [{ id: "downtown", f0: 0.03, f1: 0.97 }],
    sides: [-1, 1], count: 70, hMin: 42, hMax: 138, latMin: 105, latMax: 400,
    palette: [0x6a8fa8, 0x4a7a90, 0x8aa8b8, 0x3a6a80, 0xa8b8c0],
    exclude: [{ x: truistA.x, z: truistA.z, r: 300 }],
  });

  // ---------------- Tropicana Field: slanted white dome ----------------
  {
    const a = at("stpete", 0.54, 158);
    const g = new THREE.Group();
    const bandTex = canvasTexture(1024, 128, (gg, w, h) => {
      gg.fillStyle = "#d8dcd8";
      gg.fillRect(0, 0, w, h);
      gg.fillStyle = "#1a4a7a";
      gg.font = "bold 62px Arial";
      gg.textAlign = "center";
      for (let i = 0; i < 3; i++) gg.fillText("TROPICANA FIELD", ((i + 0.5) * w) / 3, 84);
      gg.strokeStyle = "#b8bcb8";
      gg.lineWidth = 3;
      for (let x = 0; x < w; x += 64) {
        gg.beginPath(); gg.moveTo(x, 0); gg.lineTo(x, h); gg.stroke();
      }
    });
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(62, 62, 24, 40, 1, true),
      new THREE.MeshStandardMaterial({ map: bandTex, side: THREE.DoubleSide, roughness: 0.8 }),
    );
    base.position.y = 12;
    const domeTex = canvasTexture(256, 64, (gg, w, h) => {
      gg.fillStyle = "#eef0ee";
      gg.fillRect(0, 0, w, h);
      gg.strokeStyle = "#c4c8c6";
      gg.lineWidth = 2;
      for (let x = 0; x < w; x += 16) {
        gg.beginPath(); gg.moveTo(x, 0); gg.lineTo(x, h); gg.stroke();
      }
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(62, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: domeTex, roughness: 0.75 }),
    );
    dome.scale.set(1.18, 0.52, 1);
    dome.rotation.z = 0.05;
    dome.position.y = 24;
    dome.castShadow = true;
    g.add(base, dome);
    g.position.set(a.x, 1.0, a.z);
    g.rotation.y = headingOf(a);
    root.add(g);
  }
  addBirds("pelican", 5, "skyway-desc", 0.1, 0.9, 95, 20);
  addBirds("gull", 6, "howard-frankland", 0.1, 0.9, 70, 22);
  // ---------------- Truist Place: stepped LED pyramid with white bolt ----------------
  {
    const a = truistA;
    const g = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x3a5a70, metalness: 0.85, roughness: 0.18, envMapIntensity: 1.4 });
    // broad base with TRUIST lettering on every face
    const base = new THREE.Mesh(new THREE.BoxGeometry(58, 22, 58), glassMat);
    base.position.y = 11;
    base.castShadow = true;
    g.add(base);
    const truisTex = makeLetterTexture("T R U I S T", "#14181e", "#f2f4f0", 76);
    const signMat = new THREE.MeshBasicMaterial({ map: truisTex });
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), signMat);
      sp.position.set(Math.sin(ry) * 29.6, 17, Math.cos(ry) * 29.6);
      sp.rotation.y = ry;
      g.add(sp);
    }
    // rotated upper tower with vertical facade accents
    const tower = new THREE.Mesh(new THREE.BoxGeometry(34, 84, 34), glassMat);
    tower.position.y = 64;
    tower.rotation.y = 0.32;
    tower.castShadow = true;
    g.add(tower);
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, emissive: 0x8a9aa8, emissiveIntensity: 0.35, roughness: 0.4 });
    for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const acc = new THREE.Mesh(new THREE.BoxGeometry(1.2, 84, 1.2), accentMat);
      acc.position.set(ax * 16.6, 64, az * 16.6);
      acc.rotation.y = 0.32;
      g.add(acc);
    }
    // stepped pyramid crown - the LED display, deep electric blue
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x061a55, emissive: 0x0a2ecc, emissiveIntensity: 1.5, roughness: 0.5,
    });
    const widths = [30, 25, 20, 15, 10];
    let ty = 106;
    const tierTops = [];
    for (const w of widths) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, 5, w), ledMat);
      tier.position.y = ty + 2.5;
      g.add(tier);
      tierTops.push(ty + 5.3);
      ty += 5;
    }
    // crisp bright white lightning bolt ACROSS the blue roof panels,
    // one segment per step so it reads from the moving chase camera
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.6, roughness: 0.4,
    });
    const boltPts = [
      [-14, 5], [-6, 0], [-10, -4], [-2, -7], [0, -1], [2, -3],
    ];
    for (let i = 0; i < boltPts.length - 1; i++) {
      const [x0, z0] = boltPts[i];
      const [x1, z1] = boltPts[i + 1];
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.5, 2.4), boltMat);
      seg.position.set((x0 + x1) / 2, tierTops[Math.min(i, tierTops.length - 1)], (z0 + z1) / 2);
      seg.rotation.y = Math.atan2(-dz, dx);
      g.add(seg);
    }
    g.position.set(a.x, 1.0, a.z);
    g.rotation.y = headingOf(a);
    root.add(g);
  }

  // ---------------- Tampa International Airport + climbing jet ----------------
  let jetMesh = null;
  const jetState = { cx: 0, cz: 0 };
  {
    const a = at("downtown", 0.05, -180);
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xdfe2e2, roughness: 0.6 });
    const term = new THREE.Mesh(new THREE.BoxGeometry(130, 11, 42), white);
    term.position.y = 5.5;
    g.add(term);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(10, 7, 26), white);
      f.position.set(-48 + i * 32, 3.5, 32);
      g.add(f);
    }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 30, 10), white);
    shaft.position.set(40, 15, -8);
    const cab = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 4.2, 5.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a2a3a, metalness: 0.8, roughness: 0.2 }),
    );
    cab.position.set(40, 32, -8);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.6, 1, 12), white);
    roof.position.set(40, 35.4, -8);
    g.add(shaft, cab, roof);
    g.position.set(a.x, 1.0, a.z);
    g.rotation.y = headingOf(a);
    root.add(g);

    // the jet: fuselage, wings, tail, engines
    jetMesh = new THREE.Group();
    const jw = new THREE.MeshStandardMaterial({ color: 0xf0f2f4, roughness: 0.4, metalness: 0.3 });
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 17, 10), jw);
    fus.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.6, 10), jw);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 10.3;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 3.6), jw);
    wing.position.set(0, -0.3, -0.5);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 2.8),
      new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }));
    tailFin.position.set(0, 2.2, -7.4);
    const stab = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.3, 1.9), jw);
    stab.position.set(0, 0.7, -7.4);
    const engGeo = new THREE.CylinderGeometry(0.9, 0.9, 2.8, 8);
    engGeo.rotateX(Math.PI / 2);
    const engL = new THREE.Mesh(engGeo, jw);
    engL.position.set(-4.6, -1.3, 1);
    const engR = new THREE.Mesh(engGeo, jw);
    engR.position.set(4.6, -1.3, 1);
    jetMesh.add(fus, nose, wing, tailFin, stab, engL, engR);
    root.add(jetMesh);
    jetState.cx = a.x - 260;
    jetState.cz = a.z - 520;
  }
  // ---------------- overhead gantry helper ----------------
  function addGantry(sVal, tex, panelW, panelH) {
    const p = track.sampleAt(sVal, {});
    const h = Math.atan2(p.tx, p.tz);
    const acc = new BoxAcc();
    for (const side of [-9.4, 9.4]) {
      acc.box(0.7, 7.6, 0.7, p.x + p.rx * side, p.y + 3.8, p.z + p.rz * side, h);
    }
    acc.box(19.6, 0.7, 0.7, p.x, p.y + 7.3, p.z, h);
    root.add(acc.mesh(concreteDark));
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelH),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    panel.position.set(p.x - p.tx * 0.5, p.y + 7.0 - panelH / 2 - 0.3, p.z - p.tz * 0.5);
    panel.rotation.y = h + Math.PI;
    root.add(panel);
  }

  // ---------------- Malfunction Junction: stacked decks, columns, beams ----------------
  {
    const mid = at("junction", 0.5, 0);
    const h = Math.atan2(mid.tx, mid.tz);
    const acc = new BoxAcc();
    // high deck crossing over the race line
    acc.box(16, 2.4, 125, mid.x, mid.y + 9.2, mid.z, h + Math.PI / 2);
    // lower sweeping flyover
    acc.box(13, 2.0, 88, mid.x + mid.rx * 30, mid.y + 5.2, mid.z + mid.rz * 30, h + 0.55);
    // columns and pier caps under both decks
    const px1 = Math.sin(h + Math.PI / 2), pz1 = Math.cos(h + Math.PI / 2);
    for (const k of [-52, -20, 20, 52]) {
      acc.box(2.6, mid.y + 8, 2.6, mid.x + px1 * k, (mid.y + 8) / 2, mid.z + pz1 * k, h);
    }
    const px2 = Math.sin(h + 0.55), pz2 = Math.cos(h + 0.55);
    for (const k of [-34, 0, 34]) {
      acc.box(2.2, mid.y + 4.2, 2.2, mid.x + mid.rx * 30 + px2 * k, (mid.y + 4.2) / 2, mid.z + mid.rz * 30 + pz2 * k, h);
    }
    root.add(acc.mesh(concrete));
    // Exit 45B overhead: I-4 EAST is the open race line
    addGantry(at("junction", 0.34, 0).s, makeGuideSign("45B", "I-4 East / Orlando", true), 13, 4.2);
  }

  // ---------------- Ybor City brick industrial front ----------------
  {
    const r = track.segRange("i4-ybor");
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.85 });
    const acc = new BoxAcc();
    const accRoof = new BoxAcc();
    for (let i = 0; i < 14; i++) {
      const s = r.s0 + 70 + (i / 13) * r.len * 0.44;
      const p = track.sampleAt(s, {});
      const lat = 64 + (i % 3) * 27;
      const x = p.x - p.rx * lat, z = p.z - p.rz * lat; // left of travel, toward Ybor
      const bh = 9 + (i % 4) * 2.6;
      const hh = Math.atan2(p.tx, p.tz) + (i % 2 ? 0.06 : -0.05);
      acc.box(26, bh, 18 + (i % 3) * 6, x, 1.2 + bh / 2, z, hh);
      accRoof.box(27, 0.8, 19 + (i % 3) * 6, x, 1.2 + bh + 0.4, z, hh);
      if (i % 4 === 1) acc.box(2.2, 21, 2.2, x + 13, 10.5, z - 9, hh);
    }
    root.add(acc.mesh(brickMat), accRoof.mesh(roofMat, false));
  }

  // ---------------- distant Busch Gardens coaster hills and loops ----------------
  {
    const a = at("i4-ybor", 0.68, -1020);
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x2e4a2a, roughness: 1 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5, metalness: 0.3 });
    for (const [dx, dz, r] of [[0, 0, 95], [190, 70, 72], [-180, 100, 62]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), hillMat);
      hill.scale.y = 0.32;
      hill.position.set(a.x + dx, 1, a.z + dz);
      root.add(hill);
    }
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36;
      pts.push(new THREE.Vector3(-170 + t * 360, 10 + 24 * Math.sin(t * Math.PI * 3), 30 + Math.sin(t * Math.PI * 2) * 34));
    }
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.9, 6),
      trackMat,
    );
    tube.position.set(a.x, 0, a.z);
    root.add(tube);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(17, 0.9, 8, 40), trackMat);
    loop.position.set(a.x + 30, 34, a.z + 20);
    root.add(loop);
    const loop2 = new THREE.Mesh(new THREE.TorusGeometry(12, 0.8, 8, 32), trackMat);
    loop2.position.set(a.x - 90, 26, a.z - 10);
    loop2.rotation.y = 0.6;
    root.add(loop2);
  }
  // ---------------- Seminole Hard Rock Hotel & Casino (left, Orient Rd) ----------------
  {
    const a = at("i4-ybor", 0.9, -200);
    const g = new THREE.Group();
    const h = headingOf(a);
    const towerTex = canvasTexture(64, 128, (gg, w, h2) => {
      gg.fillStyle = "#2a2118";
      gg.fillRect(0, 0, w, h2);
      for (let y = 0; y < 14; y++) {
        for (let x = 0; x < 5; x++) {
          gg.fillStyle = (x * 7 + y * 13) % 5 ? "#ffb45e" : "#3a2c1c";
          gg.fillRect(x * 12 + 3, y * 9 + 3, 8, 6);
        }
      }
    });
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(26, 68, 26),
      new THREE.MeshStandardMaterial({ map: towerTex, roughness: 0.6 }),
    );
    tower.position.y = 34;
    tower.castShadow = true;
    g.add(tower);
    const marqTex = makeLetterTexture("SEMINOLE HARD ROCK", "#1a0f08", "#ffb45e", 64);
    const marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 5),
      new THREE.MeshBasicMaterial({ map: marqTex }),
    );
    // The casino sits LEFT of travel; local -x faces back toward the road.
    marquee.position.set(-13.6, 9, 0);
    marquee.rotation.y = -Math.PI / 2;
    g.add(marquee);
    // large guitar landmark on a plaza
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(27, 27, 0.7, 24),
      new THREE.MeshStandardMaterial({ color: 0x8a8a84, roughness: 0.9 }),
    );
    plaza.position.set(-6, 0.35, 34);
    g.add(plaza);
    const guitar = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff8c1a, emissive: 0xff6a00, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.4,
    });
    const gBody = new THREE.Mesh(new THREE.SphereGeometry(9, 18, 14), bodyMat);
    gBody.scale.set(1, 1.3, 0.32);
    gBody.position.y = 12;
    const gWaist = new THREE.Mesh(new THREE.SphereGeometry(6.5, 14, 10), bodyMat);
    gWaist.scale.set(1, 1.1, 0.3);
    gWaist.position.y = 20;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.7 });
    const neck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 24, 1), woodMat);
    neck.position.y = 38;
    const headstock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5, 1.2), woodMat);
    headstock.position.y = 52;
    const holeDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 16),
      new THREE.MeshBasicMaterial({ color: 0x14100a }),
    );
    holeDisc.position.set(0, 14, 2.95);
    guitar.add(gBody, gWaist, neck, headstock, holeDisc);
    guitar.position.set(-6, 0.7, 34);
    guitar.rotation.set(0, -Math.PI / 2, 0.1); // face the road (local -x)
    g.add(guitar);
    g.position.set(a.x, 1.0, a.z);
    g.rotation.y = h;
    root.add(g);
  }

  // ---------------- MIDFLORIDA Credit Union Amphitheatre (right, fairgrounds) ----------------
  {
    const a = at("i4-ybor", 0.72, 220);
    const g = new THREE.Group();
    // broad white tensile canopy: barrel shell over the stage
    const pos = [], idx = [];
    const NU = 14;
    const RING = NU + 1;
    for (let ix = 0; ix < 2; ix++) {
      const x = -46 + ix * 92;
      for (let iu = 0; iu <= NU; iu++) {
        const u = (iu / NU) * Math.PI;
        pos.push(x, 6 + 26 * Math.sin(u), 52 * Math.cos(u));
      }
    }
    for (let iu = 0; iu < NU; iu++) {
      idx.push(iu, iu + 1, RING + iu + 1, iu, RING + iu + 1, RING + iu);
    }
    const canopyGeo = new THREE.BufferGeometry();
    canopyGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    canopyGeo.setIndex(idx);
    canopyGeo.computeVertexNormals();
    const canopy = new THREE.Mesh(canopyGeo, new THREE.MeshStandardMaterial({
      color: 0xf0f2ee, roughness: 0.55, side: THREE.DoubleSide,
    }));
    canopy.castShadow = true;
    g.add(canopy);
    // masts and edge columns
    const mastMat = new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.8, roughness: 0.3 });
    for (const [mx, mz, mh] of [[-46, 0, 44], [46, 0, 44], [-46, -52, 8], [46, -52, 8], [-46, 52, 8], [46, 52, 8]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, mh, 8), mastMat);
      mast.position.set(mx, mh / 2, mz);
      g.add(mast);
    }
    const stage = new THREE.Mesh(
      new THREE.BoxGeometry(40, 3, 16),
      new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.8 }),
    );
    stage.position.set(0, 1.5, -20);
    g.add(stage);
    const ampTex = makeLetterTexture("MIDFLORIDA CREDIT UNION AMPHITHEATRE", "#101418", "#f2f4f0", 46);
    const ampSign = new THREE.Mesh(new THREE.PlaneGeometry(56, 5), new THREE.MeshBasicMaterial({ map: ampTex }));
    // The venue sits RIGHT of travel; local +x faces back toward the road.
    ampSign.position.set(47, 5.5, 0);
    ampSign.rotation.y = Math.PI / 2;
    g.add(ampSign);
    g.position.set(a.x, 1.0, a.z);
    g.rotation.y = headingOf(a);
    root.add(g);
  }

  // ---------------- wetlands: drainage ponds, egrets, construction ----------------
  const egrets = [];
  function makeEgret() {
    const g = new THREE.Group();
    const w = new THREE.MeshStandardMaterial({ color: 0xf6f6f0, roughness: 0.85 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2a2a24 });
    for (const x of [-0.12, 0.12]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 4), legMat);
      leg.position.set(x, 0.75, -0.12);
      leg.rotation.x = 0.14; // trailing legs
      g.add(leg);
    }
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), w);
    body.scale.set(0.8, 0.75, 1.5);
    body.position.y = 1.7;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 5), w);
    neck.position.set(0, 2.2, 0.35);
    neck.rotation.x = -0.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), w);
    head.position.set(0, 2.6, 0.55);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.4, 5),
      new THREE.MeshStandardMaterial({ color: 0x3a3a2a }),
    );
    beak.position.set(0, 2.58, 0.85);
    beak.rotation.x = Math.PI / 2;
    g.add(body, neck, head, beak);
    g.scale.setScalar(1.4);
    return g;
  }
  {
    const pondMat = new THREE.MeshStandardMaterial({ color: 0x2a5a62, roughness: 0.15, metalness: 0.1 });
    const pondGeo = new THREE.CylinderGeometry(1, 1, 0.25, 18);
    const pondSpots = [
      ["i75-south", 0.18, -1], ["i75-south", 0.34, 1], ["i75-south", 0.52, -1],
      ["i75-south", 0.68, 1], ["i75-south", 0.86, -1],
      ["manatee-return", 0.22, 1], ["manatee-return", 0.44, -1],
      ["manatee-return", 0.62, 1], ["manatee-return", 0.8, -1],
    ];
    for (const [segId, f, side] of pondSpots) {
      const r = track.segRange(segId);
      const p = track.sampleAt(r.s0 + f * r.len, {});
      const lat = side * (115 + ((f * 997) % 90));
      const x = p.x + p.rx * lat, z = p.z + p.rz * lat;
      const rad = 26 + ((f * 613) % 30);
      const pond = new THREE.Mesh(pondGeo, pondMat);
      pond.position.set(x, p.y - 1.15, z);
      pond.scale.set(rad, 1, rad * 0.7);
      root.add(pond);
      for (let e = 0; e < 3; e++) {
        const eg = makeEgret();
        eg.position.set(x + (e - 1) * 15 + 6, p.y - 1.0, z + ((e * 37) % 12) - 6);
        eg.rotation.y = e * 2.1 + f * 9;
        root.add(eg);
        egrets.push({ mesh: eg, ph: e * 1.3 + f * 7 });
      }
    }
  }

  function buildConstruction(a) {
    const g = new THREE.Group();
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 1 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xc8b48a, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6a4a3a, roughness: 0.8 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(70, 0.5, 46), dirtMat);
    pad.position.y = 0.25;
    g.add(pad);
    // framed houses at different construction stages
    const stages = [
      { x: -20, z: -8, roof: false, walls: false },
      { x: 2, z: 10, roof: true, walls: false },
      { x: 22, z: -10, roof: true, walls: true },
    ];
    for (const st of stages) {
      if (st.walls) {
        const house = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 8), frameMat);
        house.position.set(st.x, 3.3, st.z);
        g.add(house);
      } else {
        for (const [cx, cz] of [[-6, -4], [6, -4], [-6, 4], [6, 4]]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), frameMat);
          post.position.set(st.x + cx, 3.3, st.z + cz);
          g.add(post);
        }
        const plate = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.3, 8.4), frameMat);
        plate.position.set(st.x, 6.4, st.z);
        g.add(plate);
      }
      if (st.roof) {
        const roof = new THREE.Mesh(new THREE.ConeGeometry(9, 3.4, 4), roofMat);
        roof.position.set(st.x, st.walls ? 8 : 7.6, st.z);
        roof.rotation.y = Math.PI / 4;
        g.add(roof);
      }
    }
    // tower crane
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xe8b21f, roughness: 0.6 });
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.6, 30, 1.6), craneMat);
    mast.position.set(-28, 15, 14);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(24, 1, 1), craneMat);
    jib.position.set(-17, 29.5, 14);
    const cjib = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 1.4), craneMat);
    cjib.position.set(-33, 29.5, 14);
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 12, 4),
      new THREE.MeshStandardMaterial({ color: 0x222222 }),
    );
    cable.position.set(-8, 23.5, 14);
    g.add(mast, jib, cjib, cable);
    g.position.set(a.x, a.y - 1.0, a.z);
    g.rotation.y = headingOf(a);
    root.add(g);
  }
  buildConstruction(at("i75-south", 0.36, -155));
  buildConstruction(at("i75-south", 0.74, 165));
  buildConstruction(at("manatee-return", 0.52, -160));

  // ---------------- vegetation: palms, mangroves, pines and oaks ----------------
  {
    const dummy = new THREE.Object3D();
    function scatter(segId, count, latMin, latMax, f0 = 0.04, f1 = 0.96) {
      const r = track.segRange(segId);
      const out = [];
      for (let i = 0; i < count; i++) {
        const s = r.s0 + (f0 + Math.random() * (f1 - f0)) * r.len;
        const p = track.sampleAt(s, {});
        const side = Math.random() < 0.5 ? -1 : 1;
        const lat = side * (latMin + Math.random() * (latMax - latMin));
        out.push({
          x: p.x + p.rx * lat, y: p.y - 1.2, z: p.z + p.rz * lat,
          rot: Math.random() * 7, lean: (Math.random() - 0.5) * 0.16,
          k: 0.75 + Math.random() * 0.5,
        });
      }
      return out;
    }

    // Palms: varied clusters, never identical rows.
    const palmSpots = [
      ...scatter("approach-s", 12, 30, 120),
      ...scatter("landfall", 46, 30, 170),
      ...scatter("stpete", 64, 45, 250),
      ...scatter("stpete-turn", 16, 45, 170),
      ...scatter("westshore", 14, 70, 220),
      ...scatter("junction", 8, 70, 170),
      ...scatter("i4-ybor", 12, 80, 230),
      ...scatter("i75-split", 6, 70, 170),
      ...scatter("i75-south", 34, 50, 230),
      ...scatter("exit-228", 10, 50, 170),
      ...scatter("manatee-return", 84, 45, 270),
      ...scatter("return-turn", 12, 45, 170),
      ...scatter("final-approach", 26, 30, 160),
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 7, 6);
    trunkGeo.translate(0, 3.5, 0);
    const trunkIM = new THREE.InstancedMesh(trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x8a7250, roughness: 0.95 }), palmSpots.length);
    const frondGeo = new THREE.BoxGeometry(3.9, 0.08, 0.62);
    frondGeo.translate(1.95, 0, 0);
    const frondIM = new THREE.InstancedMesh(frondGeo,
      new THREE.MeshStandardMaterial({ color: 0x3a7a34, roughness: 0.85, side: THREE.DoubleSide }), palmSpots.length * 6);
    palmSpots.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(sp.lean, sp.rot, sp.lean * 0.7);
      dummy.scale.setScalar(sp.k);
      dummy.updateMatrix();
      trunkIM.setMatrixAt(i, dummy.matrix);
      const topY = sp.y + 7 * sp.k;
      for (let f = 0; f < 6; f++) {
        dummy.position.set(sp.x, topY, sp.z);
        dummy.rotation.set(0, sp.rot + (f / 6) * Math.PI * 2, -0.45 - ((i + f) % 3) * 0.16);
        dummy.scale.setScalar(sp.k);
        dummy.updateMatrix();
        frondIM.setMatrixAt(i * 6 + f, dummy.matrix);
      }
    });
    trunkIM.instanceMatrix.needsUpdate = true;
    frondIM.instanceMatrix.needsUpdate = true;
    root.add(trunkIM, frondIM);

    // Mangroves along the water/urban transition.
    const mangSpots = [...scatter("landfall", 44, 22, 130, 0.1, 0.9), ...scatter("stpete", 26, 30, 150, 0.1, 0.9)];
    const mangGeo = new THREE.IcosahedronGeometry(3, 0);
    mangGeo.scale(1.35, 0.8, 1.35);
    const mangIM = new THREE.InstancedMesh(mangGeo,
      new THREE.MeshStandardMaterial({ color: 0x2e5230, roughness: 1 }), mangSpots.length);
    mangSpots.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y + 1.4, sp.z);
      dummy.rotation.set(0, sp.rot, 0);
      dummy.scale.setScalar(sp.k);
      dummy.updateMatrix();
      mangIM.setMatrixAt(i, dummy.matrix);
    });
    mangIM.instanceMatrix.needsUpdate = true;
    root.add(mangIM);

    // Pine and oak clusters through Brandon-Riverview and the return.
    const pineSpots = [
      ...scatter("i75-south", 90, 30, 260),
      ...scatter("exit-228", 16, 30, 150),
      ...scatter("manatee-return", 70, 30, 280),
    ];
    const pineTrunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 3, 5);
    pineTrunkGeo.translate(0, 1.5, 0);
    const pineTrunkIM = new THREE.InstancedMesh(pineTrunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), pineSpots.length);
    const pineGeo = new THREE.ConeGeometry(3.4, 9.5, 7);
    pineGeo.translate(0, 7.4, 0);
    const pineIM = new THREE.InstancedMesh(pineGeo,
      new THREE.MeshStandardMaterial({ color: 0x2a4a28, roughness: 1 }), pineSpots.length);
    const oakGeo = new THREE.SphereGeometry(3.4, 8, 6);
    oakGeo.scale(1.15, 0.72, 1.15);
    oakGeo.translate(0, 3.6, 0);
    const oakIM = new THREE.InstancedMesh(oakGeo,
      new THREE.MeshStandardMaterial({ color: 0x3a5a30, roughness: 1 }), pineSpots.length);
    pineSpots.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(0, sp.rot, 0);
      dummy.scale.setScalar(sp.k);
      dummy.updateMatrix();
      const isPine = i % 3 !== 0;
      pineTrunkIM.setMatrixAt(i, dummy.matrix);
      if (isPine) {
        pineIM.setMatrixAt(i, dummy.matrix);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        oakIM.setMatrixAt(i, dummy.matrix);
      } else {
        oakIM.setMatrixAt(i, dummy.matrix);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        pineIM.setMatrixAt(i, dummy.matrix);
      }
    });
    pineTrunkIM.instanceMatrix.needsUpdate = true;
    pineIM.instanceMatrix.needsUpdate = true;
    oakIM.instanceMatrix.needsUpdate = true;
    root.add(pineTrunkIM, pineIM, oakIM);
  }
  // ---------------- exit signage, gore cones, barricades, chevrons ----------------
  {
    const signCache = new Map();
    const guideTex = (e, arrow) => {
      const key = `${e.num}|${e.dest}|${arrow}`;
      if (!signCache.has(key)) signCache.set(key, makeGuideSign(e.num, e.dest, arrow));
      return signCache.get(key);
    };
    const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 5.4, 6);
    postGeo.translate(0, 2.7, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6a6e74, metalness: 0.6, roughness: 0.5 });
    const panelGeo = new THREE.PlaneGeometry(5.4, 2.7);

    // Advance warning and confirmation signs for every exit, direction-aware.
    for (const e of track.exits) {
      const dists = e.major ? [280, 95] : [240];
      for (const d of dists) {
        const s = e.s - d;
        if (s < 4) continue;
        const p = track.sampleAt(s, {});
        const side = e.side === "L" ? -1 : 1;
        const x = p.x + p.rx * 10.4 * side, z = p.z + p.rz * 10.4 * side;
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, p.y - 0.4, z);
        root.add(post);
        const panel = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ map: guideTex(e, e.kind === "route") }));
        panel.position.set(x, p.y + 4.5, z);
        panel.rotation.y = Math.atan2(-p.tx, -p.tz);
        root.add(panel);
      }
    }

    // Physical barriers at every blocked ramp: cones + striped barricade.
    const stripeTex = makeStripeTexture();
    stripeTex.wrapS = THREE.RepeatWrapping;
    stripeTex.repeat.set(2, 1);
    const barricadeMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.7 });
    const closedTex = makeLetterTexture("ROAD CLOSED", "#e8641b", "#141414", 60);
    const closedMat = new THREE.MeshBasicMaterial({ map: closedTex, side: THREE.DoubleSide });
    const coneGeo = new THREE.ConeGeometry(0.34, 0.95, 8);
    coneGeo.translate(0, 0.48, 0);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xe8641b, emissive: 0x5a2005, roughness: 0.6 });
    const coneSpots = [];
    const dummyB = new THREE.Object3D();
    for (const st of stubs) {
      const m = st.mouth;
      if (!m) continue;
      const perpX = m.dz, perpZ = -m.dx;
      for (let k = -2; k <= 2; k++) {
        coneSpots.push({ x: m.x + perpX * k * 2.1, y: m.y, z: m.z + perpZ * k * 2.1 });
      }
      const ry = Math.atan2(m.dx, m.dz);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 0.28), barricadeMat);
      bar.position.set(m.x, m.y + 0.9, m.z);
      bar.rotation.y = ry;
      bar.castShadow = true;
      root.add(bar);
      for (const k of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), postMat);
        leg.position.set(m.x + perpX * k, m.y + 0.75, m.z + perpZ * k);
        root.add(leg);
      }
      const cs = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.95), closedMat);
      cs.position.set(m.x, m.y + 2.0, m.z);
      cs.rotation.y = ry;
      root.add(cs);
    }
    const coneIM = new THREE.InstancedMesh(coneGeo, coneMat, coneSpots.length);
    coneSpots.forEach((c, i) => {
      dummyB.position.set(c.x, c.y, c.z);
      dummyB.rotation.set(0, 0, 0);
      dummyB.updateMatrix();
      coneIM.setMatrixAt(i, dummyB.matrix);
    });
    coneIM.instanceMatrix.needsUpdate = true;
    root.add(coneIM);

    // Yellow directional chevrons telegraphing every tight turn.
    for (const seg of track.segMeta) {
      if (seg.kind !== "A" || Math.abs(seg.deg) < 30) continue;
      const rightTurn = seg.deg > 0;
      const outSide = rightTurn ? -1 : 1;
      const tex = makeChevronTexture(rightTurn);
      const chGeo = new THREE.PlaneGeometry(1.7, 1.7);
      for (const f of [0.12, 0.5, 0.88]) {
        const s = seg.s0 + f * seg.len;
        const p = track.sampleAt(s, {});
        const x = p.x + p.rx * 10.8 * outSide, z = p.z + p.rz * 10.8 * outSide;
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, p.y - 0.4, z);
        post.scale.y = 0.42;
        root.add(post);
        const ch = new THREE.Mesh(chGeo, new THREE.MeshBasicMaterial({ map: tex }));
        ch.position.set(x, p.y + 2.5, z);
        ch.rotation.y = Math.atan2(-p.tx, -p.tz);
        root.add(ch);
      }
    }

    // Start/finish banner over the line.
    addGantry(track.startS + 26, makeBannerTexture(), 15, 2.8);
  }
  // ---------------- animation: ship, jet, birds, water, clouds ----------------
  const cloudGroup = root.userData.cloudGroup;
  return {
    root,
    update(t, dt) {
      // White cruise ship crossing under the main span. Time-based, so it
      // moves independently of player speed (even if the player stops).
      {
        const cp = track.sampleAt(crest, {});
        const u = (2 * Math.PI * t) / 210 - 0.718;
        const off = 750 * Math.sin(u);
        const sgn = Math.cos(u) >= 0 ? 1 : -1;
        ship.position.set(cp.x + cp.rx * off, 0, cp.z + cp.rz * off);
        ship.rotation.y = Math.atan2(cp.rx * sgn, cp.rz * sgn);
      }
      // Jet climbing and banking in a wide circle near TPA.
      if (jetMesh) {
        const a = t * 0.06;
        jetMesh.position.set(
          jetState.cx + Math.cos(a) * 420,
          130 + 100 * Math.sin(t * 0.05),
          jetState.cz + Math.sin(a) * 420,
        );
        jetMesh.rotation.set(0, -a, 0.42);
      }
      // Pelicans and seabirds gliding in circles with a slow flap.
      for (const b of birds) {
        const a = b.sp * t + b.ph;
        b.mesh.position.set(
          b.cx + Math.cos(a) * b.r,
          b.y + Math.sin(t * 0.7 + b.ph) * 2.2,
          b.cz + Math.sin(a) * b.r,
        );
        b.mesh.rotation.y = -a;
        const f = Math.sin(t * 4.2 + b.ph) * 0.42;
        b.mesh.userData.wings[0].rotation.z = f;
        b.mesh.userData.wings[1].rotation.z = -f;
      }
      // Egrets sway gently.
      for (const e of egrets) {
        e.mesh.rotation.z = Math.sin(t * 0.9 + e.ph) * 0.05;
      }
      // Moving water highlights and drifting clouds.
      if (sparkleTex) {
        sparkleTex.offset.x = (t * 0.004) % 1;
        sparkleTex.offset.y = (t * 0.0016) % 1;
      }
      if (cloudGroup) cloudGroup.rotation.y = t * 0.0016;
    },
  };
}