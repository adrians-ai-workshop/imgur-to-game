"use strict";

const el = id => document.getElementById(id);
const duration = stops.at(-1)[0];
const seek = el("seek");
seek.max = duration;
const stamp = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC"
});

function christmasClock(now) {
  const december = now.getMonth() === 11;
  const holiday = december && [24, 25].includes(now.getDate());
  const year = now.getFullYear() - Number(!december || now.getDate() < 24);
  const launch = Date.UTC(year, 11, 24, 11);
  const elapsed = (now.getTime() - launch) / 1000;
  // Match the time of day to the 24-hour window beginning at takeoff.
  return { launch, holiday, seconds: holiday ? elapsed : elapsed % 86400 };
}

let offset = null;
let paused = false;
let seconds = 0;
let globe = false;

function locate(rows, t) {
  let low = 0, high = rows.length;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (rows[mid][0] <= t) low = mid;
    else high = mid;
  }
  return low;
}

function update() {
  const clock = christmasClock(new Date());
  if (!paused) seconds = offset === null ? clock.seconds : offset + performance.now() / 1000;
  if (offset !== null && seconds >= duration) {
    seconds = duration;
    paused = true;
  }
  const t = Math.max(0, Math.min(duration, seconds));
  const i = locate(stops, t);
  const before = seconds < 0, done = seconds >= duration;
  const remaining = Math.ceil(before ? -seconds : done ? 0 : stops[i + 1][0] - t);
  const countdown = new Date(remaining * 1000).toISOString().slice(11, 19);
  el("mode").textContent = paused ? "Paused" : offset !== null || !clock.holiday ? "Flight replay" : "Christmas clock";
  el("date").textContent = stamp.format(clock.launch + seconds * 1000) + " UTC";
  el("from").textContent = before ? "Preparing at" : done ? "Back home" : "Last seen";
  el("previous").textContent = stops[i][1];
  el("to").textContent = before ? "Takeoff in" : done ? "Journey complete" : `Next in ${countdown}`;
  el("next").textContent = before ? countdown : done ? "Merry Christmas!" : stops[i + 1][1];
  el("gifts").textContent = Math.floor(8283851939 * t / duration).toLocaleString("en-US");
  el("play").textContent = done ? "Replay" : paused ? "Play" : "Pause";
  seek.value = t;
}

el("start").onclick = () => {
  el("intro").hidden = true;
  el("tracker").hidden = false;
  update();
  setInterval(update, 250);
  el("view").focus();
};
el("view").onclick = () => {
  globe = document.body.classList.toggle("map");
  el("view").textContent = globe ? "Sleigh view" : "Globe view";
};
let zoom = 1;
function changeZoom(factor) {
  zoom = Math.min(16, Math.max(1, zoom * factor));
  el("level").textContent = `${zoom}\u00d7`;
  el("closer").disabled = zoom === 16;
  el("farther").disabled = zoom === 1;
}
el("closer").onclick = () => changeZoom(2);
el("farther").onclick = () => changeZoom(.5);
el("tracker").addEventListener("wheel", event => {
  if (!globe || event.ctrlKey || !event.deltaY || event.target.closest("footer")) return;
  event.preventDefault();
  changeZoom(event.deltaY < 0 ? 2 : .5);
}, { passive: false });
seek.oninput = () => {
  seconds = seek.valueAsNumber;
  offset = seconds - performance.now() / 1000;
  update();
};
el("play").onclick = () => {
  if (seconds >= duration) {
    seconds = 0;
    paused = false;
  } else paused = !paused;
  offset = seconds - performance.now() / 1000;
  update();
};
el("sync").onclick = () => {
  paused = false;
  offset = null;
  update();
};

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const scene = el("scene");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const particles = Array.from({length: 240}, () => [Math.random(), Math.random(), Math.random()]);
const rad = Math.PI / 180;
function unit(lon, lat) {
  const r = Math.cos(lat * rad);
  return [r * Math.cos(lon * rad), r * Math.sin(lon * rad), Math.sin(lat * rad)];
}
const land = coasts.map(line => line.map(([lon, lat]) => unit(lon, lat)));
const grid = [];
for (let a = -180; a < 180; a += 30) {
  grid.push(Array.from({length: 91}, (_, i) => unit(a, i * 2 - 90)));
  if (Math.abs(a) < 90) grid.push(Array.from({length: 181}, (_, i) => unit(i * 2 - 180, a)));
}

