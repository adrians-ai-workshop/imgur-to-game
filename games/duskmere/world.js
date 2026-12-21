/* Duskmere world: river town, bridges, castle hill, wilds, colliders and lamps. */
(function () {
  const DM = window.DM;

  let seed = 1977;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const R = (a, b) => a + rnd() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  const SIZE = 132;
  const riverX = (z) => 4 * Math.sin(z / 25);
  const BRIDGES = [{ z: 10, halfW: 2.6 }, { z: -34, halfW: 2.2 }, { z: 72, halfW: 2 }];
  const BRIDGE_REACH = 9.5;
  const CASTLE = { x: -52, z: -82, h: 6, inner: 25, outer: 40 };

  function groundHeight(x, z) {
    const dc = Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z));
    let h = CASTLE.h * smooth((CASTLE.outer - dc) / (CASTLE.outer - CASTLE.inner));
    const dr = Math.abs(x - riverX(z));
    if (dr < 8) h = Math.min(h, -1.9 + 1.9 * smooth((dr - 4.6) / 3.2));
    // rolling hills around the rim
    const rim = Math.max(Math.abs(x), Math.abs(z)) - 100;
    if (rim > 0 && dr > 12) h += rim * 0.22 + Math.sin(x * 0.11) * Math.sin(z * 0.13) * rim * 0.08;
    return h;
  }

  function bridgeAt(x, z) {
    for (const b of BRIDGES) {
      const dx = x - riverX(b.z);
      if (Math.abs(z - b.z) <= b.halfW && Math.abs(dx) <= BRIDGE_REACH) return { b, dx };
    }
    return null;
  }
  const deckHeight = (dx) => 2.1 * Math.max(0, Math.cos((dx / BRIDGE_REACH) * (Math.PI / 2))) ** 1.3;

  function height(x, z) {
    const br = bridgeAt(x, z);
    return br ? Math.max(deckHeight(br.dx), groundHeight(x, z)) : groundHeight(x, z);
  }

  const colliders = [];
  const lamps = [];
  const solidBox = (x, z, w, d, h = 8) => colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: groundHeight(x, z) + h });
  const solidCircle = (x, z, r, h = 3) => colliders.push({ x, z, r, h: groundHeight(x, z) + h });

  // face: direction the front door points: 0=+z, 1=+x, 2=-z, 3=-x
  function house(b, x, z, w, d, hgt, face, opts = {}) {
    const yaw = face * (Math.PI / 2);
    const side = face % 2 === 1;
    const ww = side ? d : w, dd = side ? w : d;
    const y = groundHeight(x, z) - 0.05;
    const wall = opts.wall || R(0.72, 0.92), roof = opts.roof || R(0.2, 0.3);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
    b.box(x, y, z, w, hgt, d, wall, 8, yaw);
    b.box(x, y, z, w + 0.15, 0.45, d + 0.15, 0.3, 1, yaw);
    b.gable(x, y + hgt, z, w, Math.max(1.7, d * 0.55), d, roof, wall, yaw);
    // chimney
    const [cx, cz] = at(w * 0.3, -d * 0.18);
    b.box(cx, y + hgt, cz, 0.7, d * 0.55 + 0.7, 0.7, 0.3, 1, yaw);
    b.box(cx, y + hgt + d * 0.55 + 0.7, cz, 0.9, 0.18, 0.9, 0.14, 0, yaw);
    // door
    const [dx, dz] = at(-w * 0.2, d / 2 + 0.02);
    b.box(dx, y, dz, 1.15, 2.05, 0.12, 0.16, 7, yaw);
    // windows
    const win = (lx, ly, lz, turn) => {
      const [px, pz] = at(lx, lz);
      b.box(px, y + ly - 0.09, pz, 0.95, 1.08, 0.08, 0.12, 0, yaw + turn);
      b.box(px, y + ly, pz, 0.72, 0.86, 0.12, 0.2, 9, yaw + turn);
      b.box(px, y + ly, pz, 0.08, 0.86, 0.15, 0.14, 0, yaw + turn);
    };
    win(w * 0.24, 1.05, d / 2, 0);
    if (hgt > 3.6) { win(-w * 0.24, 2.75, d / 2, 0); win(w * 0.24, 2.75, d / 2, 0); }
    win(w / 2, 1.2, 0, Math.PI / 2);
    win(-w / 2, 1.2, 0, Math.PI / 2);
    win(0, 1.2, -d / 2, 0);
    solidBox(x, z, ww, dd, hgt + 3);
    const [fx, fz] = at(-w * 0.2, d / 2 + 1.4);
    return { x, z, doorX: fx, doorZ: fz };
  }

  function tree(b, x, z, s = 1) {
    const y = groundHeight(x, z) - 0.2;
    const shade = R(0.22, 0.42);
    b.cylinder(x, y, z, 0.28 * s, 2.4 * s, 0.14, 7, 5, 0.18 * s);
    b.blob(x, y + 3.3 * s, z, 1.8 * s, 1.7 * s, 1.8 * s, shade, 6, rnd);
    b.blob(x + R(-1, 1) * s, y + 4.3 * s, z + R(-1, 1) * s, 1.2 * s, 1.1 * s, 1.2 * s, shade * 1.15, 6, rnd);
    b.blob(x + R(-1.2, 1.2) * s, y + 2.8 * s, z + R(-1.2, 1.2) * s, 1.2 * s, 1 * s, 1.2 * s, shade * 0.85, 6, rnd);
    solidCircle(x, z, 0.45 * s, 4);
  }
  function pine(b, x, z, s = 1) {
    const y = groundHeight(x, z) - 0.2;
    b.cylinder(x, y, z, 0.22 * s, 1.2 * s, 0.14, 7, 5);
    for (let i = 0; i < 3; i++)
      b.cylinder(x, y + (0.9 + i * 1.15) * s, z, (1.7 - i * 0.4) * s, 2 * s, 0.24 + i * 0.03, 6, 7, 0);
    solidCircle(x, z, 0.4 * s, 4);
  }
  function bush(b, x, z, s = 1) {
    const y = groundHeight(x, z);
    b.blob(x, y + 0.35 * s, z, 0.9 * s, 0.65 * s, 0.9 * s, R(0.18, 0.34), 6, rnd, 6, 4);
  }
  function tuft(b, x, z) {
    const y = groundHeight(x, z), shade = R(0.55, 0.95);
    for (let i = 0; i < 4; i++) {
      const a = R(0, 6.28), ox = R(-0.3, 0.3), oz = R(-0.3, 0.3), h = R(0.25, 0.6);
      b.tri([x + ox - Math.cos(a) * 0.09, y, z + oz - Math.sin(a) * 0.09], [x + ox + Math.cos(a) * 0.09, y, z + oz + Math.sin(a) * 0.09],
        [x + ox + R(-0.2, 0.2), y + h, z + oz + R(-0.2, 0.2)], shade, 3, [0, 1, 0]);
    }
  }
  function rock(b, x, z, s = 1) {
    b.blob(x, groundHeight(x, z) + 0.2 * s, z, s, 0.75 * s, s, R(0.3, 0.5), 0, rnd, 6, 4);
    if (s > 0.8) solidCircle(x, z, s * 0.8, 1);
  }
  function lamp(b, x, z) {
    const y = height(x, z);
    b.box(x, y, z, 0.16, 2.5, 0.16, 0.1, 7);
    b.box(x, y + 2.5, z, 0.42, 0.5, 0.42, 0.6, 9);
    b.cylinder(x, y + 3, z, 0.4, 0.3, 0.1, 0, 4, 0);
    lamps.push([x, y + 2.7, z]);
    solidCircle(x, z, 0.2, 3);
  }
  function fence(b, x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.1));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
      b.box(x, groundHeight(x, z), z, 0.14, R(0.8, 1), 0.14, 0.2, 7);
    }
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    b.box(mx, groundHeight(mx, mz) + 0.55, mz, 0.08, 0.12, len, 0.22, 7, yaw);
    for (let i = 0; i <= n; i++) solidCircle(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, 0.3, 1);
  }

  function terrain(b) {
    const step = 2;
    const xs = [];
    for (let x = -SIZE; x <= SIZE; x += step) xs.push(x);
    const pathDist = (x, z) => {
      let d = 99;
      const seg = (ax, az, bx, bz) => {
        const vx = bx - ax, vz = bz - az;
        const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
      };
      for (const br of BRIDGES) seg(riverX(br.z) - 14, br.z, riverX(br.z) + 14, br.z);
      seg(-52, 10, -10, 10); seg(10, 10, 46, 10); seg(46, 10, 90, 18);
      seg(-12, -34, -12, 45); seg(13, -34, 13, 45);
      seg(-52, -52, -52, 10); seg(-52, -34, -10, -34); seg(10, -34, 30, -34);
      seg(-13, 45, -14, 72); seg(-14, 72, -10, 72); seg(10, 72, 24, 80); seg(13, 45, 12, 72);
      return d;
    };
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < xs.length - 1; j++) {
        const x0 = xs[i], x1 = xs[i + 1], z0 = xs[j], z1 = xs[j + 1];
        const p = (x, z) => [x, groundHeight(x, z), z];
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const dr = Math.abs(cx - riverX(cz)), pd = pathDist(cx, cz);
        const square = cx > -31 && cx < -13 && cz > -1 && cz < 21;
        let shade = 0.66, mat = 3;
        if (dr < 5.6) { shade = 0.2; mat = 6; }
        else if (dr < 7) { shade = 0.45; }
        else if (pd < 1.9 || square) { shade = 0.76; mat = 4; }
        else if (Math.max(Math.abs(cx - CASTLE.x), Math.abs(cz - CASTLE.z)) < CASTLE.inner - 4) { shade = 0.6; mat = 4; }
        b.quad(p(x0, z0), p(x0, z1), p(x1, z1), p(x1, z0), shade, mat);
      }
    // river surface
    for (let z = -SIZE; z < SIZE; z += 2) {
      const a = riverX(z), c = riverX(z + 2);
      b.quad([a - 6, -0.75, z], [c - 6, -0.75, z + 2], [c + 6, -0.75, z + 2], [a + 6, -0.75, z], 0.5, 5, [0, 1, 0]);
    }
  }

  function bridge(b, br) {
    const cx = riverX(br.z), n = 24, w = br.halfW + 0.45;
    const archY = (dx) => (Math.abs(dx) < 5.2 ? -0.9 + 2.15 * Math.sqrt(1 - (dx / 5.2) ** 2) : -2);
    for (let i = 0; i < n; i++) {
      const a = -BRIDGE_REACH - 0.8 + ((BRIDGE_REACH * 2 + 1.6) * i) / n;
      const c = -BRIDGE_REACH - 0.8 + ((BRIDGE_REACH * 2 + 1.6) * (i + 1)) / n;
      const ya = deckHeight(a) + 0.04, yc = deckHeight(c) + 0.04, la = archY(a), lc = archY(c);
      const x0 = cx + a, x1 = cx + c;
      b.quad([x0, ya, br.z - w], [x0, ya, br.z + w], [x1, yc, br.z + w], [x1, yc, br.z - w], 0.62, 4);
      for (const s of [-1, 1]) {
        const z = br.z + s * w;
        b.quad([x0, la, z], [x1, lc, z], [x1, yc + 0.75, z], [x0, ya + 0.75, z], 0.36, 1, [0, 0, s]);
        const zi = z - s * 0.4;
        b.quad([x0, ya, zi], [x1, yc, zi], [x1, yc + 0.75, zi], [x0, ya + 0.75, zi], 0.42, 1, [0, 0, -s]);
        b.quad([x0, ya + 0.75, zi], [x1, yc + 0.75, zi], [x1, yc + 0.75, z], [x0, ya + 0.75, z], 0.7, 1, [0, 1, 0]);
        // arch stones
        if (la > -1.5) b.quad([x0, la, z + s * 0.08], [x1, lc, z + s * 0.08], [x1, lc + 0.4, z + s * 0.08], [x0, la + 0.4, z + s * 0.08], 0.2, 1, [0, 0, s]);
      }
      b.quad([x0, la, br.z - w], [x1, lc, br.z - w], [x1, lc, br.z + w], [x0, la, br.z + w], 0.2, 1, [0, -1, 0]);
    }
  }

  function castle(b) {
    const { x: cx, z: cz, h } = CASTLE;
    const half = 18, wallH = 5.5;
    const wall = (x, z, w, d) => {
      b.box(x, h, z, w, wallH, d, 0.55, 1);
      const along = w > d, len = along ? w : d;
      for (let i = -len / 2 + 0.7; i <= len / 2 - 0.5; i += 1.8)
        b.box(x + (along ? i : 0), h + wallH, z + (along ? 0 : i), along ? 1 : w, 0.8, along ? d : 1, 0.55, 1);
      solidBox(x, z, w, d, wallH);
    };
    const tower = (x, z, r, th) => {
      b.cylinder(x, h - 1, z, r, th + 1, 0.6, 1, 10);
      b.cylinder(x, h + th, z, r + 0.45, 0.7, 0.45, 1, 10);
      b.cylinder(x, h + th + 0.7, z, r + 0.55, r * 2.1, 0.22, 2, 10, 0);
      b.box(x, h + th + 0.7 + r * 2.1 - 0.2, z, 0.1, 1.6, 0.1, 0.1);
      b.tri([x, h + th + r * 2.1 + 2, z], [x, h + th + r * 2.1 + 1.2, z], [x + 1.7, h + th + r * 2.1 + 1.6, z], 0.8, 0, [0, 0, 1]);
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
        b.box(x + Math.sin(a) * r, h + th - 2.4, z + Math.cos(a) * r, 0.55, 1.2, 0.2, 0.2, 9, a);
      solidCircle(x, z, r, th);
    };
    wall(cx, cz - half, half * 2, 1.6);
    wall(cx - half, cz, 1.6, half * 2);
    wall(cx + half, cz, 1.6, half * 2);
    wall(cx - 11.25, cz + half, 13.5, 1.6);
    wall(cx + 11.25, cz + half, 13.5, 1.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tower(cx + sx * half, cz + sz * half, 3, 9);
    // gatehouse
    tower(cx - 5.2, cz + half, 2.1, 8);
    tower(cx + 5.2, cz + half, 2.1, 8);
    b.box(cx, h + 4.2, cz + half, 6.6, 2.4, 2.2, 0.5, 1);
    for (let i = -2.4; i <= 2.4; i += 1.2) b.box(cx + i, h + 3.5, cz + half + 0.7, 0.14, 0.9, 0.14, 0.1);
    // keep
    const kz = cz - 7;
    b.box(cx, h, kz, 16, 10, 11, 0.66, 1);
    b.gable(cx, h + 10, kz, 16, 4.5, 11, 0.2, 0.66);
    for (const sx of [-1, 1]) tower(cx + sx * 8.2, kz + 5.2, 1.9, 13);
    b.box(cx, h, kz + 5.55, 3, 3.6, 0.2, 0.12, 7);
    for (let i = -5; i <= 5; i += 2.5) for (const y of [4.6, 7.4]) b.box(cx + i, h + y, kz + 5.55, 0.8, 1.5, 0.16, 0.2, 9);
    solidBox(cx, kz, 16, 11, 14);
    // banners
    for (const sx of [-1, 1]) {
      b.box(cx + sx * 2.9, h + 1.6, cz + half + 1.15, 1.1, 2.8, 0.08, 0.18);
      b.box(cx + sx * 2.9, h + 2.6, cz + half + 1.2, 0.5, 0.5, 0.08, 0.85);
    }
    for (const sx of [-1, 1]) lamp(b, cx + sx * 4, cz + half + 3.5);
    lamp(b, cx - 8, cz + 5);
    lamp(b, cx + 8, cz + 5);
  }

  function stall(b, x, z, shade, kind) {
    const y = groundHeight(x, z);
    for (const sx of [-1.7, 1.7]) for (const sz of [-1.1, 1.1]) b.box(x + sx, y, z + sz, 0.18, 2.6, 0.18, 0.16, 7);
    for (let i = 0; i < 8; i++) {
      const x0 = x - 2 + i * 0.5;
      b.quad([x0, y + 2.45, z + 1.6], [x0 + 0.5, y + 2.45, z + 1.6], [x0 + 0.5, y + 3.1, z - 1.2], [x0, y + 3.1, z - 1.2], i % 2 ? shade : 0.9, 0);
    }
    b.box(x, y, z + 0.9, 3.4, 0.95, 0.6, 0.4, 7);
    solidBox(x, z + 0.9, 3.4, 0.7, 1.2);
    if (kind === "forge") {
      b.box(x + 2.9, y, z - 0.4, 1.4, 1.1, 1.4, 0.3, 1);
      b.box(x + 2.9, y + 1.1, z - 0.4, 0.8, 0.25, 0.8, 0.9, 13);
      b.box(x + 2.9, y + 1.1, z - 1, 0.7, 2.6, 0.4, 0.25, 1);
      b.box(x - 2.7, y, z + 0.6, 0.3, 0.6, 0.3, 0.16); b.box(x - 2.7, y + 0.6, z + 0.6, 1, 0.3, 0.45, 0.14);
      lamps.push([x + 2.9, y + 1.9, z - 0.2]);
      solidBox(x + 2.9, z - 0.4, 1.4, 1.4, 1.5);
      for (let i = 0; i < 3; i++) {
        b.box(x - 0.9 + i * 0.8, y + 0.98, z + 0.9, 0.12, 0.06, 0.55, 0.92);
        b.box(x - 0.9 + i * 0.8, y + 0.98, z + 1.15, 0.36, 0.08, 0.08, 0.2);
      }
    } else if (kind === "armor") {
      for (let i = -1; i <= 1; i++) {
        b.box(x + i * 0.95, y + 1.1, z - 0.9, 0.65, 0.8, 0.35, 0.55);
        b.box(x + i * 0.95, y + 1.95, z - 0.9, 0.38, 0.4, 0.38, 0.75);
      }
      b.cylinder(x - 2.3, y, z + 0.9, 0.1, 1.5, 0.2, 7, 5);
      b.box(x - 2.3, y + 0.7, z + 1, 0.85, 1, 0.14, 0.45);
    } else {
      for (let i = 0; i < 6; i++) b.cylinder(x - 1.3 + i * 0.5, y + 0.95, z + 0.85, 0.13, 0.35 + (i % 3) * 0.12, i % 2 ? 0.8 : 0.5, 0, 6);
    }
  }

  function build(renderer) {
    seed = 1977;
    colliders.length = 0;
    lamps.length = 0;
    const b = new DM.Builder();
    terrain(b);
    BRIDGES.forEach((br) => bridge(b, br));
    castle(b);

    // riverside cottages (framing the view up the river)
    const homes = [];
    const west = [[-13, 26], [-13.5, 36], [-12.5, -9], [-13, -19], [-13.5, -27], [-13, -44], [-14, -55], [-13, 52]];
    const east = [[13, 27], [13.5, 37], [12.5, -5], [13, -15], [13.5, -26], [13, -43], [14, -55], [13, -68], [13, 56]];
    west.forEach(([x, z]) => homes.push(house(b, riverX(z) + x - 4, z, R(5, 6.5), R(4.2, 5), R(2.8, 4), 1)));
    east.forEach(([x, z]) => homes.push(house(b, riverX(z) + x + 4, z, R(5, 6.5), R(4.2, 5), R(2.8, 4), 3)));
    // back streets
    [[-31, -16], [-40, -20], [-31, -26], [-42, -3], [-40, 24], [-30, 29], [-30, 41], [-42, 38], [-62, -12], [-62, 2]].forEach(([x, z]) =>
      homes.push(house(b, x, z, R(5, 6.5), R(4.2, 5), R(2.8, 4), z < -10 ? 0 : 2)));
    [[31, -5], [31, -18], [42, -8], [44, -24], [32, -45], [42, 34], [30, 40]].forEach(([x, z]) =>
      homes.push(house(b, x, z, R(5, 6.5), R(4.2, 5), R(2.8, 4), z > 0 ? 2 : 0)));

    // inn and chapel
    const inn = house(b, -38, 10, 9, 7, 5, 1, { wall: 0.88, roof: 0.19 });
    b.box(-33.3, 2.7, 13.3, 1.5, 1, 0.12, 0.5, 7);
    b.box(-33.3, 3, 13.3, 0.7, 0.45, 0.18, 0.95);
    lamp(b, -33, 15.2);
    const chapel = house(b, 34, 22, 9, 6.5, 4.6, 2, { wall: 0.93, roof: 0.18 });
    b.box(39.8, 0, 22, 3.4, 10, 3.4, 0.82, 1);
    b.cylinder(39.8, 10, 22, 2.6, 5.5, 0.18, 2, 4, 0);
    b.box(39.8, 15.3, 22, 0.16, 1.5, 0.16, 0.1);
    b.box(39.8, 16.2, 22, 0.8, 0.14, 0.14, 0.1);
    b.box(39.8, 7, 20.25, 0.9, 1.4, 0.14, 0.2, 9);
    solidBox(39.8, 22, 3.4, 3.4, 10);

    // market square
    stall(b, -20, 0.5, 0.22, "forge");
    stall(b, -28.5, 0.5, 0.4, "armor");
    stall(b, -24, 20.5, 0.3, "potion");
    // well
    b.cylinder(-22, 0, 10, 1.3, 0.9, 0.45, 1, 10);
    b.cylinder(-22, 0.9, 10, 0.95, 0.03, 0.12, 0, 10);
    for (const s of [-1.1, 1.1]) b.box(-22 + s, 0, 10, 0.18, 2.4, 0.18, 0.18, 7);
    b.gable(-22, 2.4, 10, 2.6, 0.9, 1.6, 0.2, 0.3);
    solidCircle(-22, 10, 1.4, 1.2);
    for (const [x, z] of [[-29, 16], [-15.5, 16], [-15.5, 3], [-10, 13.6], [10, 6.4], [-8, -31], [8, -37], [15, 14], [-15, 33], [15, 33], [-49, -45], [-55, -30], [-52, 13], [30, -30], [28, 14]])
      lamp(b, x + (Math.abs(x) < 12 ? riverX(z) : 0), z);
    for (const br of BRIDGES) for (const s of [-1, 1]) lamps.push([riverX(br.z) + s * 8.6, 2.6, br.z + br.halfW + 0.2]);

    // fences, barrels, crates, carts
    fence(b, -46, 30, -46, 44);
    fence(b, 22, 32, 38, 32);
    fence(b, -24, -20, -24, -8);
    for (const [x, z] of [[-17, 1.5], [-31.5, 2], [-33.5, 16], [22, -12], [-20, -33], [-21, 22]]) {
      b.cylinder(x, 0, z, 0.45, 1, 0.3, 7, 8);
      b.box(x + 1, 0, z + 0.2, 0.8, 0.8, 0.8, 0.42, 7, 0.4);
      solidCircle(x, z, 0.55, 1.2);
      solidCircle(x + 1, z + 0.2, 0.5, 1);
    }

    // standing stones (dragon roost) and graveyard
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, x = 78 + Math.sin(a) * 11, z = -58 + Math.cos(a) * 11;
      b.box(x, -0.2, z, 1.6, R(2.8, 4.6), 0.9, R(0.35, 0.5), 1, a);
      solidCircle(x, z, 0.9, 4);
    }
    b.cylinder(78, -0.1, -58, 3, 0.45, 0.3, 1, 9);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++) {
        const x = -52 + i * 3.4 + R(-0.5, 0.5), z = 70 + j * 3.6;
        b.box(x, -0.05, z, 0.85, R(0.8, 1.3), 0.25, R(0.45, 0.65), 1, R(-0.15, 0.15));
        solidCircle(x, z, 0.45, 1.2);
      }
    fence(b, -56, 66, -38, 66);
    fence(b, -56, 66, -56, 86);
    // ruined tower in the eastern wood
    b.cylinder(82, -0.5, 52, 4, 5, 0.42, 1, 10);
    b.box(80, 4.5, 50, 2.4, 2.5, 1, 0.42, 1, 0.6);
    solidCircle(82, 52, 4.1, 6);
    // windmill
    b.cylinder(48, -0.2, 72, 3.4, 9, 0.82, 8, 9, 2.4);
    b.cylinder(48, 8.8, 72, 3, 3, 0.2, 2, 9, 0);
    solidCircle(48, 72, 3.5, 11);

    // vegetation
    const clearOf = (x, z, pad) => colliders.every((c) => c.r !== undefined
      ? Math.hypot(x - c.x, z - c.z) > c.r + pad
      : x < c.x0 - pad || x > c.x1 + pad || z < c.z0 - pad || z > c.z1 + pad);
    const inCastle = (x, z) => Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z)) < 24;
    const onRoad = (x, z) => (x > -54 && x < 48 && Math.abs(z - 10) < 4) || Math.abs(x + 52) < 4 && z < 12 && z > -62 ||
      BRIDGES.some((br) => Math.abs(z - br.z) < 4 && Math.abs(x) < 30);
    const town = (x, z) => x > -68 && x < 50 && z > -60 && z < 60;
    let placed = 0;
    for (let i = 0; i < 2600 && placed < 420; i++) {
      const x = R(-125, 125), z = R(-125, 125);
      if (Math.abs(x - riverX(z)) < 9 || inCastle(x, z) || onRoad(x, z) || !clearOf(x, z, 1.8)) continue;
      if (town(x, z) && rnd() > 0.12) continue;
      if (Math.hypot(x - 78, z + 58) < 16 || (x > -58 && x < -34 && z > 63 && z < 88)) continue;
      (rnd() < 0.35 ? pine : tree)(b, x, z, R(0.85, 1.45));
      placed++;
    }
    // big framing trees on the far banks
    for (const [x, z] of [[-24, -52], [24, -58], [-20, -66], [22, -70], [-24, 56], [23, 50], [20, -33]]) tree(b, x, z, 1.6);
    for (let i = 0; i < 900; i++) {
      const z = R(-90, 90), side = rnd() < 0.5 ? -1 : 1;
      const x = riverX(z) + side * R(5.8, 8.5);
      if (BRIDGES.some((br) => Math.abs(z - br.z) < 4)) continue;
      if (i < 170) bush(b, x, z, R(0.6, 1.3)); else tuft(b, x, z);
    }
    for (let i = 0; i < 1500; i++) {
      const x = R(-100, 100), z = R(-100, 100);
      if (Math.abs(x - riverX(z)) > 9 && !inCastle(x, z) && !onRoad(x, z) && clearOf(x, z, 0.3)) tuft(b, x, z);
    }
    for (let i = 0; i < 70; i++) {
      const x = R(-115, 115), z = R(-115, 115);
      if (Math.abs(x - riverX(z)) > 9 && !inCastle(x, z) && !onRoad(x, z) && !town(x, z)) rock(b, x, z, R(0.4, 1.6));
    }

    // distant ridge silhouettes
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      const x = Math.sin(a) * 175, z = Math.cos(a) * 175;
      if (Math.abs(x) < 20) continue;
      b.blob(x, 0, z, R(20, 32), R(12, 30), R(20, 32), 0.3, 6, rnd, 9, 6);
    }

    return { mesh: renderer.mesh(b), homes, inn, chapel };
  }

  DM.world = { build, height, groundHeight, bridgeAt, riverX, colliders, lamps, CASTLE, BRIDGES, SIZE, BRIDGE_REACH };
})();
