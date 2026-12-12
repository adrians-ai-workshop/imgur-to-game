// cars.js - hero car and rival meshes.
// Every car is an extruded coupe silhouette with a sculpted bevel, glass
// greenhouse, aero parts, rotating wheels with spoke rims, lit brake lamps,
// exhaust flames and a Florida-style plate. Rivals vary spoiler, stripes,
// rims and numbers - not just paint.

import * as THREE from "../vendor/three.module.min.js";

export const LIVERIES = [
  { name: "Sunshine",    body: 0xff7a18, accent: 0xffffff, rim: 0xdcdce0, spoiler: "wing", stripes: 2, number: 7 },
  { name: "Bayfront",    body: 0x18b8c8, accent: 0x0e2a33, rim: 0x23252b, spoiler: "lip",  stripes: 1, number: 12 },
  { name: "Gulf Breeze", body: 0xd81f4e, accent: 0xffe9ee, rim: 0xcfd2d8, spoiler: "wing", stripes: 2, number: 3 },
  { name: "Mangrove",    body: 0x3fa33c, accent: 0x123314, rim: 0x30343a, spoiler: "duck", stripes: 0, number: 21 },
  { name: "Skyway Gold", body: 0xf2b21f, accent: 0x3a2a05, rim: 0xe4e6ea, spoiler: "lip",  stripes: 1, number: 9 },
  { name: "Midtown",     body: 0x7a3ff2, accent: 0x1c0f3d, rim: 0x26282e, spoiler: "wing", stripes: 2, number: 4 },
  { name: "Causeway",    body: 0x2464d8, accent: 0xdfe9ff, rim: 0xb9bec6, spoiler: "duck", stripes: 1, number: 16 },
  { name: "Old Salt",    body: 0xb9c0c8, accent: 0x2a2f36, rim: 0x8d939b, spoiler: "lip",  stripes: 0, number: 30 },
];

let spokeTex = null;
function getSpokeTexture() {
  if (spokeTex) return spokeTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  g.fillStyle = "#1a1c20";
  g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
  g.fillStyle = "#c9ccd2";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.save();
    g.translate(64, 64); g.rotate(a);
    g.beginPath();
    g.moveTo(-9, 0); g.lineTo(-14, -52); g.lineTo(14, -52); g.lineTo(9, 0);
    g.closePath(); g.fill();
    g.restore();
  }
  g.fillStyle = "#e8eaee";
  g.beginPath(); g.arc(64, 64, 15, 0, 7); g.fill();
  g.fillStyle = "#5a5e66";
  g.beginPath(); g.arc(64, 64, 7, 0, 7); g.fill();
  spokeTex = new THREE.CanvasTexture(cv);
  spokeTex.colorSpace = THREE.SRGBColorSpace;
  return spokeTex;
}

let plateTex = null;
function getPlateTexture() {
  if (plateTex) return plateTex;
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 100;
  const g = cv.getContext("2d");
  g.fillStyle = "#f2f1e8";
  g.fillRect(0, 0, 256, 100);
  g.strokeStyle = "#2050a0"; g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 94);
  g.fillStyle = "#2050a0";
  g.font = "bold 26px Arial";
  g.textAlign = "center";
  g.fillText("FLORIDA", 128, 34);
  g.fillStyle = "#c8102e";
  g.font = "bold 15px Arial";
  g.fillText("SUNSHINE STATE", 128, 56);
  g.fillStyle = "#1a1a1a";
  g.font = "bold 30px Arial";
  g.fillText("TBR 0451", 128, 88);
  plateTex = new THREE.CanvasTexture(cv);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  return plateTex;
}