let facing = 1;
let pitch = 0;
function drawSanta(time, east, north) {
  // Keep the last heading while Santa hovers over a stop.
  if (Math.abs(east) > .01) facing = Math.sign(east);
  const climb = Math.hypot(east, north) > .01 ? -Math.atan2(north, Math.abs(east)) : 0;
  const target = Math.max(-.3, Math.min(.3, climb));
  pitch += (target - pitch) * (reduced.matches ? 1 : .05);
  ctx.save();
  ctx.scale(facing, 1);
  ctx.rotate(pitch);
  drawTeam(ctx, time, Math.min(innerWidth * .55, 130 + 50 * Math.log2(zoom)));
  ctx.restore();
}

function drawGlobe(time) {
  const t = Math.max(0, Math.min(samples.at(-1)[0], seconds));
  const index = locate(samples, t);
  const [start, lat, lon] = samples[index];
  const [end, lat2, lon2] = samples[index + 1] || samples[index];
  const fraction = end === start ? 0 : (t - start) / (end - start);
  const phi = (lat + fraction * (lat2 - lat)) * rad;
  const lambda = (lon + fraction * ((lon2 - lon + 540) % 360 - 180)) * rad;
  const sin = Math.sin(lambda), cos = Math.cos(lambda);
  const up = Math.sin(phi), forward = Math.cos(phi);
  const top = el("tracker").querySelector("header").getBoundingClientRect().bottom;
  const bottom = el("tracker").querySelector("footer").getBoundingClientRect().top;
  const radius = zoom * Math.max(10, Math.min(innerWidth * .44, (bottom - top) * .45));
  ctx.save();
  ctx.translate(innerWidth / 2, (top + bottom) / 2);
  const ocean = ctx.createRadialGradient(-radius * .3, -radius * .4, 0, 0, 0, radius);
  ocean.addColorStop(0, "#135578");
  ocean.addColorStop(.94, "#031a39");
  ocean.addColorStop(1, "#318aaa");
  ctx.fillStyle = ocean;
  ctx.shadowColor = "#4ac8ff";
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.fill();
  ctx.shadowBlur = 0;
  function line(points) {
    let pen = false;
    for (const [x, y, z] of points) {
      const depth = x * cos + y * sin;
      if (depth * forward + z * up < 0) {
        pen = false;
        continue;
      }
      const px = radius * (y * cos - x * sin);
      const py = radius * (depth * up - z * forward);
      if (pen) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
      pen = true;
    }
  }
  ctx.beginPath();
  grid.forEach(line);
  ctx.strokeStyle = "#a2dcff30";
  ctx.stroke();
  ctx.beginPath();
  land.forEach(line);
  ctx.strokeStyle = "#7febe0";
  ctx.stroke();
  ctx.beginPath();
  line(samples.slice(locate(samples, t - 2400), index + 1).map(([, y, x]) => unit(x, y)));
  ctx.lineTo(0, 0);
  ctx.strokeStyle = "#ffda83";
  ctx.lineWidth = 2;
  ctx.stroke();
  drawSanta(time, ((lon2 - lon + 540) % 360 - 180) * forward, lat2 - lat);
  ctx.restore();
}

function resize() {
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
addEventListener("resize", resize);
resize();

function draw(ms) {
  const time = reduced.matches ? 0 : ms / 1000;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const rect = scene.getBoundingClientRect();
  for (const [x, y, z] of particles) {
    const spark = !globe && z > .55;
    const speed = (z + .1) * time;
    const px = spark ? rect.left + rect.width * (.85 - (x + speed * .25) % .85)
      : innerWidth * (1 - (x + speed * .04) % 1);
    const py = spark ? rect.top + rect.height * (.6 + .1 * (y - .5) - .16 * (px / innerWidth - .45) ** 2)
      : innerHeight * ((y + speed * .07) % 1);
    const size = spark ? 1.6 + Math.sin(x * 90 + time * 4) : 1 + z * 3;
    ctx.fillStyle = spark ? "#ffe69c" : "#e4f5ff99";
    ctx.fillRect(px, py, size, size);
    if (spark && size > 2.35) {
      ctx.fillRect(px - 3, py + 1, 9, 1);
      ctx.fillRect(px + 1, py - 3, 1, 9);
    }
  }
  if (globe) drawGlobe(time);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
