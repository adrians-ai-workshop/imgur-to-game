(() => {
'use strict';

// ---------- Config ----------
const W = 1280, H = 720, SS = 2;
const REELS = 5, ROWS = 3, LINES = 10;
const CELL_W = 160, CELL_H = 138, GAP = 10;
const GRID_W = REELS * CELL_W + (REELS - 1) * GAP;
const GRID_H = ROWS * CELL_H;
const GRID_X = (W - GRID_W) / 2;
const GRID_Y = 126;
const SYM_SIZE = 122;
const SPIN_SPEED = 2700;
const START_BALANCE = 10000;
const BET_LEVELS = [20, 50, 100, 200, 500, 1000, 2000, 5000];
const FS_AWARD = 10, FS_MULT = 2;
const FONT_TITLE = "'Rye', Georgia, serif";
const FONT_UI = "'Trebuchet MS', 'Segoe UI', Arial, sans-serif";

const IDS = ['J', 'Q', 'K', 'A', 'SHOE', 'LANTERN', 'PICK', 'NUGGET', 'WILD', 'SCATTER'];
const NAMES = { J: 'JACK', Q: 'QUEEN', K: 'KING', A: 'ACE', SHOE: 'HORSESHOE', LANTERN: 'LANTERN', PICK: 'PICKAXE', NUGGET: 'GOLD NUGGET', WILD: 'WILD', SCATTER: 'DYNAMITE' };
// Line-bet multipliers for 3 / 4 / 5 of a kind
const PAYTABLE = {
    J: [10, 30, 100], Q: [10, 30, 100], K: [15, 45, 125], A: [15, 50, 150],
    SHOE: [22, 75, 250], LANTERN: [30, 125, 375], PICK: [50, 190, 700], NUGGET: [100, 375, 1800], WILD: [180, 700, 3500]
};
const SCATTER_PAY = { 3: 2, 4: 10, 5: 50 }; // x total bet
const WEIGHTS = { J: 26, Q: 24, K: 22, A: 20, SHOE: 12, LANTERN: 9, PICK: 6, NUGGET: 4, WILD: 4, SCATTER: 4 };
const PAYLINES = [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 0]
];
const LINE_COLORS = ['#ffe14a', '#ff6a5a', '#5ad1ff', '#8dff6a', '#ff8ae6', '#ffa53a', '#b48aff', '#4affc8', '#ff4a7a', '#d6ff4a'];
const TIER_NAMES = ['', 'BIG WIN', 'MEGA WIN', 'EPIC WIN'];

// ---------- Setup ----------
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const sprites = Symbols.build();

const reelBags = Array.from({ length: REELS }, (_, i) => {
    const items = []; let tot = 0;
    for (const id of IDS) {
        let w = WEIGHTS[id];
        if (id === 'WILD' && (i === 0 || i === REELS - 1)) w = 0;
        if (w > 0) { tot += w; items.push([id, tot]); }
    }
    return { items, tot };
});
function randomSymbol(i) {
    const b = reelBags[i];
    const r = Math.random() * b.tot;
    for (const [id, c] of b.items) if (r < c) return id;
    return b.items[b.items.length - 1][0];
}
const makeGrid = () => Array.from({ length: REELS }, (_, i) => [0, 1, 2].map(() => randomSymbol(i)));

// ---------- Game logic ----------
function evaluate(grid, lineBet, totalBet, mult = 1) {
    const lines = [];
    PAYLINES.forEach((pl, li) => {
        const syms = pl.map((row, reel) => grid[reel][row]);
        let wildRun = 0;
        while (wildRun < REELS && syms[wildRun] === 'WILD') wildRun++;
        let base = null, count = 0;
        for (const s of syms) {
            if (s === 'SCATTER') break;
            if (s === 'WILD') { count++; continue; }
            if (base === null) { base = s; count++; } else if (base === s) count++; else break;
        }
        let best = null;
        if (wildRun >= 3) best = { sym: 'WILD', count: wildRun, mult: PAYTABLE.WILD[wildRun - 3] };
        if (base && count >= 3) {
            const m = PAYTABLE[base][count - 3];
            if (!best || m > best.mult) best = { sym: base, count, mult: m };
        }
        if (best) {
            lines.push({
                line: li, sym: best.sym, count: best.count,
                pay: Math.round(lineBet * best.mult * mult),
                cells: Array.from({ length: best.count }, (_, r) => [r, pl[r]])
            });
        }
    });
    const scatterCells = [];
    grid.forEach((col, r) => col.forEach((s, row) => { if (s === 'SCATTER') scatterCells.push([r, row]); }));
    const scatterCount = scatterCells.length;
    const scatterPay = SCATTER_PAY[scatterCount] ? SCATTER_PAY[scatterCount] * totalBet * mult : 0;
    const total = lines.reduce((a, l) => a + l.pay, 0) + scatterPay;
    return { lines, scatterCells, scatterCount, scatterPay, total };
}

// ---------- State ----------
let dpr = 1, scale = 1, ox = 0, oy = 0;
let clock = performance.now();
let started = false;
let balance = START_BALANCE, pendingCredit = 0;
let betIdx = 2;
let winShown = 0, countup = null;
let autoplay = false, turbo = false;
let busy = false, spinQueued = false;
let message = '';
let hl = null;
let overlay = null;
let showPaytable = false;
let shake = 0;
let hover = null;
let pointer = { x: -1, y: -1 };
const fs = { active: false, left: 0, total: 0 };
const grid = makeGrid();
const particles = [], dust = [];
let pendingLands = 0, landResolve = null;

const totalBet = () => BET_LEVELS[betIdx];
const lineBet = () => totalBet() / LINES;
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOutBack = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

const waiters = new Set();
function wait(ms) {
    return new Promise(res => {
        const h = { res };
        h.t = setTimeout(() => { waiters.delete(h); res(); }, ms);
        waiters.add(h);
    });
}
function skipWaits() { waiters.forEach(h => { clearTimeout(h.t); h.res(); }); waiters.clear(); }

// ---------- Reels ----------
class Reel {
    constructor(i) {
        this.i = i;
        this.x = GRID_X + i * (CELL_W + GAP);
        // cells[0] is hidden above the window, cells[1..ROWS] are visible, last is hidden below
        this.cells = Array.from({ length: ROWS + 2 }, () => randomSymbol(i));
        for (let r = 0; r < ROWS; r++) grid[i][r] = this.cells[r + 1];
        this.offset = 0; this.speed = 0; this.state = 'idle';
        this.queue = []; this.stopAt = 0; this.anticipate = false;
        this.landT = 0; this.landFrom = 0;
    }
    get moving() { return this.state === 'spinning' || this.state === 'stopping'; }
    start() { this.state = 'spinning'; this.speed = 0; this.queue = []; }
    stopWith(col) {
        this.queue = [col[2], col[1], col[0], randomSymbol(this.i)];
        this.state = 'stopping';
    }
    update(dt) {
        if (this.moving) {
            this.speed = Math.min(SPIN_SPEED, this.speed + SPIN_SPEED * dt * 8);
            this.offset += this.speed * dt;
            while (this.offset >= CELL_H) {
                this.offset -= CELL_H;
                this.cells.pop();
                if (this.state === 'stopping' && this.queue.length) {
                    this.cells.unshift(this.queue.shift());
                    if (!this.queue.length) {
                        this.state = 'landing'; this.landT = 0; this.landFrom = this.offset; this.speed = 0;
                        break;
                    }
                } else {
                    this.cells.unshift(randomSymbol(this.i));
                }
            }
        } else if (this.state === 'landing') {
            this.landT += dt;
            const u = clamp(this.landT / 0.34, 0, 1);
            this.offset = this.landFrom * (1 - u) + 15 * Math.sin(Math.PI * u) * (1 - u);
            if (u >= 1) {
                this.state = 'idle'; this.offset = 0; this.anticipate = false;
                onReelLanded(this.i);
            }
        }
    }
    draw() {
        ctx.save();
        ctx.beginPath(); ctx.rect(this.x, GRID_Y, CELL_W, GRID_H); ctx.clip();
        const blur = this.moving ? Math.min(1, this.speed / SPIN_SPEED) : 0;
        const cx = this.x + CELL_W / 2;
        for (let k = 0; k < this.cells.length; k++) {
            const cy = GRID_Y + (k - 1) * CELL_H + this.offset + CELL_H / 2;
            const spr = sprites[this.cells[k]];
            let size = SYM_SIZE;
            if (this.state === 'idle' && k >= 1 && k <= ROWS) size *= highlightScale(this.i, k - 1);
            if (blur > 0.3) {
                const d = blur * 24;
                ctx.globalAlpha = 0.3;
                ctx.drawImage(spr, cx - size / 2, cy - d - size / 2, size, size);
                ctx.drawImage(spr, cx - size / 2, cy + d - size / 2, size, size);
                ctx.globalAlpha = 0.75;
                ctx.drawImage(spr, cx - size / 2, cy - size / 2, size, size);
                ctx.globalAlpha = 1;
            } else {
                ctx.drawImage(spr, cx - size / 2, cy - size / 2, size, size);
            }
        }
        ctx.restore();
    }
}
const reels = Array.from({ length: REELS }, (_, i) => new Reel(i));

function onReelLanded(i) {
    SFX.reelStop(i);
    const col = reels[i].cells.slice(1, ROWS + 1);
    col.forEach((s, row) => {
        grid[i][row] = s;
        if (s === 'SCATTER') {
            SFX.scatter();
            shake = Math.max(shake, 6);
            sparkleBurst(reels[i].x + CELL_W / 2, GRID_Y + row * CELL_H + CELL_H / 2, 14);
        }
    });
    if (--pendingLands === 0 && landResolve) { const r = landResolve; landResolve = null; r(); }
}

function highlightScale(reel, row) {
    if (!hl) return 1;
    return hl.cells.has(reel * 10 + row) ? 1 + 0.08 * (0.5 + 0.5 * Math.sin((clock - hl.t0) / 1000 * 7)) : 0.94;
}

// ---------- Particles ----------
function sparkleBurst(x, y, n) {
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 160;
        particles.push({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0, life: 0, max: 0.5 + Math.random() * 0.5, size: 6 + Math.random() * 10, rot: 0, vr: 0 });
    }
}
function coinShower(n) {
    for (let i = 0; i < n; i++) {
        particles.push({
            type: 'coin', x: 240 + Math.random() * 800, y: -30 - Math.random() * 500,
            vx: (Math.random() - 0.5) * 120, vy: 150 + Math.random() * 250, g: 650,
            life: 0, max: 6, size: 12 + Math.random() * 10, rot: Math.random() * 6, vr: 6 + Math.random() * 8
        });
    }
}
function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.max || p.y > H + 60) { particles.splice(i, 1); continue; }
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    while (dust.length < 46) {
        dust.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 10, vy: -4 - Math.random() * 10, r: 0.8 + Math.random() * 2, a: Math.random() * 6 });
    }
    dust.forEach(d => {
        d.x += d.vx * dt; d.y += d.vy * dt; d.a += dt * 1.5;
        if (d.y < -5) { d.y = H + 5; d.x = Math.random() * W; }
    });
}
function drawParticles() {
    for (const p of particles) {
        if (p.type === 'coin') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.scale(Math.max(0.12, Math.abs(Math.cos(p.rot))), 1);
            ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fillStyle = '#ffd34d'; ctx.fill();
            ctx.lineWidth = 2.5; ctx.strokeStyle = '#b57a0c'; ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
            ctx.strokeStyle = '#fff0a0'; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.restore();
        } else {
            const k = 1 - p.life / p.max;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = k;
            Gfx.star4(ctx, p.x, p.y, p.size * k + 2, '#ffe9a0');
            ctx.restore();
        }
    }
}

