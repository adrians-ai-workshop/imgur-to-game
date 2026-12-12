// hud.js - DOM overlay HUD plus a minimap derived from the real track
// centreline with driver markers. Text updates are cheap; the map path is
// pre-rendered once to an offscreen canvas and blitted each frame.

import { LIVERIES } from "./cars.js";

export function createHud(track) {
  const el = {
    hud: document.getElementById("hud"),
    pos: document.getElementById("hud-pos"),
    clock: document.getElementById("hud-clock"),
    district: document.getElementById("hud-district"),
    road: document.getElementById("hud-road"),
    mph: document.getElementById("hud-mph"),
    gear: document.getElementById("hud-gear"),
    nitro: document.getElementById("hud-nitro-fill"),
    draft: document.getElementById("hud-draft"),
    map: document.getElementById("minimap"),
  };
  const mctx = el.map.getContext("2d");
  const W = el.map.width, H = el.map.height, M = 12;

  // Project the centreline into map space (north up, true-map east right:
  // world +x is west, so negate it back for the 2D map).
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < track.N; i += 6) {
    const x = -track.px[i], z = track.pz[i];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const scale = Math.min((W - 2 * M) / (maxX - minX), (H - 2 * M) / (maxZ - minZ));
  const ox = M + ((W - 2 * M) - (maxX - minX) * scale) / 2;
  const oz = M + ((H - 2 * M) - (maxZ - minZ) * scale) / 2;
  const projX = (x) => ox + (x - minX) * scale;
  const projY = (z) => H - (oz + (z - minZ) * scale);

  const base = document.createElement("canvas");
  base.width = W; base.height = H;
  {
    const g = base.getContext("2d");
    g.lineJoin = "round"; g.lineCap = "round";
    for (const pass of [[5.5, "#0a0d12"], [3, "#dfe3e8"]]) {
      g.strokeStyle = pass[1]; g.lineWidth = pass[0];
      g.beginPath();
      for (let i = 0; i <= track.N; i += 6) {
        const j = i % track.N;
        const x = projX(track.px[j]), y = projY(track.pz[j]);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
    }
    // start/finish tick
    const p = track.sampleAt(track.startS, {});
    g.fillStyle = "#ffd23e";
    g.fillRect(projX(-p.x) - 3, projY(p.z) - 3, 6, 6);
  }

  const carColors = LIVERIES.map((l) => "#" + l.body.toString(16).padStart(6, "0"));

  function fmtTime(ms) {
    const t = Math.max(0, ms);
    const m = Math.floor(t / 60000);
    const s = Math.floor((t % 60000) / 1000);
    const d = Math.floor((t % 1000) / 100);
    return `${m}:${String(s).padStart(2, "0")}.${d}`;
  }

  return {
    el,
    fmtTime,
    show(v) { el.hud.hidden = !v; },
    update(st) {
      el.pos.textContent = `P${st.pos}/${st.total}`;
      el.clock.textContent = fmtTime(st.timeMs);
      el.district.textContent = st.district.toUpperCase();
      el.road.textContent = st.road;
      el.mph.textContent = String(Math.round(st.mph));
      el.gear.textContent = st.gear > 0 ? `G${st.gear}` : "N";
      el.nitro.style.width = `${Math.round(st.nitro01 * 100)}%`;
      el.nitro.parentElement.classList.toggle("boosting", st.boosting);
      el.draft.hidden = !st.draft;
      // minimap
      mctx.clearRect(0, 0, W, H);
      mctx.drawImage(base, 0, 0);
      for (const c of st.cars) {
        const x = projX(-c.x), y = projY(c.z);
        mctx.beginPath();
        mctx.arc(x, y, c.player ? 4.5 : 3.2, 0, 7);
        mctx.fillStyle = carColors[c.liv];
        mctx.fill();
        if (c.player) {
          mctx.lineWidth = 1.6;
          mctx.strokeStyle = "#ffffff";
          mctx.stroke();
        }
      }
    },
  };
}