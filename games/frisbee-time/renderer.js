(function (root) {
  "use strict";

  const TAU = Math.PI * 2;
  const LIGHT = normalize([-0.45, 0.85, 0.3]);
  const colorCache = new Map();

  function normalize(v) {
    const length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function subtract(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function addFace(faces, vertices, color, options) {
    faces.push({ vertices, color, ...(options || {}) });
  }
  function applyTransform(point, transform) { return transform ? transform(point) : point; }

  function box(faces, center, size, color, transform, options) {
    const [x, y, z] = center;
    const [sx, sy, sz] = size.map((value) => value / 2);
    const points = [
      [x - sx, y - sy, z - sz], [x + sx, y - sy, z - sz],
      [x + sx, y + sy, z - sz], [x - sx, y + sy, z - sz],
      [x - sx, y - sy, z + sz], [x + sx, y - sy, z + sz],
      [x + sx, y + sy, z + sz], [x - sx, y + sy, z + sz]
    ].map((point) => applyTransform(point, transform));
    const indices = [
      [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
      [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]
    ];
    indices.forEach((face) => addFace(faces, face.map((index) => points[index]), color, options));
  }

  function ellipsoid(faces, center, radii, color, transform, options, segments, rings) {
    segments = segments || 10;
    rings = rings || 5;
    const [cx, cy, cz] = center;
    const [rx, ry, rz] = radii;
    const points = [];
    for (let ring = 0; ring <= rings; ring += 1) {
      const phi = Math.PI * ring / rings;
      const sinPhi = Math.sin(phi);
      for (let segment = 0; segment < segments; segment += 1) {
        const theta = TAU * segment / segments;
        points.push(applyTransform([
          cx + rx * sinPhi * Math.cos(theta),
          cy + ry * Math.cos(phi),
          cz + rz * sinPhi * Math.sin(theta)
        ], transform));
      }
    }
    for (let ring = 0; ring < rings; ring += 1) {
      for (let segment = 0; segment < segments; segment += 1) {
        const next = (segment + 1) % segments;
        const a = ring * segments + segment;
        const b = ring * segments + next;
        const c = (ring + 1) * segments + next;
        const d = (ring + 1) * segments + segment;
        addFace(faces, [points[a], points[b], points[c], points[d]], color, options);
      }
    }
  }

  function pyramid(faces, center, base, height, color, transform, options) {
    const [x, y, z] = center;
    const [bx, bz] = base;
    const points = [
      [x - bx, y, z - bz], [x + bx, y, z - bz],
      [x + bx, y, z + bz], [x - bx, y, z + bz],
      [x, y + height, z]
    ].map((point) => applyTransform(point, transform));
    addFace(faces, [points[3], points[2], points[1], points[0]], color, options);
    for (let index = 0; index < 4; index += 1) {
      addFace(faces, [points[index], points[(index + 1) % 4], points[4]], color, options);
    }
  }

  function disc(faces, center, radius, color, transform, options, segments, thickness, innerColor) {
    segments = segments || 20;
    thickness = thickness === undefined ? 0.08 : thickness;
    const [cx, cy, cz] = center;
    const top = [];
    const bottom = [];
    for (let index = 0; index < segments; index += 1) {
      const angle = TAU * index / segments;
      const x = cx + Math.cos(angle) * radius;
      const z = cz + Math.sin(angle) * radius;
      top.push(applyTransform([x, cy + thickness / 2, z], transform));
      bottom.push(applyTransform([x, cy - thickness / 2, z], transform));
    }
    const topCenter = applyTransform([cx, cy + thickness / 2, cz], transform);
    const bottomCenter = applyTransform([cx, cy - thickness / 2, cz], transform);
    for (let index = 0; index < segments; index += 1) {
      const next = (index + 1) % segments;
      addFace(faces, [topCenter, top[index], top[next]], innerColor || color, options);
      addFace(faces, [bottomCenter, bottom[next], bottom[index]], color, options);
      addFace(faces, [bottom[index], bottom[next], top[next], top[index]], color, options);
    }
  }

  function parseColor(color) {
    if (colorCache.has(color)) return colorCache.get(color);
    let result = [255, 255, 255];
    if (/^#[0-9a-f]{6}$/i.test(color)) {
      result = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
    } else if (/^#[0-9a-f]{3}$/i.test(color)) {
      result = color.slice(1).split("").map((part) => parseInt(part + part, 16));
    }
    colorCache.set(color, result);
    return result;
  }

  function shadeColor(color, vertices) {
    if (!/^#/.test(color)) return color;
    const normal = normalize(cross(subtract(vertices[1], vertices[0]), subtract(vertices[2], vertices[0])));
    const brightness = 0.62 + Math.abs(dot(normal, LIGHT)) * 0.38;
    const rgb = parseColor(color).map((channel) => Math.round(Math.min(255, channel * brightness)));
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  function addShadow(faces, x, z, rx, rz, alpha) {
    ellipsoid(faces, [x, 0.035, z], [rx, 0.018, rz], `rgba(12,30,24,${alpha})`, null,
      { noShade: true, depthBias: 500 }, 16, 2);
  }

  function addTree(faces, x, z, scale) {
    addShadow(faces, x, z, 1.25 * scale, 1.0 * scale, 0.18);
    box(faces, [x, 1.35 * scale, z], [0.42 * scale, 2.7 * scale, 0.42 * scale], "#76513a");
    ellipsoid(faces, [x, 3.25 * scale, z], [1.45 * scale, 1.55 * scale, 1.35 * scale], "#2f6b4b", null, null, 9, 5);
    ellipsoid(faces, [x - 0.65 * scale, 3.0 * scale, z + 0.2 * scale], [1.0 * scale, 1.1 * scale, 1.0 * scale], "#3f8055", null, null, 8, 4);
    ellipsoid(faces, [x + 0.65 * scale, 3.55 * scale, z - 0.15 * scale], [0.95 * scale, 1.15 * scale, 0.9 * scale], "#4b8b58", null, null, 8, 4);
  }

  function addHuman(faces, time) {
    const x = 0;
    const z = -13;
    addShadow(faces, x, z, 0.65, 0.5, 0.2);
    box(faces, [x - 0.22, 0.55, z], [0.22, 1.1, 0.25], "#263c52");
    box(faces, [x + 0.22, 0.55, z], [0.22, 1.1, 0.25], "#263c52");
    box(faces, [x, 1.45, z], [0.85, 1.15, 0.42], "#e76f51");
    ellipsoid(faces, [x, 2.25, z], [0.34, 0.38, 0.32], "#d99a72", null, null, 9, 4);
    box(faces, [x, 2.58, z], [0.72, 0.12, 0.65], "#f4c95d");
    box(faces, [x - 0.52, 1.5, z], [0.2, 0.9, 0.22], "#d99a72");
    const throwLift = Math.max(0, Math.sin(time * 1.4)) * 0.35;
    box(faces, [x + 0.58, 1.65 + throwLift, z - 0.1], [0.2, 0.95, 0.22], "#d99a72");
  }

  function addEnvironment(faces, time) {
    const grass = ["#5b8754", "#648f59", "#527d4e", "#6b9560"];
    for (let x = -24; x < 24; x += 3) {
      for (let z = -24; z < 24; z += 3) {
        const color = grass[Math.abs((x / 3 + z / 3) | 0) % grass.length];
        addFace(faces, [[x, 0, z], [x + 3, 0, z], [x + 3, 0, z + 3], [x, 0, z + 3]], color, { depthBias: 1000 });
      }
    }
    for (let z = -15; z < 15; z += 2.5) {
      addFace(faces, [[-1.5, 0.012, z], [1.5, 0.012, z], [1.5, 0.012, z + 2.5], [-1.5, 0.012, z + 2.5]], z % 5 === 0 ? "#c7a36d" : "#bd9865", { depthBias: 999 });
    }
    const trees = [
      [-15, -12, 1.15], [14, -11, 1.0], [-17, -2, 1.25], [17, 0, 1.2],
      [-15, 10, 1.0], [15, 12, 1.15], [-8, -17, 0.9], [9, -18, 1.1],
      [-20, 17, 1.3], [20, 18, 1.1]
    ];
    trees.forEach(([x, z, scale]) => addTree(faces, x, z, scale));
    for (let index = 0; index < 8; index += 1) {
      const x = index % 2 ? -12.8 : 12.8;
      const z = -10 + index * 3;
      box(faces, [x, 0.55, z], [0.18, 1.1, 0.18], "#e8d7a5");
      box(faces, [x, 0.9, z + 1.4], [0.12, 0.12, 2.8], "#e8d7a5");
    }
    addHuman(faces, time);
  }

  function dogTransform(dog) {
    const cosine = Math.cos(dog.heading);
    const sine = Math.sin(dog.heading);
    return (point) => [
      dog.x + point[0] * cosine - point[2] * sine,
      dog.y + point[1],
      dog.z + point[0] * sine + point[2] * cosine
    ];
  }

  function addDog(faces, dog) {
    addShadow(faces, dog.x, dog.z, 0.72 - dog.y * 0.08, 1.05 - dog.y * 0.08, 0.25);
    const transform = dogTransform(dog);
    const gait = dog.gait || 0;
    const legPositions = [[-0.36, -0.55], [0.36, -0.55], [-0.36, 0.62], [0.36, 0.62]];
    legPositions.forEach(([x, z], index) => {
      const lift = Math.max(0, Math.sin(gait + index * Math.PI * 0.5)) * 0.16;
      box(faces, [x, 0.48 + lift, z], [0.2, 0.82, 0.22], index < 2 ? "#a96b3d" : "#c18a50", transform);
      box(faces, [x, 0.12 + lift, z - 0.06], [0.25, 0.18, 0.34], "#302a29", transform);
    });
    ellipsoid(faces, [0, 1.18, 1.18], [0.18, 0.2, 0.78], "#3b3030", transform, null, 8, 4);
    ellipsoid(faces, [0, 1.1, 0.15], [0.58, 0.55, 1.0], "#bd8148", transform, null, 12, 6);
    ellipsoid(faces, [0, 1.43, 0.2], [0.53, 0.23, 0.83], "#302b2c", transform, null, 10, 4);
    ellipsoid(faces, [0, 1.18, -0.66], [0.5, 0.58, 0.46], "#c58b50", transform, null, 10, 5);
    box(faces, [0, 1.38, -0.55], [0.88, 0.13, 0.2], "#e76f51", transform);
    ellipsoid(faces, [0, 1.68, -0.88], [0.48, 0.5, 0.48], "#c58b50", transform, null, 12, 6);
    ellipsoid(faces, [0, 1.46, -1.28], [0.3, 0.25, 0.42], "#d9a36c", transform, null, 9, 4);
    ellipsoid(faces, [0, 1.5, -1.65], [0.16, 0.13, 0.12], "#252526", transform, null, 8, 4);
    pyramid(faces, [-0.32, 1.98, -0.86], [0.2, 0.18], 0.68, "#302b2c", transform);
    pyramid(faces, [0.32, 1.98, -0.86], [0.2, 0.18], 0.68, "#302b2c", transform);
    ellipsoid(faces, [-0.2, 1.76, -1.28], [0.055, 0.07, 0.045], "#171b1d", transform, null, 7, 3);
    ellipsoid(faces, [0.2, 1.76, -1.28], [0.055, 0.07, 0.045], "#171b1d", transform, null, 7, 3);
    box(faces, [0, 1.25, -1.48], [0.16, 0.22, 0.08], "#ef8f91", transform);
  }

  function frisbeeTransform(position, spin) {
    const tiltX = Math.sin(spin * 0.7) * 0.18;
    const tiltZ = Math.cos(spin * 0.5) * 0.12;
    const cosineX = Math.cos(tiltX), sineX = Math.sin(tiltX);
    const cosineZ = Math.cos(tiltZ), sineZ = Math.sin(tiltZ);
    const cosineY = Math.cos(spin), sineY = Math.sin(spin);
    return (point) => {
      const x = point[0];
      const y = point[1] * cosineX - point[2] * sineX;
      const z = point[1] * sineX + point[2] * cosineX;
      const x2 = x * cosineZ - y * sineZ;
      const y2 = x * sineZ + y * cosineZ;
      return [position.x + x2 * cosineY + z * sineY, position.y + y2, position.z - x2 * sineY + z * cosineY];
    };
  }

  function addFrisbee(faces, frisbee) {
    if (!frisbee || !frisbee.position) return;
    const transform = frisbeeTransform(frisbee.position, frisbee.spin || 0);
    disc(faces, [0, 0, 0], 0.58, "#168da8", transform, null, 20, 0.1, "#55d6e8");
    disc(faces, [0, 0.061, 0], 0.42, "#71e6e0", transform, null, 20, 0.015, "#b8fff2");
  }

  function addTarget(faces, frisbee, time) {
    if (!frisbee || !frisbee.target || frisbee.status === "caught") return;
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    disc(faces, [frisbee.target.x, 0.045, frisbee.target.z], 0.78 * pulse,
      "rgba(255,209,102,0.22)", null, { noShade: true, depthBias: 400 }, 24, 0.01);
    box(faces, [frisbee.target.x - 0.95, 0.06, frisbee.target.z], [0.28, 0.04, 0.08], "#ffd166");
    box(faces, [frisbee.target.x + 0.95, 0.06, frisbee.target.z], [0.28, 0.04, 0.08], "#ffd166");
  }

  function cameraBasis(position, target, height) {
    const forward = normalize(subtract(target, position));
    const right = normalize(cross(forward, [0, 1, 0]));
    const up = normalize(cross(right, forward));
    return { position, forward, right, up, focal: height * 1.05 };
  }

  function makeCamera(state, time, attract, height) {
    if (attract) {
      const drift = Math.sin(time * 0.18) * 0.7;
      return cameraBasis([5 + drift, 4.7, 10], [-2.1, 1.1, 0], height);
    }
    const dog = state.dog;
    return cameraBasis(
      [dog.x - dog.vx * 0.06, 4.35 + dog.y * 0.25, dog.z + 7.8],
      [dog.x + dog.vx * 0.1, 1.0 + dog.y * 0.35, dog.z - 2.2],
      height
    );
  }

  function toCamera(point, camera) {
    const relative = subtract(point, camera.position);
    return [dot(relative, camera.right), dot(relative, camera.up), dot(relative, camera.forward)];
  }

  function clipNear(points, near) {
    const result = [];
    for (let index = 0; index < points.length; index += 1) {
      const current = points[index];
      const next = points[(index + 1) % points.length];
      const currentInside = current[2] >= near;
      const nextInside = next[2] >= near;
      if (currentInside) result.push(current);
      if (currentInside !== nextInside) {
        const amount = (near - current[2]) / (next[2] - current[2]);
        result.push([
          current[0] + (next[0] - current[0]) * amount,
          current[1] + (next[1] - current[1]) * amount,
          near
        ]);
      }
    }
    return result;
  }

  function projectCamera(point, camera, width, height) {
    return [width / 2 + point[0] * camera.focal / point[2], height / 2 - point[1] * camera.focal / point[2]];
  }

  function drawBackground(ctx, width, height, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#172b46");
    sky.addColorStop(0.48, "#67869a");
    sky.addColorStop(0.72, "#e5a078");
    sky.addColorStop(1, "#f3c17e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * 0.78;
    const sunY = height * 0.25;
    const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.22);
    sun.addColorStop(0, "rgba(255,239,177,.85)");
    sun.addColorStop(0.18, "rgba(255,209,122,.35)");
    sun.addColorStop(1, "rgba(255,209,122,0)");
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255,239,177,.8)";
    ctx.beginPath(); ctx.arc(sunX, sunY, Math.min(width, height) * 0.045, 0, TAU); ctx.fill();

    ctx.save();
    for (let index = 0; index < 6; index += 1) {
      const x = ((index * 233 + time * (5 + index)) % (width + 360)) - 180;
      const y = height * (0.12 + (index % 3) * 0.075);
      ctx.fillStyle = `rgba(255,244,214,${0.07 + index * 0.012})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 85 + index * 9, 18 + index * 2, 0, 0, TAU);
      ctx.ellipse(x + 55, y + 4, 60, 15, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "rgba(40,75,70,.35)";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.57);
    for (let x = 0; x <= width + 80; x += 80) {
      ctx.lineTo(x, height * 0.53 + Math.sin(x * 0.009) * height * 0.035);
    }
    ctx.lineTo(width, height * 0.7); ctx.lineTo(0, height * 0.7); ctx.closePath(); ctx.fill();
  }

  function renderFaces(ctx, faces, camera, width, height) {
    const drawables = [];
    faces.forEach((face) => {
      const cameraPoints = face.vertices.map((point) => toCamera(point, camera));
      const clipped = clipNear(cameraPoints, 0.12);
      if (clipped.length < 3) return;
      const points = clipped.map((point) => projectCamera(point, camera, width, height));
      const depth = clipped.reduce((sum, point) => sum + point[2], 0) / clipped.length;
      drawables.push({
        points, depth: depth + (face.depthBias || 0),
        color: face.noShade ? face.color : shadeColor(face.color, face.vertices)
      });
    });
    drawables.sort((a, b) => b.depth - a.depth);
    ctx.lineJoin = "round";
    drawables.forEach((item) => {
      ctx.beginPath();
      ctx.moveTo(item.points[0][0], item.points[0][1]);
      for (let index = 1; index < item.points.length; index += 1) ctx.lineTo(item.points[index][0], item.points[index][1]);
      ctx.closePath();
      ctx.fillStyle = item.color;
      ctx.fill();
    });
  }

  function drawMarker(ctx, camera, point, width, height, color, radius, squash) {
    const cameraPoint = toCamera(point, camera);
    if (cameraPoint[2] <= 0.12) return;
    const screen = projectCamera(cameraPoint, camera, width, height);
    const size = Math.max(5, radius * camera.focal / cameraPoint[2]);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.ellipse(screen[0], screen[1], size, size * (squash || 1), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    if (!this.ctx) throw new Error("Canvas 2D is not available in this browser.");
    this.width = 0;
    this.height = 0;
    this.particles = [];
    this.resize();
  }

  Renderer.prototype.resize = function () {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  Renderer.prototype.burst = function (position, color) {
    const origin = Array.isArray(position) ? position : [position.x, position.y, position.z];
    for (let index = 0; index < 20; index += 1) {
      const angle = TAU * index / 20;
      const speed = 1.5 + (index % 5) * 0.35;
      this.particles.push({
        position: origin.slice(), color,
        velocity: [Math.cos(angle) * speed, 2 + (index % 4) * 0.45, Math.sin(angle) * speed],
        life: 0.8 + (index % 3) * 0.12
      });
    }
  };

  Renderer.prototype.render = function (state, time, attract, dt) {
    const ctx = this.ctx;
    const width = this.width;
    const height = this.height;
    const camera = makeCamera(state, time, attract, height);
    drawBackground(ctx, width, height, time);

    const faces = [];
    addEnvironment(faces, time);
    addTarget(faces, state.frisbee, time);
    addDog(faces, state.dog);
    addFrisbee(faces, state.frisbee);
    renderFaces(ctx, faces, camera, width, height);

    if (state.frisbee && state.frisbee.target && state.frisbee.status !== "caught") {
      drawMarker(ctx, camera, [state.frisbee.target.x, 0.08, state.frisbee.target.z], width, height, "rgba(255,209,102,.85)", 0.82, 0.35);
    }
    if (state.frisbee && state.frisbee.position) {
      const position = state.frisbee.position;
      drawMarker(ctx, camera, [position.x, position.y, position.z], width, height, "rgba(113,230,224,.8)", 0.62, 1);
    }

    dt = Math.min(Math.max(dt || 0, 0), 0.05);
    this.particles = this.particles.filter((particle) => particle.life > 0);
    this.particles.forEach((particle) => {
      particle.life -= dt;
      particle.position[0] += particle.velocity[0] * dt;
      particle.position[1] += particle.velocity[1] * dt;
      particle.position[2] += particle.velocity[2] * dt;
      particle.velocity[1] -= 5 * dt;
      const cameraPoint = toCamera(particle.position, camera);
      if (cameraPoint[2] <= 0.12 || particle.life <= 0) return;
      const screen = projectCamera(cameraPoint, camera, width, height);
      ctx.save();
      ctx.globalAlpha = Math.min(1, particle.life * 1.5);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(screen[0], screen[1], 3 + particle.life * 2, 0, TAU);
      ctx.fill();
      ctx.restore();
    });
  };

  root.FrisbeeRenderer = { create: (canvas) => new Renderer(canvas) };
})(window);