const numberTexCache = new Map();
function getNumberTexture(n) {
  if (numberTexCache.has(n)) return numberTexCache.get(n);
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  g.fillStyle = "#f4f4f0";
  g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
  g.strokeStyle = "#1a1a1a"; g.lineWidth = 5;
  g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke();
  g.fillStyle = "#141414";
  g.font = "bold 64px Arial";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(String(n), 64, 70);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  numberTexCache.set(n, tex);
  return tex;
}
export function buildCar(livIndex) {
  const liv = LIVERIES[livIndex % LIVERIES.length];
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: liv.body, metalness: 0.55, roughness: 0.3, envMapIntensity: 1.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: liv.accent, metalness: 0.4, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17181c, metalness: 0.4, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0d1218, metalness: 0.9, roughness: 0.12, envMapIntensity: 1.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0x8d939b, metalness: 0.95, roughness: 0.3 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x3a0503, emissive: 0xff2200, emissiveIntensity: 0.15, roughness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xd8d4c0, emissive: 0xfff4d0, emissiveIntensity: 1.1, roughness: 0.3 });

  function box(w, h, d, mat, x, y, z, rx = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    group.add(m);
    return m;
  }

  // Lower body: extruded side profile with a rounded bevel (sculpted fenders).
  const bp = [
    [2.3, 0.16], [2.34, 0.52], [1.55, 0.66], [0.55, 0.74],
    [-1.5, 0.9], [-2.28, 0.84], [-2.34, 0.55], [-2.3, 0.16],
  ];
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(bp[0][0], bp[0][1]);
  for (let i = 1; i < bp.length; i++) bodyShape.lineTo(bp[i][0], bp[i][1]);
  bodyShape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.7, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2, curveSegments: 2,
  });
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.translate(0.85, 0, 0);
  const body = new THREE.Mesh(bodyGeo, paint);
  body.castShadow = true;
  group.add(body);

  // Glass greenhouse sitting on the beltline.
  const gp = [[0.55, 0.72], [0.05, 1.16], [-0.75, 1.2], [-1.5, 0.92], [-1.42, 0.72]];
  const gShape = new THREE.Shape();
  gShape.moveTo(gp[0][0], gp[0][1]);
  for (let i = 1; i < gp.length; i++) gShape.lineTo(gp[i][0], gp[i][1]);
  gShape.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gShape, {
    depth: 1.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 1, curveSegments: 2,
  });
  gGeo.rotateY(-Math.PI / 2);
  gGeo.translate(0.75, 0, 0);
  group.add(new THREE.Mesh(gGeo, glass));

  // Body-colour roof panel over the glass.
  box(1.44, 0.07, 0.86, paint, 0, 1.185, -0.35, 0.05);

  // Racing stripes.
  const stripeXs = liv.stripes === 2 ? [-0.28, 0.28] : liv.stripes === 1 ? [0] : [];
  for (const dx of stripeXs) {
    const w = liv.stripes === 1 ? 0.3 : 0.17;
    box(w, 0.02, 1.5, accentMat, dx, 0.715, 1.35, 0.08);           // hood
    box(w, 0.02, 0.8, accentMat, dx, 1.23, -0.35, 0.05);            // roof
    box(w, 0.02, 0.9, accentMat, dx, 0.915, -1.85, -0.07);          // tail deck
  }

  // Aero and trim.
  box(1.95, 0.05, 0.55, dark, 0, 0.13, 2.1);                        // front splitter
  box(0.09, 0.14, 2.5, dark, -0.93, 0.17, 0);                       // skirts
  box(0.09, 0.14, 2.5, dark, 0.93, 0.17, 0);
  box(1.7, 0.2, 0.45, dark, 0, 0.2, -2.2);                          // diffuser
  box(0.04, 0.16, 0.5, dark, -0.5, 0.2, -2.24);
  box(0.04, 0.16, 0.5, dark, 0, 0.2, -2.24);
  box(0.04, 0.16, 0.5, dark, 0.5, 0.2, -2.24);
  for (const sx of [-0.45, 0.45]) {                                 // exhausts
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.24, 10), chrome);
    ex.geometry.rotateX(Math.PI / 2);
    ex.position.set(sx, 0.32, -2.3);
    group.add(ex);
  }
  // Spoiler variants.
  if (liv.spoiler === "wing") {
    box(0.07, 0.34, 0.14, dark, -0.62, 1.02, -2.02);
    box(0.07, 0.34, 0.14, dark, 0.62, 1.02, -2.02);
    box(1.92, 0.07, 0.52, paint, 0, 1.22, -2.08, -0.12);
    box(0.03, 0.24, 0.52, dark, -0.96, 1.2, -2.08);
    box(0.03, 0.24, 0.52, dark, 0.96, 1.2, -2.08);
  } else if (liv.spoiler === "lip") {
    box(1.72, 0.09, 0.28, dark, 0, 0.93, -2.12, -0.15);
  } else {
    box(1.62, 0.13, 0.34, paint, 0, 0.95, -2.16, -0.3);
  }
  // Mirrors.
  box(0.16, 0.09, 0.2, paint, -1.0, 0.98, 0.42);
  box(0.16, 0.09, 0.2, paint, 1.0, 0.98, 0.42);
  // Lights and plate.
  box(0.42, 0.1, 0.06, headMat, -0.62, 0.55, 2.31);
  box(0.42, 0.1, 0.06, headMat, 0.62, 0.55, 2.31);
  box(1.55, 0.1, 0.05, brakeMat, 0, 0.79, -2.33);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.17),
    new THREE.MeshStandardMaterial({ map: getPlateTexture(), roughness: 0.5 }));
  plate.position.set(0, 0.5, -2.38);
  plate.rotation.y = Math.PI;
  group.add(plate);
  const numMat = new THREE.MeshStandardMaterial({ map: getNumberTexture(liv.number), roughness: 0.5 });
  const nl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), numMat);
  nl.position.set(-0.97, 0.55, 0.1); nl.rotation.y = -Math.PI / 2;
  const nr = nl.clone(); nr.position.x = 0.97; nr.rotation.y = Math.PI / 2;
  group.add(nl, nr);
  // Wheels: rotating tires with spoke rims; fronts steer via pivots.
  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.27, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ map: getSpokeTexture(), color: liv.rim, metalness: 0.8, roughness: 0.35 });
  const rimGeo = new THREE.CircleGeometry(0.25, 18);
  const wheels = [];
  const pivots = [];
  function addWheel(x, z, front) {
    const w = new THREE.Mesh(tireGeo, tireMat);
    w.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.x = x < 0 ? -0.145 : 0.145;
    rim.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    w.add(rim);
    if (front) {
      const piv = new THREE.Group();
      piv.position.set(x, 0.37, z);
      piv.add(w);
      group.add(piv);
      pivots.push(piv);
    } else {
      w.position.set(x, 0.37, z);
      group.add(w);
    }
    wheels.push(w);
  }
  addWheel(-0.88, 1.42, true);
  addWheel(0.88, 1.42, true);
  addWheel(-0.88, -1.45, false);
  addWheel(0.88, -1.45, false);

  // Boost flames at the exhausts.
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffa030, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const flames = [];
  for (const sx of [-0.45, 0.45]) {
    const fg = new THREE.ConeGeometry(0.085, 0.55, 8);
    fg.rotateX(-Math.PI / 2);
    fg.translate(0, 0, -0.275);
    const f = new THREE.Mesh(fg, flameMat);
    f.position.set(sx, 0.32, -2.42);
    f.visible = false;
    group.add(f);
    flames.push(f);
  }

  let spin = 0;
  return {
    group,
    liv,
    update(dt, speed, steer, braking, boosting, time) {
      spin += (speed / 0.37) * dt;
      for (const w of wheels) w.rotation.x = spin;
      for (const p of pivots) p.rotation.y = -steer * 0.4;
      brakeMat.emissiveIntensity = braking ? 2.8 : 0.15;
      for (const f of flames) {
        f.visible = boosting;
        if (boosting) f.scale.set(1, 1, 0.75 + 0.5 * Math.abs(Math.sin(time * 47)));
      }
    },
  };
}