// ---------- Static layers ----------
function makeLayer() {
    const cv = document.createElement('canvas');
    cv.width = W * SS; cv.height = H * SS;
    const c = cv.getContext('2d');
    c.scale(SS, SS);
    return [cv, c];
}

function buildBackground() {
    const [cv, c] = makeLayer();
    c.fillStyle = Gfx.lin(c, 0, 0, 0, H, [[0, '#0f0805'], [0.5, '#2c180a'], [1, '#120904']]);
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 4200; i++) {
        const x = Math.random() * W, y = Math.random() * H, r = 1 + Math.random() * 7;
        c.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${0.05 + Math.random() * 0.1})` : `rgba(255,190,110,${0.015 + Math.random() * 0.03})`;
        c.beginPath(); c.ellipse(x, y, r * 1.6, r, Math.random() * 3, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = Gfx.rad(c, W / 2, 330, 50, W / 2, 330, 640, [[0, 'rgba(255,160,60,0.3)'], [1, 'rgba(255,160,60,0)']]);
    c.fillRect(0, 0, W, H);
    // timber posts
    [[0, 64], [W - 64, 64]].forEach(([x, w]) => {
        c.fillStyle = Gfx.lin(c, x, 0, x + w, 0, [[0, '#2a1608'], [0.5, '#6b4020'], [1, '#2a1608']]);
        c.fillRect(x, 0, w, H);
        c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2;
        for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + i * w / 4, 0); c.lineTo(x + i * w / 4, H); c.stroke(); }
        for (let y = 40; y < H; y += 110) { c.fillStyle = '#9a9a9a'; c.beginPath(); c.arc(x + w / 2, y, 4, 0, Math.PI * 2); c.fill(); }
    });
    c.fillStyle = Gfx.lin(c, 0, 0, 0, 22, [[0, '#6b4020'], [1, '#2a1608']]);
    c.fillRect(0, 0, W, 22);
    // hanging lanterns
    [[120, 170], [W - 120, 170]].forEach(([x, y]) => {
        c.strokeStyle = '#2a2a2a'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(x, 22); c.lineTo(x, y - 40); c.stroke();
        c.drawImage(sprites.LANTERN, x - 38, y - 40, 76, 76);
    });
    c.fillStyle = Gfx.rad(c, W / 2, H / 2, 380, W / 2, H / 2, 800, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]);
    c.fillRect(0, 0, W, H);
    return cv;
}

function buildReelBack() {
    const [cv, c] = makeLayer();
    reels.forEach(r => {
        c.fillStyle = Gfx.rad(c, r.x + CELL_W / 2, GRID_Y + GRID_H / 2, 20, r.x + CELL_W / 2, GRID_Y + GRID_H / 2, 270, [[0, '#4a2c19'], [1, '#150b06']]);
        c.fillRect(r.x, GRID_Y, CELL_W, GRID_H);
        c.strokeStyle = 'rgba(255,200,120,0.07)'; c.lineWidth = 2;
        for (let k = 1; k < ROWS; k++) { c.beginPath(); c.moveTo(r.x + 10, GRID_Y + k * CELL_H); c.lineTo(r.x + CELL_W - 10, GRID_Y + k * CELL_H); c.stroke(); }
    });
    return cv;
}

function buildFrame() {
    const [cv, c] = makeLayer();
    const pad = 24, fx = GRID_X - pad, fy = GRID_Y - pad, fw = GRID_W + pad * 2, fh = GRID_H + pad * 2;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
    c.beginPath();
    Gfx.rr(c, fx, fy, fw, fh, 28);
    c.rect(GRID_X, GRID_Y, GRID_W, GRID_H);
    c.fillStyle = Gfx.lin(c, fx, fy, fx + fw, fy + fh, [[0, '#fff0a0'], [0.2, '#e0a81c'], [0.5, '#8a5a08'], [0.8, '#e8b52c'], [1, '#6a3f04']]);
    c.fill('evenodd');
    c.restore();
    c.lineWidth = 3; c.strokeStyle = '#3d2402';
    Gfx.rr(c, fx, fy, fw, fh, 28); c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.45)';
    Gfx.rr(c, fx + 4, fy + 4, fw - 8, fh - 8, 24); c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(60,30,0,0.6)';
    Gfx.rr(c, fx + 12, fy + 12, fw - 24, fh - 24, 14); c.stroke();
    // window inner shading
    c.fillStyle = Gfx.lin(c, 0, GRID_Y, 0, GRID_Y + 70, [[0, 'rgba(0,0,0,0.75)'], [1, 'rgba(0,0,0,0)']]);
    c.fillRect(GRID_X, GRID_Y, GRID_W, 70);
    c.fillStyle = Gfx.lin(c, 0, GRID_Y + GRID_H - 70, 0, GRID_Y + GRID_H, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.75)']]);
    c.fillRect(GRID_X, GRID_Y + GRID_H - 70, GRID_W, 70);
    // reel dividers
    for (let i = 1; i < REELS; i++) {
        const x = GRID_X + i * CELL_W + (i - 1) * GAP;
        c.fillStyle = Gfx.lin(c, x, 0, x + GAP, 0, [[0, '#4a2b04'], [0.5, '#e8b52c'], [1, '#4a2b04']]);
        c.fillRect(x, GRID_Y, GAP, GRID_H);
    }
    c.lineWidth = 4; c.strokeStyle = '#2a1500';
    c.strokeRect(GRID_X, GRID_Y, GRID_W, GRID_H);
    // rivets
    const rivet = (x, y, r) => {
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
        c.fillStyle = Gfx.rad(c, x - r / 3, y - r / 3, 1, x, y, r, [[0, '#fff6c8'], [1, '#8a5a08']]);
        c.fill(); c.lineWidth = 1; c.strokeStyle = '#3d2402'; c.stroke();
    };
    for (let x = fx + 50; x < fx + fw - 40; x += 60) { rivet(x, fy + 12, 4); rivet(x, fy + fh - 12, 4); }
    for (let y = fy + 50; y < fy + fh - 40; y += 60) { rivet(fx + 12, y, 4); rivet(fx + fw - 12, y, 4); }
    [[fx + 14, fy + 14], [fx + fw - 14, fy + 14], [fx + 14, fy + fh - 14], [fx + fw - 14, fy + fh - 14]].forEach(([x, y]) => {
        c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2);
        c.fillStyle = Gfx.rad(c, x - 3, y - 3, 1, x, y, 11, [[0, '#ffb0a0'], [0.5, '#d01818'], [1, '#500000']]);
        c.fill(); c.lineWidth = 2; c.strokeStyle = '#5a3604'; c.stroke();
    });
    return cv;
}

const bgLayer = buildBackground();
const reelBackLayer = buildReelBack();
const frameLayer = buildFrame();

// ---------- Drawing helpers ----------
function text(str, x, y, o = {}) {
    ctx.save();
    ctx.font = o.font || `16px ${FONT_UI}`;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.base || 'middle';
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.blur || 10; }
    if (o.stroke) { ctx.lineWidth = o.sw || 4; ctx.lineJoin = 'round'; ctx.strokeStyle = o.stroke; ctx.strokeText(str, x, y); }
    ctx.fillStyle = o.fill || '#fff';
    ctx.fillText(str, x, y);
    ctx.restore();
}
const goldFill = (y, h) => Gfx.lin(ctx, 0, y - h / 2, 0, y + h / 2, GOLD);

function panel(x, y, w, h, r = 14) {
    Gfx.rr(ctx, x, y, w, h, r);
    ctx.fillStyle = Gfx.lin(ctx, 0, y, 0, y + h, [[0, '#1c0f07'], [1, '#0a0503']]);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = Gfx.lin(ctx, 0, y, 0, y + h, [[0, '#ffd84d'], [1, '#7d4b06']]);
    ctx.stroke();
}

function circleButton(b, fill, content) {
    const hot = hover === b.id && b.enabled();
    ctx.save();
    ctx.globalAlpha = b.enabled() ? 1 : 0.4;
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = Gfx.lin(ctx, 0, b.y - b.r, 0, b.y + b.r, [[0, '#fff0a0'], [0.5, '#d9a21c'], [1, '#6a3f04']]);
    ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 4, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    if (hot) { ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(b.x, b.y - b.r * 0.25, b.r * 0.7, Math.PI * 1.1, Math.PI * 1.9);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.stroke();
    content(b);
    ctx.restore();
}

// ---------- Buttons ----------
const buttons = [
    { id: 'spin', x: 1102, y: 656, r: 58, enabled: () => started && !showPaytable, action: onSpin },
    { id: 'betDown', x: 322, y: 667, r: 21, enabled: () => canChangeBet() && betIdx > 0, action: () => changeBet(-1) },
    { id: 'betUp', x: 588, y: 667, r: 21, enabled: () => canChangeBet() && betIdx < BET_LEVELS.length - 1, action: () => changeBet(1) },
    { id: 'auto', x: 978, y: 667, r: 29, enabled: () => started && !fs.active, action: toggleAuto },
    { id: 'turbo', x: 1226, y: 667, r: 29, enabled: () => started, action: () => { turbo = !turbo; SFX.click(); } },
    { id: 'sound', x: 1236, y: 44, r: 22, enabled: () => true, action: () => { SFX.setMuted(!SFX.isMuted()); SFX.click(); } },
    { id: 'info', x: 44, y: 44, r: 22, enabled: () => started && !busy, action: () => { showPaytable = true; SFX.click(); } }
];
const hit = (b, x, y) => Math.hypot(x - b.x, y - b.y) <= b.r;
function canChangeBet() { return started && !busy && !showPaytable; }
function changeBet(d) {
    const n = clamp(betIdx + d, 0, BET_LEVELS.length - 1);
    if (n !== betIdx) { betIdx = n; SFX.click(); }
}
function toggleAuto() {
    autoplay = !autoplay;
    SFX.click();
    if (autoplay && !busy) playRound();
}

// ---------- Round flow ----------
function quickStop() {
    let k = 0;
    reels.forEach(r => {
        if (r.state === 'spinning') { r.stopAt = Math.min(r.stopAt, clock + k * 60); r.anticipate = false; k++; }
    });
}
const reelsMoving = () => reels.some(r => r.state !== 'idle');

function onSpin() {
    SFX.unlock();
    if (!started) return start();
    if (showPaytable) return;
    if (reelsMoving()) return quickStop();
    if (fs.active) return skipWaits();
    if (busy) { spinQueued = true; skipWaits(); return; }
    playRound();
}

function start() {
    started = true;
    SFX.welcome();
}

async function playRound() {
    if (busy) return;
    busy = true;
    try {
        do {
            spinQueued = false;
            const r = await spinOnce(false);
            if (!r) { autoplay = false; break; }
            if (r.scatterCount >= 3) await freeSpinFeature();
            if (autoplay && !spinQueued) {
                await wait(700);
                if (!autoplay) break;
                spinQueued = true;
            }
        } while (spinQueued);
    } finally {
        busy = false;
        message = '';
    }
}

async function spinOnce(free) {
    const bet = totalBet();
    if (!free) {
        if (balance < bet) {
            SFX.error();
            if (balance < BET_LEVELS[0]) {
                balance = START_BALANCE;
                message = 'OUT OF FUNDS - BALANCE REFILLED';
            } else {
                message = 'NOT ENOUGH BALANCE - LOWER YOUR BET';
                if (betIdx > 0) while (betIdx > 0 && BET_LEVELS[betIdx] > balance) betIdx--;
            }
            await wait(1600);
            return false;
        }
        balance -= bet;
    }
    winShown = 0; countup = null; pendingCredit = 0; hl = null; message = '';
    const result = makeGrid();
    // anticipation: slow down the last reels if two scatters have already landed
    const t0 = clock;
    const base = turbo ? 380 : 900, stagger = turbo ? 110 : 300;
    let extra = 0, scatters = 0;
    reels.forEach((r, i) => {
        if (i >= 2 && scatters >= 2) { extra += turbo ? 300 : 800; r.anticipate = true; }
        scatters += result[i].filter(s => s === 'SCATTER').length;
        r.stopAt = t0 + base + i * stagger + extra;
        r.result = result[i];
    });
    pendingLands = REELS;
    const landed = new Promise(res => { landResolve = res; });
    SFX.startSpin();
    reels.forEach(r => r.start());
    await landed;
    SFX.stopSpin();
    await wait(120);

    const mult = free ? FS_MULT : 1;
    const res = evaluate(grid, lineBet(), bet, mult);
    if (res.total > 0) await presentWin(res, free);
    return res;
}

async function presentWin(res, free) {
    const total = res.total, ratio = total / totalBet();
    const tier = ratio >= 100 ? 3 : ratio >= 40 ? 2 : ratio >= 15 ? 1 : 0;
    balance += total; pendingCredit = total; winShown = 0;
    const dur = tier ? [0, 4000, 5500, 7000][tier] : clamp(500 + ratio * 70, 500, 2200);
    countup = { t0: clock, dur: turbo && !tier ? dur / 2 : dur, to: total, lastTick: 0 };
    setHighlight(res, null);
    message = res.lines.length
        ? `${res.lines.length} WINNING LINE${res.lines.length > 1 ? 'S' : ''}${res.scatterPay ? ' + SCATTER' : ''}`
        : `${res.scatterCount} SCATTERS PAY ${money(res.scatterPay)}`;
    SFX.win(tier);
    sparkleBurst(W / 2, GRID_Y + GRID_H / 2, 24);
    if (tier) {
        overlay = { kind: 'win', title: TIER_NAMES[tier], t0: clock };
        coinShower(50 + tier * 45);
    } else {
        coinShower(6);
    }
    await wait(countup.dur);
    finishCountup();
    if (tier) { await wait(1800); overlay = null; }
    if (free) {
        await wait(500);
    } else {
        for (const l of res.lines) {
            if (spinQueued) break;
            setHighlight(res, l);
            message = `LINE ${l.line + 1}:  ${l.count} × ${NAMES[l.sym]}  =  ${money(l.pay)}`;
            await wait(turbo ? 450 : 1000);
        }
    }
    hl = null; message = '';
}

function finishCountup() {
    if (countup) { winShown = countup.to; pendingCredit = 0; countup = null; }
}

function setHighlight(res, line) {
    const cells = new Map();
    const src = line ? [line] : res.lines;
    src.forEach(l => l.cells.forEach(([r, row]) => cells.set(r * 10 + row, true)));
    if (!line) res.scatterCells.forEach(([r, row]) => cells.set(r * 10 + row, true));
    else if (res.scatterCells.length) res.scatterCells.forEach(([r, row]) => cells.set(r * 10 + row, true));
    hl = { cells, line: line || null, t0: clock };
}

async function freeSpinFeature() {
    SFX.freeSpins();
    overlay = { kind: 'info', title: 'FREE SPINS', big: String(FS_AWARD), sub: `ALL WINS ×${FS_MULT}`, t0: clock };
    coinShower(40);
    await wait(3200);
    overlay = null;
    fs.active = true; fs.left = FS_AWARD; fs.total = 0;
    while (fs.left > 0) {
        fs.left--;
        const r = await spinOnce(true);
        fs.total += r.total;
        if (r.scatterCount >= 3) {
            fs.left += FS_AWARD;
            SFX.freeSpins();
            overlay = { kind: 'info', title: 'RETRIGGER', big: '+' + FS_AWARD, sub: 'EXTRA FREE SPINS', t0: clock };
            await wait(2600);
            overlay = null;
        }
        await wait(450);
    }
    SFX.freeSpinsEnd();
    overlay = { kind: 'info', title: 'FREE SPINS COMPLETE', titleSize: 64, big: money(fs.total), sub: 'TOTAL FREE SPINS WIN', t0: clock };
    if (fs.total > 0) coinShower(60);
    await wait(4000);
    overlay = null;
    fs.active = false;
}

// ---------- Input ----------
function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale };
}
canvas.addEventListener('pointermove', e => {
    pointer = toLogical(e);
    const b = buttons.find(b => hit(b, pointer.x, pointer.y));
    hover = b ? b.id : null;
    canvas.style.cursor = b && b.enabled() ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('pointerdown', e => {
    SFX.unlock();
    const p = toLogical(e);
    if (!started) return start();
    if (showPaytable) { showPaytable = false; SFX.click(); return; }
    const b = buttons.find(b => hit(b, p.x, p.y));
    if (b) { if (b.enabled()) b.action(); return; }
    if (overlay && clock - overlay.t0 > 700) skipWaits();
    else if (busy && !reelsMoving()) skipWaits();
});
window.addEventListener('keydown', e => {
    if (e.repeat) return;
    SFX.unlock();
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (showPaytable) showPaytable = false; else onSpin(); }
    else if (e.code === 'Escape') showPaytable = false;
    else if (!started) return;
    else if (e.code === 'ArrowUp' || e.code === 'ArrowRight') { if (canChangeBet()) changeBet(1); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowLeft') { if (canChangeBet()) changeBet(-1); }
    else if (e.code === 'KeyM') { SFX.setMuted(!SFX.isMuted()); }
    else if (e.code === 'KeyA' && !fs.active) toggleAuto();
    else if (e.code === 'KeyT') turbo = !turbo;
    else if (e.code === 'KeyI' && !busy) showPaytable = !showPaytable;
});
function resize() {
    dpr = window.devicePixelRatio || 1;
    const cw = window.innerWidth, ch = window.innerHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    scale = Math.min(cw / W, ch / H);
    ox = (cw - W * scale) / 2; oy = (ch - H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

// ---------- Update ----------
function update(dt) {
    reels.forEach(r => {
        if (r.state === 'spinning' && clock >= r.stopAt) r.stopWith(r.result);
        r.update(dt);
    });
    updateParticles(dt);
    shake = Math.max(0, shake - dt * 30);
    if (countup) {
        const u = clamp((clock - countup.t0) / countup.dur, 0, 1);
        winShown = Math.round(countup.to * (1 - Math.pow(1 - u, 2.2)));
        pendingCredit = countup.to - winShown;
        if (clock - countup.lastTick > 75) { countup.lastTick = clock; SFX.coinTick(); }
    }
    if (hl && Math.random() < dt * 12 && hl.cells.size) {
        const keys = [...hl.cells.keys()];
        const k = keys[Math.floor(Math.random() * keys.length)];
        const r = Math.floor(k / 10), row = k % 10;
        sparkleBurst(reels[r].x + 20 + Math.random() * (CELL_W - 40), GRID_Y + row * CELL_H + 20 + Math.random() * (CELL_H - 40), 2);
    }
}

// ---------- Rendering ----------
function drawBackdrop() {
    ctx.drawImage(bgLayer, 0, 0, W, H);
    const t = clock / 1000;
    [[120, 170], [W - 120, 170]].forEach(([x, y], i) => {
        const f = 0.8 + 0.2 * Math.sin(t * 7 + i * 2) * Math.sin(t * 3.1 + i);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = Gfx.rad(ctx, x, y, 5, x, y, 190 * f, [[0, 'rgba(255,170,60,0.4)'], [1, 'rgba(255,170,60,0)']]);
        ctx.fillRect(x - 200, y - 200, 400, 400);
        ctx.restore();
    });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    dust.forEach(d => {
        ctx.globalAlpha = 0.25 + 0.25 * Math.sin(d.a);
        ctx.fillStyle = '#ffd890';
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    if (fs.active) {
        ctx.fillStyle = Gfx.rad(ctx, W / 2, H / 2, 200, W / 2, H / 2, 800, [[0, 'rgba(120,0,40,0.15)'], [1, 'rgba(150,0,20,0.5)']]);
        ctx.fillRect(0, 0, W, H);
    }
}

function drawLogo() {
    const t = clock / 1000;
    const y = 50;
    text('GOLD RUSH', W / 2, y, { font: `64px ${FONT_TITLE}`, fill: goldFill(y, 70), stroke: '#3d1f00', sw: 10, shadow: 'rgba(255,170,30,0.8)', blur: 26 });
    text('S L O T S', W / 2, y + 36, { font: `bold 14px ${FONT_UI}`, fill: '#ffe9a0', alpha: 0.85 });
    const bob = Math.sin(t * 2) * 4;
    ctx.drawImage(sprites.PICK, 400 - 36, y - 36 + bob, 72, 72);
    ctx.drawImage(sprites.NUGGET, 880 - 36, y - 32 - bob, 72, 72);
}

function drawReels() {
    ctx.drawImage(reelBackLayer, 0, 0, W, H);
    reels.forEach(r => r.draw());
    drawHighlights();
    ctx.drawImage(frameLayer, 0, 0, W, H);
    reels.forEach(r => {
        if (r.anticipate && r.moving) {
            const p = 0.5 + 0.5 * Math.sin(clock / 1000 * 14);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineWidth = 5; ctx.strokeStyle = `rgba(255,220,80,${0.4 + p * 0.6})`;
            ctx.shadowColor = '#ffcc33'; ctx.shadowBlur = 25;
            ctx.strokeRect(r.x + 2, GRID_Y + 2, CELL_W - 4, GRID_H - 4);
            ctx.restore();
        }
    });
}

function drawHighlights() {
    if (!hl) return;
    const t = (clock - hl.t0) / 1000;
    const fade = Math.min(1, t / 0.2);
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    ctx.fillStyle = `rgba(0,0,0,${0.55 * fade})`;
    for (let r = 0; r < REELS; r++) for (let row = 0; row < ROWS; row++) {
        if (!hl.cells.has(r * 10 + row)) ctx.fillRect(reels[r].x, GRID_Y + row * CELL_H, CELL_W, CELL_H);
    }
    if (hl.line) {
        const col = LINE_COLORS[hl.line.line % LINE_COLORS.length];
        const pl = PAYLINES[hl.line.line];
        const pts = pl.map((row, r) => [reels[r].x + CELL_W / 2, GRID_Y + row * CELL_H + CELL_H / 2]);
        ctx.save();
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = col; ctx.shadowBlur = 18;
        ctx.strokeStyle = col; ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(GRID_X - 6, pts[0][1]);
        pts.slice(0, hl.line.count).forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.stroke();
        ctx.restore();
        [[GRID_X - 48, pts[0][1]], [GRID_X + GRID_W + 48, pts[REELS - 1][1]]].forEach(([x, y]) => {
            ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2);
            ctx.fillStyle = col; ctx.fill();
            ctx.lineWidth = 3; ctx.strokeStyle = '#2a1500'; ctx.stroke();
            text(String(hl.line.line + 1), x, y + 1, { font: `bold 17px ${FONT_UI}`, fill: '#1a0d00' });
        });
    }
    hl.cells.forEach((_, k) => {
        const r = Math.floor(k / 10), row = k % 10;
        const x = reels[r].x + 5, y = GRID_Y + row * CELL_H + 5;
        ctx.save();
        Gfx.rr(ctx, x, y, CELL_W - 10, CELL_H - 10, 12);
        ctx.fillStyle = `rgba(255,215,90,${0.1 + pulse * 0.1})`; ctx.fill();
        ctx.shadowColor = '#ffd84d'; ctx.shadowBlur = 16 + pulse * 12;
        ctx.lineWidth = 4; ctx.strokeStyle = `rgba(255,230,120,${0.7 + pulse * 0.3})`; ctx.stroke();
        ctx.restore();
    });
}

function drawBar() {
    ctx.fillStyle = Gfx.lin(ctx, 0, 612, 0, H, [[0, '#2c1809'], [1, '#0d0603']]);
    ctx.fillRect(0, 612, W, H - 612);
    ctx.fillStyle = Gfx.lin(ctx, 0, 0, W, 0, [[0, '#7d4b06'], [0.5, '#ffd84d'], [1, '#7d4b06']]);
    ctx.fillRect(0, 610, W, 3);

    panel(36, 628, 232, 78);
    text('BALANCE', 152, 650, { font: `bold 13px ${FONT_UI}`, fill: '#e8b52c' });
    text(money(balance - pendingCredit), 152, 681, { font: `bold 30px ${FONT_UI}`, fill: '#fff' });

    panel(290, 628, 330, 78);
    text(`TOTAL BET  ·  ${LINES} LINES × ${money(lineBet())}`, 455, 650, { font: `bold 13px ${FONT_UI}`, fill: '#e8b52c' });
    text(money(totalBet()), 455, 681, { font: `bold 30px ${FONT_UI}`, fill: '#fff' });

    panel(644, 628, 270, 78);
    text(fs.active ? 'FREE SPIN WIN' : 'WIN', 779, 650, { font: `bold 13px ${FONT_UI}`, fill: '#e8b52c' });
    text(money(winShown), 779, 681, { font: `bold 30px ${FONT_UI}`, fill: winShown > 0 ? goldFill(681, 30) : '#777', shadow: winShown > 0 ? '#ff9a00' : null });

    buttons.forEach(b => {
        const dark = Gfx.lin(ctx, 0, b.y - b.r, 0, b.y + b.r, [[0, '#4a2c19'], [1, '#1a0d06']]);
        const lit = Gfx.lin(ctx, 0, b.y - b.r, 0, b.y + b.r, [[0, '#6bff8a'], [1, '#128a34']]);
        if (b.id === 'betDown' || b.id === 'betUp') {
            circleButton(b, dark, () => {
                ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
                ctx.beginPath(); ctx.moveTo(b.x - 8, b.y); ctx.lineTo(b.x + 8, b.y);
                if (b.id === 'betUp') { ctx.moveTo(b.x, b.y - 8); ctx.lineTo(b.x, b.y + 8); }
                ctx.stroke();
            });
        } else if (b.id === 'auto') {
            circleButton(b, autoplay ? lit : dark, () => {
                text('AUTO', b.x, b.y - 6, { font: `bold 13px ${FONT_UI}`, fill: '#fff' });
                ctx.beginPath();
                if (autoplay) { ctx.rect(b.x - 6, b.y + 3, 12, 10); } else { ctx.moveTo(b.x - 5, b.y + 3); ctx.lineTo(b.x + 7, b.y + 8); ctx.lineTo(b.x - 5, b.y + 13); ctx.closePath(); }
                ctx.fillStyle = '#ffe9a0'; ctx.fill();
            });
        } else if (b.id === 'turbo') {
            circleButton(b, turbo ? lit : dark, () => {
                ctx.beginPath();
                ctx.moveTo(b.x + 3, b.y - 15); ctx.lineTo(b.x - 9, b.y + 3); ctx.lineTo(b.x - 1, b.y + 3);
                ctx.lineTo(b.x - 4, b.y + 15); ctx.lineTo(b.x + 9, b.y - 4); ctx.lineTo(b.x + 1, b.y - 4);
                ctx.closePath();
                ctx.fillStyle = '#ffe14a'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#4a2800'; ctx.stroke();
            });
        } else if (b.id === 'sound') {
            circleButton(b, dark, () => {
                ctx.fillStyle = '#ffe9a0';
                ctx.beginPath(); ctx.moveTo(b.x - 9, b.y - 4); ctx.lineTo(b.x - 4, b.y - 4); ctx.lineTo(b.x + 2, b.y - 9);
                ctx.lineTo(b.x + 2, b.y + 9); ctx.lineTo(b.x - 4, b.y + 4); ctx.lineTo(b.x - 9, b.y + 4); ctx.closePath(); ctx.fill();
                ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
                if (SFX.isMuted()) {
                    ctx.strokeStyle = '#ff6a5a';
                    ctx.beginPath(); ctx.moveTo(b.x + 6, b.y - 5); ctx.lineTo(b.x + 14, b.y + 5); ctx.moveTo(b.x + 14, b.y - 5); ctx.lineTo(b.x + 6, b.y + 5); ctx.stroke();
                } else {
                    ctx.beginPath(); ctx.arc(b.x + 2, b.y, 8, -0.9, 0.9); ctx.stroke();
                    ctx.beginPath(); ctx.arc(b.x + 2, b.y, 13, -0.9, 0.9); ctx.stroke();
                }
            });
        } else if (b.id === 'info') {
            circleButton(b, dark, () => text('i', b.x, b.y + 1, { font: `bold 26px Georgia, serif`, fill: '#ffe9a0' }));
        } else if (b.id === 'spin') {
            drawSpinButton(b);
        }
    });
}

function drawSpinButton(b) {
    const stopMode = reelsMoving();
    const ready = !busy && started;
    const pulse = 0.5 + 0.5 * Math.sin(clock / 1000 * 3);
    if (ready) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = Gfx.rad(ctx, b.x, b.y, b.r, b.x, b.y, b.r + 30, [[0, `rgba(90,255,120,${0.25 + pulse * 0.3})`], [1, 'rgba(90,255,120,0)']]);
        ctx.fillRect(b.x - 100, b.y - 100, 200, 200);
        ctx.restore();
    }
    const fill = stopMode
        ? Gfx.lin(ctx, 0, b.y - b.r, 0, b.y + b.r, [[0, '#ff8a7a'], [1, '#a81410']])
        : Gfx.lin(ctx, 0, b.y - b.r, 0, b.y + b.r, [[0, '#7dff8f'], [1, '#128a34']]);
    circleButton(b, fill, () => {
        ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        if (stopMode) {
            Gfx.rr(ctx, b.x - 16, b.y - 16, 32, 32, 6); ctx.fill();
        } else {
            ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6;
            ctx.beginPath(); ctx.arc(b.x, b.y, 24, -0.2 * Math.PI, 1.45 * Math.PI); ctx.stroke();
            const a = 1.45 * Math.PI, hx = b.x + Math.cos(a) * 24, hy = b.y + Math.sin(a) * 24;
            ctx.beginPath(); ctx.moveTo(hx - 15, hy - 3); ctx.lineTo(hx + 12, hy - 10); ctx.lineTo(hx + 3, hy + 16); ctx.closePath(); ctx.fill();
        }
    });
}

function drawStatus() {
    let msg = message, alpha = 1;
    if (!msg && started && !busy) { msg = 'PRESS SPACE OR CLICK SPIN'; alpha = 0.45 + 0.25 * Math.sin(clock / 1000 * 3); }
    if (msg && !overlay) text(msg, W / 2, 588, { font: `bold 20px ${FONT_UI}`, fill: '#ffe9a0', alpha, shadow: '#000', blur: 6 });
    if (fs.active) {
        Gfx.rr(ctx, 84, 18, 210, 62, 14);
        ctx.fillStyle = 'rgba(100,0,30,0.85)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#ffd84d'; ctx.stroke();
        text('FREE SPINS', 189, 38, { font: `bold 15px ${FONT_UI}`, fill: '#ffd84d' });
        text(`${fs.left} LEFT  ·  ×${FS_MULT}`, 189, 59, { font: `bold 18px ${FONT_UI}`, fill: '#fff' });
        Gfx.rr(ctx, W - 294, 18, 210, 62, 14);
        ctx.fillStyle = 'rgba(100,0,30,0.85)'; ctx.fill();
        ctx.stroke();
        text('FREE SPINS TOTAL', W - 189, 38, { font: `bold 14px ${FONT_UI}`, fill: '#ffd84d' });
        text(money(fs.total), W - 189, 59, { font: `bold 20px ${FONT_UI}`, fill: '#fff' });
    }
}

function drawOverlay() {
    if (!overlay) return;
    const t = (clock - overlay.t0) / 1000;
    const fade = Math.min(1, t / 0.3);
    ctx.fillStyle = `rgba(0,0,0,${0.72 * fade})`;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, 330);
    ctx.rotate(t * 0.22);
    const n = 14;
    for (let i = 0; i < n; i++) {
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.arc(0, 0, 950, i * 2 * Math.PI / n, (i + 0.5) * 2 * Math.PI / n);
        ctx.closePath();
        ctx.fillStyle = `rgba(255,200,60,${0.1 * fade})`; ctx.fill();
    }
    ctx.restore();
    const sc = easeOutBack(clamp(t / 0.5, 0, 1)) * (1 + 0.025 * Math.sin(t * 5));
    ctx.save();
    ctx.translate(W / 2, 215);
    ctx.scale(sc, sc);
    text(overlay.title, 0, 0, { font: `${overlay.titleSize || 112}px ${FONT_TITLE}`, fill: Gfx.lin(ctx, 0, -55, 0, 55, GOLD), stroke: '#4a2800', sw: 14, shadow: '#ff9a00', blur: 34 });
    ctx.restore();
    const big = overlay.kind === 'win' ? money(winShown) : overlay.big;
    text(big, W / 2, 385, { font: `bold ${overlay.kind === 'win' ? 104 : 130}px ${FONT_UI}`, fill: '#fff', stroke: '#6b3f00', sw: 12, shadow: '#ffb020', blur: 28, alpha: fade });
    if (overlay.sub) text(overlay.sub, W / 2, 485, { font: `bold 34px ${FONT_UI}`, fill: '#ffe9a0', shadow: '#000', blur: 8, alpha: fade });
    if (t > 1) text('CLICK TO CONTINUE', W / 2, 560, { font: `bold 18px ${FONT_UI}`, fill: '#fff', alpha: 0.4 + 0.3 * Math.sin(t * 4) });
}

function drawPaytable() {
    if (!showPaytable) return;
    ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, W, H);
    panel(150, 40, 980, 640, 20);
    text('PAYTABLE', W / 2, 82, { font: `40px ${FONT_TITLE}`, fill: goldFill(82, 40), stroke: '#3d1f00', sw: 6 });
    const bet = lineBet();
    IDS.forEach((id, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const x = 190 + col * 480, y = 120 + row * 82;
        ctx.drawImage(sprites[id], x, y, 70, 70);
        text(NAMES[id], x + 82, y + 18, { font: `bold 16px ${FONT_UI}`, fill: '#ffe9a0', align: 'left' });
        if (id === 'SCATTER') {
            text('ANYWHERE  ' + [3, 4, 5].map(n => `${n}× ${money(SCATTER_PAY[n] * totalBet())}`).join('   '), x + 82, y + 44, { font: `bold 15px ${FONT_UI}`, fill: '#fff', align: 'left' });
            text(`+ ${FS_AWARD} FREE SPINS (wins ×${FS_MULT})`, x + 82, y + 62, { font: `bold 13px ${FONT_UI}`, fill: '#ff9a7a', align: 'left' });
        } else {
            [3, 4, 5].forEach((n, k) => {
                text(`${n}×  ${money(bet * PAYTABLE[id][k])}`, x + 82 + k * 118, y + 46, { font: `bold 15px ${FONT_UI}`, fill: '#fff', align: 'left' });
            });
            if (id === 'WILD') text('Substitutes for all symbols except DYNAMITE', x + 82, y + 64, { font: `12px ${FONT_UI}`, fill: '#bbb', align: 'left' });
        }
    });
    text(`${LINES} paylines · wins pay left to right on adjacent reels · amounts shown for your current bet`, W / 2, 560, { font: `14px ${FONT_UI}`, fill: '#ccc' });
    text('Keys:  SPACE spin   ↑ ↓ bet   A autoplay   T turbo   M mute   I paytable', W / 2, 590, { font: `14px ${FONT_UI}`, fill: '#ccc' });
    text('CLICK ANYWHERE TO CLOSE', W / 2, 640, { font: `bold 16px ${FONT_UI}`, fill: '#ffe9a0', alpha: 0.6 + 0.3 * Math.sin(clock / 300) });
}

function drawStartScreen() {
    if (started) return;
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H);
    const t = clock / 1000;
    ctx.save();
    ctx.translate(W / 2, 300); ctx.rotate(t * 0.15);
    for (let i = 0; i < 12; i++) {
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 900, i * Math.PI / 6, (i + 0.5) * Math.PI / 6); ctx.closePath();
        ctx.fillStyle = 'rgba(255,200,60,0.08)'; ctx.fill();
    }
    ctx.restore();
    text('GOLD RUSH', W / 2, 270, { font: `100px ${FONT_TITLE}`, fill: Gfx.lin(ctx, 0, 215, 0, 325, GOLD), stroke: '#3d1f00', sw: 14, shadow: '#ff9a00', blur: 40 });
    text('S L O T S', W / 2, 355, { font: `bold 34px ${FONT_UI}`, fill: '#ffe9a0' });
    ctx.drawImage(sprites.NUGGET, 130, 205 + Math.sin(t * 2) * 6, 140, 140);
    ctx.drawImage(sprites.PICK, 1010, 205 - Math.sin(t * 2) * 6, 140, 140);
    text('CLICK ANYWHERE TO PLAY', W / 2, 500, { font: `bold 30px ${FONT_UI}`, fill: '#fff', alpha: 0.6 + 0.4 * Math.sin(t * 4), shadow: '#ffb020', blur: 14 });
    text('10 paylines  ·  Wilds  ·  Free Spins  ·  Sound on', W / 2, 550, { font: `16px ${FONT_UI}`, fill: '#ccc' });
}

function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0604';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBackdrop();
    drawLogo();
    drawReels();
    drawStatus();
    drawBar();
    drawParticles();
    drawOverlay();
    drawPaytable();
    drawStartScreen();
    ctx.restore();
}

let last = performance.now();
function frame(now) {
    clock = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
