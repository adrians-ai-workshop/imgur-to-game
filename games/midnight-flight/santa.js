"use strict";

// Santa's team for the globe view, drawn facing right with the sleigh at the origin.
const drawTeam = (() => {
  const TAU = 2 * Math.PI;

  function oval(c, x, y, rx, ry, fill, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TAU);
    c.fillStyle = fill;
    c.fill();
  }

  function path(c, d, fill, stroke, width = 1) {
    const shape = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(shape);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(shape);
    }
  }

  function star(c, x, y, r, color) {
    path(c, `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}` +
      `Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, color);
  }

  function leg(c, x, y, swing, bend, color) {
    const kx = x + Math.sin(swing) * 14, ky = y + Math.cos(swing) * 14;
    const fx = kx + Math.sin(swing + bend) * 14, fy = ky + Math.cos(swing + bend) * 14;
    c.strokeStyle = color;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(kx, ky);
    c.stroke();
    c.lineWidth = 3.5;
    c.lineTo(fx, fy);
    c.stroke();
    oval(c, fx, fy, 3, 2.3, "#1d1210");
    star(c, fx - 6, fy + 2, 3.5, "#ffe9a3");
  }

  function reindeer(c, x, y, time, phase, far, lead) {
    const p = time * 7 + phase;
    const coat = far ? "#6e452c" : "#a86b3d", dark = far ? "#52321f" : "#7b4a2a";
    c.save();
    c.translate(x, y + Math.sin(p) * 4);
    c.rotate(Math.sin(p + 1) * .07);
    leg(c, -16, 6, Math.sin(p + .8) * .75, -.5 - .4 * Math.cos(p + .8), dark);
    leg(c, 14, 6, Math.sin(p + 3.4) * .75, .5 + .4 * Math.cos(p + 3.4), dark);
    oval(c, 0, 0, 24, 12.5, coat);
    oval(c, 1, 6, 16, 5, far ? "#8d6c52" : "#d5ac80");
    leg(c, -12, 7, Math.sin(p) * .75, -.5 - .4 * Math.cos(p), coat);
    leg(c, 18, 6, Math.sin(p + 2.6) * .75, .5 + .4 * Math.cos(p + 2.6), coat);
    oval(c, -24, -6, 4, 6, "#f4e2cc", -.6);
    path(c, "M12 -8Q22 -20 24 -30L35 -26Q32 -10 22 6Z", coat);
    path(c, "M22 -14Q30 -8 24 3Q20 -2 22 -14Z", far ? "#b9a48f" : "#f1dcc0");
    const antler = far ? "#a88a5e" : "#f0cf8c";
    path(c, "M27 -33Q20 -50 8 -53M22 -44L24 -55M15 -51L14 -60", null, antler, 2.6);
    path(c, "M31 -33Q34 -49 46 -54M34 -44L27 -53M40 -51L40 -61", null, antler, 2.6);
    oval(c, 22, -34, 7, 3, dark, .5);
    oval(c, 31, -29, 10, 8.5, coat, .25);
    oval(c, 39, -25, 8, 5.5, coat, .25);
    oval(c, 33, -31, 1.8, 2.2, "#180c08");
    oval(c, 33.6, -31.8, .6, .6, "#fff");
    path(c, "M13 -9Q24 -1 30 -13", null, "#c81e35", 4);
    oval(c, 24, -4, 3, 3, "#ffd45c");
    if (lead) {
      const pulse = 1 + .2 * Math.sin(time * 5);
      const glow = c.createRadialGradient(47, -24, 0, 47, -24, 22 * pulse);
      glow.addColorStop(0, "#ff5a47ee");
      glow.addColorStop(.3, "#ff201866");
      glow.addColorStop(1, "#ff201800");
      oval(c, 47, -24, 22 * pulse, 22 * pulse, glow);
      oval(c, 47, -24, 4.8, 4.5, "#ff2b25");
      oval(c, 48.3, -25.6, 1.5, 1.3, "#ffd9cf");
    } else oval(c, 46, -24, 3, 2.8, "#241511");
    c.restore();
  }

  function gift(c, x, y, size, color) {
    c.fillStyle = color;
    c.fillRect(x - size / 2, y - size / 2, size, size);
    c.fillStyle = "#ffe08a";
    c.fillRect(x - size * .1, y - size / 2, size * .2, size);
    c.fillRect(x - size / 2, y - size * .1, size, size * .2);
    path(c, `M${x} ${y - size / 2}q-7 -8 -6 0q6 1 6 0q7 -8 6 0z`, "#ffe08a");
  }

  function santa(c, time) {
    const flap = Math.sin(time * 9) * 4;
    // Sack of presents behind him.
    gift(c, -41, -30, 17, "#238a57");
    gift(c, -23, -37, 14, "#7653bd");
    path(c, "M-52 4Q-70 -24 -42 -28L-44 -36L-27 -34L-32 -27Q-8 -20 -16 4Z", "#9c6a31", "#e0ad62", 2);
    path(c, "M-44 -28L-29 -27", null, "#ffd45c", 3);
    // Coat, belt and buckle.
    path(c, "M-18 4Q-22 -28 0 -31Q19 -29 20 4Z", "#d5172f", "#7d0a20", 1.5);
    path(c, "M-18 -5L20 -5", null, "#24151c", 6);
    c.strokeStyle = "#ffd45c";
    c.lineWidth = 2;
    c.strokeRect(-1, -8, 8, 6);
    path(c, "M5 -28L3 -9", null, "#fff6ec", 5);
    // Head.
    oval(c, 4, -39, 11, 11, "#f3b58c");
    oval(c, 10, -41, 1.7, 2, "#2a1720");
    oval(c, 15, -37, 3.6, 3.2, "#e98273");
    path(c, `M-7 -40Q-12 -20 ${2 - flap} -15Q6 -19 9 -15Q${18 - flap / 2} -18 19 -31` +
      "Q14 -35 10 -32Q3 -31 1 -40Z", "#fffaf4", "#cbd6e6", 1);
    path(c, "M8 -34Q14 -39 21 -32Q14 -29 8 -34", "#fff");
    // Hat with a fluttering tail.
    path(c, `M-9 -46Q-5 -63 9 -57L16 -47L-8 -44Q-20 ${-50 + flap} -28 ${-40 + flap}` +
      `Q-24 ${-60 + flap / 2} -9 -46Z`, "#e31b34");
    path(c, "M-9 -45L16 -48", null, "#fffaf4", 6);
    oval(c, -28, -39 + flap, 5.5, 5.5, "#fffaf4");
    // Waving arm.
    c.save();
    c.translate(-5, -24);
    c.rotate(-.35 + Math.sin(time * 6) * .4);
    path(c, "M0 0L-13 -16", null, "#d5172f", 9);
    path(c, "M-12 -15L-15 -19", null, "#fffaf4", 10);
    oval(c, -17, -23, 5, 5.5, "#26402f");
    c.restore();
  }

  function sleigh(c, time) {
    santa(c, time);
    path(c, "M-40 24L-37 35M24 24L27 35", null, "#c9902f", 4);
    path(c, "M-58 30Q-52 37 -40 36L36 36Q58 34 54 18Q50 9 44 18", null, "#ffd773", 4.5);
    const body = c.createLinearGradient(0, -12, 0, 26);
    body.addColorStop(0, "#f02840");
    body.addColorStop(1, "#86081f");
    path(c, "M-55 -13Q-66 -12 -60 -3Q-53 -1 -55 -8Q-45 22 -26 6Q-8 -6 14 4Q33 8 35 -12" +
      "Q45 -27 52 -12Q59 8 36 24L-36 26Q-59 20 -55 -13Z", body, "#ffd773", 3);
    path(c, "M-36 16Q-14 4 8 15Q24 22 38 10M-36 16q-8 -2 -3 -7q6 -1 4 4", null, "#ffd773", 2);
    star(c, 3, 9, 5, "#fff1b8");
    // Reining hand.
    path(c, "M3 -23Q10 -10 25 -15", null, "#d5172f", 9);
    path(c, "M22 -14L26 -15", null, "#fffaf4", 10);
    oval(c, 30, -16, 4.5, 4.5, "#26402f");
  }

  function magic(c, time) {
    for (let i = 0; i < 44; i++) {
      const age = (time * .55 + i / 44) % 1;
      const x = -55 - age * 115;
      const y = 26 + Math.sin(i * 12.9 + age * 7) * (4 + age * 22) + age * 10;
      c.globalAlpha = 1 - age;
      star(c, x, y, (i % 4 ? 3 : 7) * (1 - age * .5), ["#fff6c4", "#ffd257", "#9fefff"][i % 3]);
    }
    for (let i = 0; i < 3; i++) {
      const age = (time * .45 + i / 3) % 1;
      c.globalAlpha = Math.min(1, age * 8) * (1 - age);
      c.save();
      c.translate(-35 - age * 45, 20 + age * age * 85);
      c.rotate(age * 5 + i);
      gift(c, 0, 0, 11, ["#2fa968", "#e93a50", "#3f86d8"][i]);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  return (c, time, width) => {
    c.save();
    c.scale(width / 300, width / 300);
    c.translate(0, Math.sin(time * 2.4) * 5);
    c.lineCap = c.lineJoin = "round";
    c.save();
    c.translate(60, 0);
    c.scale(1, .55);
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 180);
    halo.addColorStop(0, "#ffd77a38");
    halo.addColorStop(1, "#ffd77a00");
    oval(c, 0, 0, 180, 180, halo);
    c.restore();
    magic(c, time);
    // Far reindeer first, then reins, sleigh and the near pair.
    reindeer(c, 184, -23, time, -1.6, true, false);
    reindeer(c, 113, -13, time, -.2, true, false);
    for (const [x, y, phase] of [[96, -2, 1], [167, -12, -.4]]) {
      const neck = y + Math.sin(time * 7 + phase) * 4 - 5;
      c.beginPath();
      c.moveTo(30, -16 + Math.sin(time * 2.4) * .5);
      c.quadraticCurveTo((30 + x) / 2, 12, x + 22, neck);
      c.strokeStyle = "#ffd773";
      c.lineWidth = 2;
      c.stroke();
    }
    sleigh(c, time);
    reindeer(c, 96, -2, time, 1, false, false);
    reindeer(c, 167, -12, time, -.4, false, true);
    c.restore();
  };
})();
