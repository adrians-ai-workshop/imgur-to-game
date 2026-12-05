/* ============================================================
   BREAK THE ICE — isometric voxel renderer (Canvas 2D)
   Global `Vox`. No external libraries.
   ============================================================ */
(function () {
  "use strict";

  var canvas = null, ctx = null;
  var W = 0, H = 0, dpr = 1;

  // Tile geometry (CSS pixels, before global scale)
  var TILE_W = 64;   // width of a top diamond
  var TILE_H = 32;   // height of a top diamond (2:1 iso)
  var VOX_H = 30;    // pixel height of one world-z unit

  var scale = 1;
  var camX = 0, camY = 0;
  var shakeMag = 0, shakeX = 0, shakeY = 0;

  var particles = [];
  var texts = [];
  var ripples = [];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function init(cv) {
    canvas = cv;
    ctx = canvas.getContext("2d");
    resize();
    window.addEventListener("resize", resize);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // world -> screen (includes camera, scale, shake)
  function project(wx, wy, wz) {
    var hw = (TILE_W / 2) * scale;
    var hh = (TILE_H / 2) * scale;
    var vh = VOX_H * scale;
    return {
      x: (wx - wy) * hw + camX + shakeX,
      y: (wx + wy) * hh - (wz || 0) * vh + camY + shakeY
    };
  }

  function metrics() {
    return {
      hw: (TILE_W / 2) * scale,
      hh: (TILE_H / 2) * scale,
      vh: VOX_H * scale
    };
  }

  function shade(hex, pct) {
    var c = String(hex).replace("#", "");
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.substr(0, 2), 16);
    var g = parseInt(c.substr(2, 2), 16);
    var b = parseInt(c.substr(4, 2), 16);
    function adj(v) {
      if (pct >= 0) return Math.round(v + (255 - v) * pct);
      return Math.round(v * (1 + pct));
    }
    return "rgb(" + clamp(adj(r), 0, 255) + "," + clamp(adj(g), 0, 255) + "," + clamp(adj(b), 0, 255) + ")";
  }

  function poly(pts, color, opts) {
    opts = opts || {};
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.fillStyle = color;
    ctx.fill();
    if (opts.stroke) {
      ctx.strokeStyle = opts.stroke;
      ctx.lineWidth = opts.strokeW || 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Draw an axis-aligned box. (wx,wy,wz) = min corner; (bx,by,bz) = size in world units.
  function drawBox(wx, wy, wz, bx, by, bz, color, opts) {
    opts = opts || {};
    var m = metrics();
    var d = bz * m.vh;
    var topZ = wz + bz;
    var N = project(wx, wy, topZ);
    var E = project(wx + bx, wy, topZ);
    var S = project(wx + bx, wy + by, topZ);
    var Wc = project(wx, wy + by, topZ);
    var topColor = opts.topColor || color;
    var leftColor = opts.leftColor || shade(color, -0.24);
    var rightColor = opts.rightColor || shade(color, -0.44);
    // left (SW) face
    poly([Wc, S, { x: S.x, y: S.y + d }, { x: Wc.x, y: Wc.y + d }], leftColor, opts);
    // right (SE) face
    poly([E, S, { x: S.x, y: S.y + d }, { x: E.x, y: E.y + d }], rightColor, opts);
    // top face
    poly([N, E, S, Wc], topColor, opts);
    // subtle top edge highlight for a crisp voxel look
    if (opts.edge !== false) {
      ctx.globalAlpha = (opts.alpha == null ? 1 : opts.alpha) * 0.5;
      ctx.strokeStyle = shade(topColor, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Wc.x, Wc.y); ctx.lineTo(N.x, N.y); ctx.lineTo(E.x, E.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Flat diamond (top face only) — used for the ground / shadows.
  function drawDiamond(wx, wy, wz, bx, by, color, opts) {
    var topZ = wz;
    var N = project(wx, wy, topZ);
    var E = project(wx + bx, wy, topZ);
    var S = project(wx + bx, wy + by, topZ);
    var Wc = project(wx, wy + by, topZ);
    poly([N, E, S, Wc], color, opts || {});
  }
  // --- particles (voxel shards) ----------------------------------------
  function spawnShards(wx, wy, wz, count, color, opts) {
    opts = opts || {};
    var speed = opts.speed || 3.2;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = speed * (0.4 + Math.random() * 0.9);
      particles.push({
        x: wx + (Math.random() - 0.5) * 0.4,
        y: wy + (Math.random() - 0.5) * 0.4,
        z: wz + Math.random() * 0.3,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: (opts.up || 3.4) * (0.5 + Math.random()),
        size: (opts.size || 7) * (0.6 + Math.random() * 0.8),
        color: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color,
        life: 0.6 + Math.random() * 0.5,
        maxLife: 1.1,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 12
      });
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= 12 * dt;      // gravity
      p.vx *= (1 - 1.6 * dt);
      p.vy *= (1 - 1.6 * dt);
      p.rot += p.vrot * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.4; p.vx *= 0.6; p.vy *= 0.6; }
    }
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var s = project(p.x, p.y, p.z);
      var a = clamp(p.life / p.maxLife, 0, 1);
      var sz = p.size * scale;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(s.x, s.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // --- floating text ----------------------------------------------------
  function spawnText(wx, wy, wz, text, color, opts) {
    opts = opts || {};
    texts.push({
      x: wx, y: wy, z: wz || 0.6, text: text,
      color: color || "#ffffff",
      size: opts.size || 20,
      life: opts.life || 0.9, maxLife: opts.life || 0.9,
      rise: opts.rise == null ? 1.4 : opts.rise
    });
  }

  function updateTexts(dt) {
    for (var i = texts.length - 1; i >= 0; i--) {
      var t = texts[i];
      t.life -= dt;
      if (t.life <= 0) { texts.splice(i, 1); continue; }
      t.z += t.rise * dt;
    }
  }

  function drawTexts() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < texts.length; i++) {
      var t = texts[i];
      var s = project(t.x, t.y, t.z);
      var a = clamp(t.life / t.maxLife, 0, 1);
      var sz = Math.round(t.size * scale * (1 + (1 - a) * 0.15));
      ctx.globalAlpha = a;
      ctx.font = "800 " + sz + "px 'Trebuchet MS', sans-serif";
      ctx.lineWidth = Math.max(2, sz / 6);
      ctx.strokeStyle = "rgba(6,12,26,0.85)";
      ctx.strokeText(t.text, s.x, s.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, s.x, s.y);
    }
    ctx.globalAlpha = 1;
  }

  // --- expanding ground ripple (shockwave) ------------------------------
  function spawnRipple(wx, wy, color, opts) {
    opts = opts || {};
    ripples.push({
      x: wx, y: wy, r: opts.r0 || 0.2, maxR: opts.maxR || 3,
      color: color || "#bfeaff", life: opts.life || 0.5, maxLife: opts.life || 0.5,
      width: opts.width || 3
    });
  }

  function updateRipples(dt) {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i];
      r.life -= dt;
      if (r.life <= 0) { ripples.splice(i, 1); continue; }
      var t = 1 - r.life / r.maxLife;
      r.r = r.maxR * (1 - Math.pow(1 - t, 2));
    }
  }

  function drawRipples() {
    for (var i = 0; i < ripples.length; i++) {
      var r = ripples[i];
      var a = clamp(r.life / r.maxLife, 0, 1);
      var m = metrics();
      var pts = [];
      var seg = 24;
      for (var k = 0; k <= seg; k++) {
        var ang = (k / seg) * Math.PI * 2;
        var wx = r.x + Math.cos(ang) * r.r;
        var wy = r.y + Math.sin(ang) * r.r;
        pts.push(project(wx, wy, 0.02));
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
      ctx.closePath();
      ctx.globalAlpha = a * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * scale;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // --- screen shake -----------------------------------------------------
  function shake(amount) { shakeMag = Math.min(28, shakeMag + amount); }

  function beginFrame(dt) {
    if (shakeMag > 0.05) {
      shakeX = (Math.random() - 0.5) * shakeMag;
      shakeY = (Math.random() - 0.5) * shakeMag;
      shakeMag *= Math.pow(0.001, dt); // fast decay
      if (shakeMag < 0.05) { shakeMag = 0; shakeX = 0; shakeY = 0; }
    } else { shakeX = 0; shakeY = 0; shakeMag = 0; }
  }

  // --- camera -----------------------------------------------------------
  function setCenter(wx, wy, wz, screenYFactor) {
    var m = metrics();
    var px = (wx - wy) * m.hw;
    var py = (wx + wy) * m.hh - (wz || 0) * m.vh;
    camX = W / 2 - px;
    camY = H * (screenYFactor == null ? 0.54 : screenYFactor) - py;
  }

  function autoFit(cols, rows) {
    var sum = cols + rows;
    var hw0 = TILE_W / 2, hh0 = TILE_H / 2;
    var sx = (W * 0.94) / (sum * hw0 * 2);
    var sy = (H * 0.62) / (sum * hh0 * 2);
    scale = clamp(Math.min(sx, sy), 0.4, 2.2);
    setCenter(cols / 2, rows / 2, 0, 0.55);
  }
  // --- public API -------------------------------------------------------
  window.Vox = {
    init: init,
    resize: resize,
    project: project,
    metrics: metrics,
    shade: shade,
    poly: poly,
    drawBox: drawBox,
    drawDiamond: drawDiamond,
    spawnShards: spawnShards,
    updateParticles: updateParticles,
    drawParticles: drawParticles,
    spawnText: spawnText,
    updateTexts: updateTexts,
    drawTexts: drawTexts,
    spawnRipple: spawnRipple,
    updateRipples: updateRipples,
    drawRipples: drawRipples,
    shake: shake,
    beginFrame: beginFrame,
    setCenter: setCenter,
    autoFit: autoFit,
    get ctx() { return ctx; },
    get W() { return W; },
    get H() { return H; },
    get scale() { return scale; },
    set scale(v) { scale = v; },
    clear: function () { particles.length = 0; texts.length = 0; ripples.length = 0; shakeMag = 0; }
  };
})();