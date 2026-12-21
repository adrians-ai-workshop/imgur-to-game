/* Duskmere actors: articulated box-built heroes, townsfolk, creatures and treasure. */
(function () {
  const DM = window.DM;
  const M4 = DM.M4;
  let cube, cone, ball;

  function init(renderer) {
    let b = new DM.Builder();
    b.box(0, -0.5, 0, 1, 1, 1, 1, 0);
    cube = renderer.mesh(b);
    b = new DM.Builder();
    b.cylinder(0, -0.5, 0, 0.5, 1, 1, 0, 7, 0);
    cone = renderer.mesh(b);
    b = new DM.Builder();
    let s = 5;
    b.blob(0, 0, 0, 0.5, 0.5, 0.5, 1, 0, () => ((s = (s * 75) % 65537) / 65537), 8, 6);
    ball = renderer.mesh(b);
  }

  // a tiny transform stack that emits draw calls
  function rig(draws, x, y, z, yaw, scale = 1, flash = 0) {
    let m = M4.scale(M4.rotY(M4.translate(M4.ident(), x, y, z), yaw), scale, scale, scale);
    const stack = [];
    const emit = (mesh, px, py, pz, sx, sy, sz, shade, mat, noShadow) =>
      draws.push({ mesh, model: M4.scale(M4.translate(m, px, py, pz), sx, sy, sz), shade, mat, flash: flash + 0.07, noShadow });
    return {
      push() { stack.push(m); return this; },
      pop() { m = stack.pop(); return this; },
      move(px, py, pz) { m = M4.translate(m, px, py, pz); return this; },
      rx(a) { m = M4.rotX(m, a); return this; },
      ry(a) { m = M4.rotY(m, a); return this; },
      rz(a) { m = M4.rotZ(m, a); return this; },
      box(px, py, pz, sx, sy, sz, shade, mat = 0, ns) { emit(cube, px, py, pz, sx, sy, sz, shade, mat, ns); return this; },
      cone(px, py, pz, sx, sy, sz, shade, mat = 0, ns) { emit(cone, px, py, pz, sx, sy, sz, shade, mat, ns); return this; },
      ball(px, py, pz, sx, sy, sz, shade, mat = 0, ns) { emit(ball, px, py, pz, sx, sy, sz, shade, mat, ns); return this; },
    };
  }

  function legs(g, swing, spread, len, w, shade) {
    for (const s of [-1, 1]) {
      g.push().move(s * spread, len, 0).rx(swing * s);
      g.box(0, -len / 2, 0, w, len, w, shade);
      g.box(0, -len + 0.08, 0.08, w * 1.15, 0.18, w * 1.5, shade * 0.6);
      g.pop();
    }
  }

  function hero(draws, p, gear, t) {
    const { SWORDS, ARMORS, SHIELDS } = DM.data;
    const sw = SWORDS[gear.sword], ar = ARMORS[gear.armor], sh = SHIELDS[gear.shield];
    const g = rig(draws, p.x, p.y, p.z, p.face, 1, p.flash > 0 ? 0.35 : 0);
    if (p.roll > 0) g.move(0, 0.7, 0).rx((1 - p.roll / 0.4) * Math.PI * 2).move(0, -0.7, 0);
    const walk = Math.sin(p.step) * p.moving * 0.8;
    legs(g, walk, 0.17, 0.82, 0.24, 0.18);
    g.push().move(0, 0.82 + Math.abs(Math.cos(p.step)) * 0.05 * p.moving, 0);
    const attack = p.attack > 0 ? 1 - p.attack / p.attackTime : -1;
    if (attack >= 0) g.ry(Math.sin(attack * Math.PI) * (p.combo === 1 ? 0.45 : -0.45));
    g.box(0, 0.36, 0, 0.62, 0.72, 0.36, ar.shade);
    g.box(0, 0.04, 0, 0.66, 0.11, 0.4, 0.12);
    if (gear.armor >= 2) for (const s of [-1, 1]) g.ball(s * 0.38, 0.66, 0, 0.3, 0.26, 0.34, ar.shade + 0.08);
    // cloak
    g.push().move(0, 0.68, -0.22).rx(0.18 + p.moving * 0.35 + Math.sin(t * 3) * 0.04);
    g.box(0, -0.5, -0.02, 0.58, 1.02, 0.08, 0.72);
    g.box(0, -0.96, -0.025, 0.6, 0.1, 0.09, 0.95);
    g.pop();
    // head
    g.ball(0, 0.96, 0, 0.44, 0.46, 0.44, 0.88);
    for (const s of [-1, 1]) g.box(s * 0.09, 0.98, 0.21, 0.05, 0.07, 0.04, 0.05);
    if (ar.helm) {
      g.ball(0, 1.09, -0.01, 0.52, 0.36, 0.52, ar.shade);
      g.box(0, 1.34, -0.02, 0.08, 0.2, 0.34, 0.9);
    } else {
      g.ball(0, 1.1, -0.03, 0.5, 0.32, 0.5, 0.14);
    }
    // sword arm (right side is -x when facing +z)
    let ax = -walk * 0.6, ay = 0, az = 0;
    if (attack >= 0) {
      const a = attack < 0.3 ? -(attack / 0.3) : -1 + ((attack - 0.3) / 0.35);
      if (p.combo === 2) ax = attack < 0.3 ? -2.8 * (attack / 0.3) : Math.max(-2.8 + (attack - 0.3) * 8, -0.3);
      else {
        ax = -1.45;
        ay = (p.combo === 1 ? -1 : 1) * Math.max(-1.3, Math.min(1.3, a * 1.5));
      }
    }
    g.push().move(-0.42, 0.62, 0).ry(ay).rx(ax).rz(az);
    g.box(0, -0.3, 0, 0.18, 0.62, 0.2, ar.shade * 0.9);
    g.box(0, -0.63, 0, 0.16, 0.14, 0.18, 0.8);
    g.move(0, -0.64, 0.05).rx(attack >= 0 ? -0.15 : 0.75);
    g.box(0, 0, 0.14, 0.34, 0.08, 0.08, 0.25);
    g.box(0, 0, -0.02, 0.08, 0.08, 0.24, 0.15);
    g.box(0, 0, 0.18 + sw.len / 2, 0.1, 0.045, sw.len, sw.blade, sw.glow ? 10 : 0);
    g.cone(0, 0, 0.18 + sw.len + 0.08, 0.1, 0.01, 0.16, sw.blade);
    g.pop();
    // shield arm
    g.push().move(0.42, 0.62, 0).rx(p.blocking ? -1.25 : walk * 0.6);
    g.box(0, -0.3, 0, 0.18, 0.62, 0.2, ar.shade * 0.9);
    g.pop();
    g.push();
    if (p.blocking) g.move(0.08, 0.5, 0.56).ry(-0.12);
    else g.move(0.56, 0.26, 0.04).ry(Math.PI / 2 - 0.15);
    g.box(0, 0.06, 0, sh.w, sh.w * 0.9, 0.1, sh.shade, gear.shield === 0 ? 7 : 0);
    g.push().move(0, -sh.w * 0.39, 0).rz(Math.PI / 4).box(0, 0, 0, sh.w * 0.7, sh.w * 0.7, 0.095, sh.shade, gear.shield === 0 ? 7 : 0).pop();
    g.box(0, 0.06, 0.065, 0.11, sh.w * 0.9, 0.04, gear.shield ? 0.2 : 0.6);
    g.ball(0, 0.1, 0.08, 0.2, 0.2, 0.12, 0.9);
    g.pop();
    g.pop();
  }

  function person(draws, n, t) {
    const s = n.small ? 0.68 : 1;
    const g = rig(draws, n.x, n.y, n.z, n.face, s);
    const walk = Math.sin(t * 7 + n.phase) * n.moving * 0.6;
    const robe = n.id === "sister" || n.id === "king" || n.id === "villager2" || n.id === "miller";
    if (robe) g.cone(0, 0.8, 0, 0.95, 1.7, 0.95, n.shade * 0.85);
    else legs(g, walk, 0.16, 0.8, 0.22, 0.2);
    g.push().move(0, 0.8 + Math.sin(t * 2 + n.phase) * 0.015, 0);
    g.box(0, 0.36, 0, 0.56, 0.72, 0.34, n.shade);
    for (const k of [-1, 1]) {
      g.push().move(k * 0.37, 0.66, 0).rx(-walk * k);
      g.box(0, -0.3, 0, 0.16, 0.62, 0.18, n.shade * 0.8);
      g.pop();
    }
    g.ball(0, 0.95, 0, 0.42, 0.46, 0.42, 0.88);
    for (const k of [-1, 1]) g.box(k * 0.085, 0.97, 0.2, 0.05, 0.07, 0.04, 0.05);
    if (n.hat === "helm") { g.ball(0, 1.1, 0, 0.52, 0.34, 0.52, 0.6); g.box(0, 1.33, 0, 0.07, 0.2, 0.3, 0.3); }
    else if (n.hat === "crown") {
      g.box(0, 1.17, 0, 0.36, 0.1, 0.36, 0.9, 12);
      for (const k of [-1, 0, 1]) g.cone(k * 0.13, 1.29, 0.12, 0.09, 0.16, 0.09, 0.9, 12);
      g.box(0, 0.68, 0.19, 0.4, 0.28, 0.05, 0.95);
    } else if (n.hat === "hood") { g.cone(0, 1.22, -0.03, 0.62, 0.5, 0.62, n.shade); }
    else g.ball(0, 1.1, -0.04, 0.47, 0.3, 0.47, n.id === "villager" ? 0.55 : 0.14);
    if (n.id === "smith") { g.box(0, 0.78, 0.17, 0.3, 0.22, 0.14, 0.15); g.box(0, 0.2, 0.19, 0.48, 0.66, 0.04, 0.12); }
    if (n.id === "captain") {
      g.box(-0.55, 0.5, 0.1, 0.07, 2.3, 0.07, 0.2);
      g.cone(-0.55, 1.77, 0.1, 0.18, 0.34, 0.18, 0.9);
    }
    if (n.id === "fisher") {
      g.push().move(0.3, 0.3, 0.35).rx(0.95);
      g.box(0, 0.9, 0, 0.05, 2.2, 0.05, 0.25);
      g.pop();
    }
    g.pop();
  }

  function creature(draws, e, t) {
    const spawn = Math.min(1, e.age / 0.8);
    const die = e.dead > 0 ? Math.max(0, 1 - e.dead / 0.6) : 1;
    const lift = e.kind === "griffin" ? e.alt : 0;
    const g = rig(draws, e.x, e.y + lift - (1 - spawn) * 1.4, e.z, e.face, die, e.flash > 0 ? 0.45 : 0.05);
    const walk = Math.sin(e.step) * e.moving;
    const wind = e.windup > 0 ? 1 - e.windup / e.def.windup : 0;
    const strike = e.strike > 0 ? e.strike / 0.25 : 0;
    const arm = wind ? -2.4 * wind : strike ? -0.4 - strike : walk * 0.7;
    if (e.kind === "imp") {
      legs(g, walk, 0.14, 0.42, 0.14, 0.14);
      g.push().move(0, 0.62, 0).rx(0.25 + wind * -0.4 + strike * 0.6);
      g.ball(0, 0.1, 0, 0.55, 0.6, 0.45, 0.2);
      g.ball(0, 0.52, 0.06, 0.5, 0.44, 0.46, 0.3);
      for (const s of [-1, 1]) {
        g.box(s * 0.11, 0.55, 0.29, 0.1, 0.08, 0.04, 1, 11);
        g.push().move(s * 0.24, 0.72, 0).rz(-s * 0.7).cone(0, 0.12, 0, 0.14, 0.4, 0.14, 0.7).pop();
        g.push().move(s * 0.33, 0.22, 0).rx(arm).box(0, -0.25, 0, 0.11, 0.5, 0.11, 0.2).pop();
        g.push().move(s * 0.22, 0.25, -0.2).ry(s * (0.5 + Math.sin(t * 14) * 0.5)).box(s * 0.3, 0.1, 0, 0.55, 0.35, 0.03, 0.12).pop();
      }
      g.pop();
    } else if (e.kind === "wolf") {
      legs(g, walk, 0.28, 0.85, 0.28, 0.2);
      g.push().move(0, 0.85, 0).rx(0.4 - wind * 0.6 + strike * 0.5);
      g.ball(0, 0.55, 0, 1.15, 1, 0.8, 0.22, 6);
      g.ball(0, 0.15, -0.05, 0.7, 0.6, 0.55, 0.18);
      g.push().move(0, 1.08, 0.3).rx(-0.3);
      g.ball(0, 0, 0, 0.55, 0.52, 0.55, 0.28, 6);
      g.box(0, -0.08, 0.34, 0.26, 0.22, 0.4, 0.25);
      g.box(0, -0.22, 0.34, 0.2, 0.06, 0.34, 0.9);
      for (const s of [-1, 1]) {
        g.box(s * 0.14, 0.07, 0.27, 0.11, 0.07, 0.04, 1, 11);
        g.cone(s * 0.19, 0.36, -0.04, 0.18, 0.36, 0.14, 0.2);
      }
      g.pop();
      for (const s of [-1, 1]) {
        g.push().move(s * 0.66, 0.8, 0.05).rx(arm - 0.2);
        g.box(0, -0.45, 0, 0.26, 0.95, 0.28, 0.2);
        for (const k of [-1, 0, 1]) g.cone(k * 0.09, -1, 0.06, 0.07, -0.25, 0.07, 0.95);
        g.pop();
      }
      g.pop();
      g.push().move(0, 0.95, -0.45).rx(-0.9 + Math.sin(t * 5) * 0.15).box(0, 0, -0.35, 0.18, 0.18, 0.75, 0.18).pop();
    } else if (e.kind === "wraith") {
      const bob = Math.sin(t * 2.4 + e.phase) * 0.18 + 0.35;
      g.move(0, bob, 0);
      g.cone(0, 0.85, 0, 1.15, 1.7, 1.15, 0.26);
      g.cone(0, 0.2, -0.25, 0.5, -0.9, 0.5, 0.18);
      g.cone(0, 1.95, 0, 0.8, 0.95, 0.8, 0.14);
      g.box(0, 1.72, 0.22, 0.34, 0.36, 0.12, 0.03);
      for (const s of [-1, 1]) {
        g.box(s * 0.08, 1.77, 0.29, 0.09, 0.09, 0.04, 1, 12);
        g.push().move(s * 0.45, 1.45, 0.05).rx(arm - 0.9).rz(s * 0.2);
        g.box(0, -0.38, 0, 0.14, 0.8, 0.14, 0.24);
        g.box(0, -0.86, 0, 0.12, 0.2, 0.1, 0.95);
        g.pop();
      }
    } else if (e.kind === "troll") {
      legs(g, walk * 0.6, 0.5, 1.05, 0.55, 0.3);
      g.push().move(0, 1.05, 0).rx(0.15 - wind * 0.45 + strike * 0.55);
      g.ball(0, 0.75, 0, 2, 1.8, 1.4, 0.45, 6);
      g.ball(0, 0.55, 0.35, 1.3, 1.1, 0.9, 0.6);
      g.ball(0, 1.85, 0.35, 0.8, 0.72, 0.72, 0.42);
      for (const s of [-1, 1]) {
        g.box(s * 0.17, 1.92, 0.7, 0.13, 0.1, 0.05, 1, 11);
        g.cone(s * 0.2, 1.65, 0.68, 0.12, 0.34, 0.12, 0.95);
        g.push().move(s * 1.1, 1.3, 0).rx(s < 0 ? arm : walk * -0.5).rz(s * 0.15);
        g.box(0, -0.72, 0, 0.44, 1.5, 0.48, 0.38);
        g.ball(0, -1.5, 0, 0.6, 0.55, 0.6, 0.34);
        if (s < 0) g.push().move(0, -1.5, 0.3).rx(1.3).cone(0, 0.75, 0, 0.6, -1.7, 0.6, 0.2, 7).pop();
        g.pop();
      }
      g.pop();
    } else if (e.kind === "griffin") {
      const flap = Math.sin(t * (e.alt > 0.4 ? 9 : 4)) * (e.alt > 0.4 ? 0.7 : 0.25);
      legs(g, walk, 0.3, 0.7, 0.2, 0.7);
      g.push().move(0, 1, 0).rx(-wind * 0.5 + strike * 0.45);
      g.ball(0, 0, -0.15, 0.95, 0.85, 1.7, 0.45, 6);
      g.ball(0, 0.4, 0.62, 0.7, 0.75, 0.6, 0.85, 6);
      g.ball(0, 0.88, 0.85, 0.5, 0.5, 0.5, 0.95);
      g.push().move(0, 0.82, 1.14).rx(Math.PI / 2 + 0.3).cone(0, 0.08, 0, 0.26, 0.42, 0.26, 0.55, 12).pop();
      for (const s of [-1, 1]) {
        g.box(s * 0.15, 0.95, 1.07, 0.08, 0.08, 0.05, 1, 11);
        g.push().move(s * 0.4, 0.35, -0.1).rz(s * (flap + 0.15));
        g.box(s * 0.75, 0, 0, 1.5, 0.09, 0.85, 0.3, 6);
        g.push().move(s * 1.5, 0, 0).rz(s * flap * 0.8).box(s * 0.65, 0, -0.15, 1.35, 0.07, 0.6, 0.65, 6).pop();
        g.pop();
      }
      g.push().move(0, 0.1, -1).rx(0.4 + Math.sin(t * 3) * 0.2).box(0, 0, -0.45, 0.13, 0.13, 0.95, 0.4).ball(0, 0, -0.98, 0.3, 0.3, 0.3, 0.2).pop();
      g.pop();
    } else if (e.kind === "dragon") {
      const flap = Math.sin(t * 2.2) * 0.3;
      legs(g, walk * 0.5, 1.2, 1.4, 0.65, 0.2);
      g.push().move(0, 2, 0);
      g.ball(0, 0, -0.3, 2.9, 2.3, 4.4, 0.24, 2);
      g.ball(0, -0.3, 0.6, 2, 1.8, 2.6, 0.55, 2);
      for (let i = 0; i < 6; i++) g.cone(0, 1.25 - Math.abs(i - 2.5) * 0.12, 0.9 - i * 0.65, 0.3, 0.8, 0.45, 0.85);
      // neck and head
      const rear = -wind * 0.55 + strike * 0.5;
      g.push().move(0, 0.4, 1.5).rx(-0.65 + rear);
      for (let i = 0; i < 4; i++) g.ball(0, 0, 0.35 + i * 0.55, 1.15 - i * 0.12, 1.05 - i * 0.1, 0.9, 0.26, 2);
      g.move(0, 0, 2.75).rx(0.75);
      g.ball(0, 0, 0, 1.15, 0.85, 1.2, 0.3, 2);
      g.box(0, -0.02, 0.85, 0.62, 0.34, 1, 0.25, 2);
      g.push().move(0, -0.28, 0.35).rx(wind * 0.6 + strike * 0.5).box(0, -0.05, 0.4, 0.55, 0.16, 0.95, 0.2).pop();
      if (strike || wind > 0.7) g.ball(0, -0.25, 1.35, 0.4, 0.3, 0.4, 1, 13, true);
      for (const s of [-1, 1]) {
        g.box(s * 0.36, 0.2, 0.5, 0.2, 0.13, 0.1, 1, 11);
        g.push().move(s * 0.38, 0.4, -0.3).rx(-1.1).cone(0, 0.45, 0, 0.24, 1.1, 0.24, 0.9).pop();
      }
      g.pop();
      for (const s of [-1, 1]) {
        g.push().move(s * 1.1, 0.8, -0.2).rz(s * (0.35 + flap));
        g.box(s * 1.8, 0.05, 0.6, 3.6, 0.2, 0.22, 0.2);
        g.box(s * 1.7, 0, -0.35, 3.3, 0.07, 1.8, 0.14);
        g.push().move(s * 3.55, 0.05, 0.6).rz(-s * (0.5 - flap)).box(s * 1.3, 0, 0, 2.6, 0.14, 0.16, 0.2)
          .box(s * 1.1, -0.02, -0.75, 2.2, 0.05, 1.4, 0.16).pop();
        g.pop();
      }
      g.push().move(0, -0.2, -2.3).ry(Math.sin(t * 1.4) * 0.25);
      for (let i = 0; i < 6; i++) g.ball(0, -i * 0.22, -i * 0.65, 1 - i * 0.13, 0.85 - i * 0.11, 1, 0.24, 2);
      g.cone(0, -1.1, -4, 0.7, 0.6, 0.15, 0.85);
      g.pop();
      g.pop();
    }
  }

  function chest(draws, c, t) {
    const g = rig(draws, c.x, c.y, c.z, c.face);
    g.box(0, 0.3, 0, 1.1, 0.6, 0.7, 0.32, 7);
    for (const s of [-0.42, 0.42]) g.box(s, 0.3, 0, 0.12, 0.63, 0.73, 0.9, 12);
    g.push().move(0, 0.6, -0.35).rx(c.open ? -1.9 : 0);
    g.box(0, 0.13, 0.35, 1.12, 0.26, 0.72, 0.4, 7);
    g.box(0, 0.13, 0.35, 0.14, 0.28, 0.75, 0.9, 12);
    g.pop();
    if (!c.open) g.box(0, 0.55, 0.37, 0.2, 0.22, 0.06, 1, 12).ball(0, 1.45 + Math.sin(t * 3) * 0.12, 0, 0.16, 0.24, 0.16, 1, 12, true);
  }

  function loot(draws, l, t) {
    const g = rig(draws, l.x, l.y + 0.25 + Math.sin(t * 4 + l.phase) * 0.08, l.z, t * 3 + l.phase);
    if (l.kind === "gem") g.rz(Math.PI / 4).box(0, 0, 0, 0.28, 0.28, 0.2, 1, 12, true);
    else g.box(0, 0, 0, 0.3, 0.3, 0.07, 1, 12, true);
  }

  DM.actors = { init, rig, hero, person, creature, chest, loot };
})();
