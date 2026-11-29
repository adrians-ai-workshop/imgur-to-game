// Procedural symbol artwork. Each symbol is drawn in a -100..100 box and cached as a sprite.
const Gfx = {
    lin(c, x0, y0, x1, y1, stops) {
        const g = c.createLinearGradient(x0, y0, x1, y1);
        stops.forEach(([o, col]) => g.addColorStop(o, col));
        return g;
    },
    rad(c, x0, y0, r0, x1, y1, r1, stops) {
        const g = c.createRadialGradient(x0, y0, r0, x1, y1, r1);
        stops.forEach(([o, col]) => g.addColorStop(o, col));
        return g;
    },
    rr(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    },
    star4(c, x, y, r, fill) {
        c.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4 - Math.PI / 2;
            const rad = i % 2 ? r * 0.28 : r;
            c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
        }
        c.closePath();
        c.fillStyle = fill;
        c.fill();
    }
};

const GOLD = [[0, '#fff6bf'], [0.3, '#ffd84d'], [0.65, '#d49a14'], [1, '#7d4b06']];
const STEEL = [[0, '#f7fafc'], [0.4, '#aab4bf'], [0.7, '#e3e9ef'], [1, '#68727e']];

const Symbols = (() => {
    const SIZE = 256, SCALE = SIZE / 200;
    const draw = {};

    function royal(c, letter, light, dark) {
        Gfx.rr(c, -78, -78, 156, 156, 26);
        c.fillStyle = Gfx.rad(c, 0, -25, 10, 0, 0, 115, [[0, '#4a3226'], [1, '#150b07']]);
        c.fill();
        c.lineWidth = 8;
        c.strokeStyle = Gfx.lin(c, -78, -78, 78, 78, [[0, light], [0.5, dark], [1, light]]);
        c.stroke();
        c.lineWidth = 2;
        c.strokeStyle = 'rgba(255,255,255,0.22)';
        Gfx.rr(c, -69, -69, 138, 138, 19);
        c.stroke();
        c.font = 'bold 120px Georgia, serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.shadowColor = dark;
        c.shadowBlur = 22;
        c.lineWidth = 8;
        c.strokeStyle = 'rgba(0,0,0,0.7)';
        c.strokeText(letter, 0, 7);
        c.fillStyle = Gfx.lin(c, 0, -60, 0, 70, [[0, light], [1, dark]]);
        c.fillText(letter, 0, 7);
        c.shadowBlur = 0;
        c.fillStyle = 'rgba(255,255,255,0.12)';
        Gfx.rr(c, -69, -69, 138, 50, 19);
        c.fill();
    }

    draw.J = c => royal(c, 'J', '#b4ffc6', '#1f9d4d');
    draw.Q = c => royal(c, 'Q', '#ecc4ff', '#8a2be2');
    draw.K = c => royal(c, 'K', '#b9deff', '#1f6fd0');
    draw.A = c => royal(c, 'A', '#ffc2ba', '#d62a1c');

    draw.SHOE = c => {
        const cx = 0, cy = 10, r = 52, a0 = -0.22 * Math.PI, a1 = 1.22 * Math.PI;
        c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 14; c.shadowOffsetY = 6;
        c.beginPath(); c.arc(cx, cy, r, a0, a1);
        c.lineWidth = 46; c.strokeStyle = '#2b1a05'; c.stroke();
        c.shadowBlur = 0; c.shadowOffsetY = 0;
        c.beginPath(); c.arc(cx, cy, r, a0, a1);
        c.lineWidth = 38; c.strokeStyle = Gfx.lin(c, -70, -40, 70, 90, STEEL); c.stroke();
        c.beginPath(); c.arc(cx, cy, r + 10, a0 + 0.1, a1 - 0.1);
        c.lineWidth = 6; c.strokeStyle = 'rgba(255,255,255,0.65)'; c.stroke();
        c.beginPath(); c.arc(cx, cy, r - 12, a0 + 0.1, a1 - 0.1);
        c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.25)'; c.stroke();
        [0.06, 0.2, 0.34, 0.66, 0.8, 0.94].forEach(t => {
            const a = a0 + (a1 - a0) * t;
            c.beginPath();
            c.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5, 7, a + Math.PI / 2, 0, Math.PI * 2);
            c.fillStyle = '#2d343c'; c.fill();
            c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,0.5)'; c.stroke();
        });
        Gfx.star4(c, -48, -30, 16, 'rgba(255,255,255,0.9)');
    };

    draw.LANTERN = c => {
        c.shadowColor = 'rgba(255,170,40,0.95)'; c.shadowBlur = 34;
        c.beginPath(); c.arc(0, -64, 26, Math.PI, 0);
        c.lineWidth = 8; c.strokeStyle = '#3d3d3d'; c.stroke();
        c.shadowBlur = 0;
        c.beginPath(); c.moveTo(-34, -62); c.lineTo(34, -62); c.lineTo(50, -38); c.lineTo(-50, -38); c.closePath();
        c.fillStyle = Gfx.lin(c, 0, -62, 0, -38, [[0, '#8a8a8a'], [1, '#2e2e2e']]); c.fill();
        c.shadowColor = 'rgba(255,170,40,0.95)'; c.shadowBlur = 30;
        Gfx.rr(c, -44, -38, 88, 86, 10);
        c.fillStyle = Gfx.rad(c, 0, 5, 6, 0, 5, 62, [[0, '#fffbd0'], [0.45, '#ffc84a'], [1, '#c4620a']]); c.fill();
        c.shadowBlur = 0;
        c.beginPath(); c.moveTo(0, -24); c.bezierCurveTo(20, -2, 16, 24, 0, 30); c.bezierCurveTo(-16, 24, -20, -2, 0, -24);
        c.fillStyle = Gfx.lin(c, 0, -24, 0, 30, [[0, '#fff'], [0.5, '#ffe27a'], [1, '#ff8a1c']]); c.fill();
        c.strokeStyle = '#2f2418'; c.lineWidth = 6;
        Gfx.rr(c, -44, -38, 88, 86, 10); c.stroke();
        c.lineWidth = 4;
        [-15, 15].forEach(x => { c.beginPath(); c.moveTo(x, -38); c.lineTo(x, 48); c.stroke(); });
        c.beginPath(); c.moveTo(-50, 48); c.lineTo(50, 48); c.lineTo(38, 70); c.lineTo(-38, 70); c.closePath();
        c.fillStyle = Gfx.lin(c, 0, 48, 0, 70, [[0, '#7a7a7a'], [1, '#252525']]); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.35)';
        Gfx.rr(c, -36, -34, 8, 74, 4); c.fill();
    };

    draw.PICK = c => {
        c.save();
        c.rotate(Math.PI / 4.4);
        c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 14; c.shadowOffsetY = 6;
        Gfx.rr(c, -10, -66, 20, 164, 9);
        c.fillStyle = Gfx.lin(c, -10, 0, 10, 0, [[0, '#7a4c22'], [0.45, '#d29a58'], [1, '#6a3f1a']]); c.fill();
        c.shadowBlur = 0; c.shadowOffsetY = 0;
        c.lineWidth = 3; c.strokeStyle = '#3a2008'; c.stroke();
        c.beginPath();
        c.moveTo(-98, -8);
        c.quadraticCurveTo(-42, -100, 0, -84);
        c.quadraticCurveTo(42, -100, 98, -8);
        c.quadraticCurveTo(48, -62, 0, -58);
        c.quadraticCurveTo(-48, -62, -98, -8);
        c.closePath();
        c.fillStyle = Gfx.lin(c, 0, -100, 0, -50, STEEL); c.fill();
        c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#222'; c.stroke();
        Gfx.rr(c, -17, -82, 34, 28, 6);
        c.fillStyle = Gfx.lin(c, -17, 0, 17, 0, [[0, '#555'], [0.5, '#c8cfd6'], [1, '#444']]); c.fill();
        c.lineWidth = 3; c.strokeStyle = '#222'; c.stroke();
        c.restore();
        Gfx.star4(c, -42, -62, 14, 'rgba(255,255,255,0.9)');
    };

    draw.NUGGET = c => {
        const pts = [[-78, 18], [-60, -26], [-22, -58], [28, -52], [66, -22], [80, 24], [48, 60], [-8, 68], [-52, 56]];
        const path = () => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
        c.shadowColor = 'rgba(255,190,40,0.9)'; c.shadowBlur = 28;
        path(); c.fillStyle = Gfx.lin(c, -70, -60, 70, 70, GOLD); c.fill();
        c.shadowBlur = 0;
        pts.forEach((p, i) => {
            const q = pts[(i + 1) % pts.length];
            c.beginPath(); c.moveTo(0, 2); c.lineTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.closePath();
            c.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.3)' : i % 3 === 1 ? 'rgba(120,60,0,0.25)' : 'rgba(255,230,120,0.12)';
            c.fill();
        });
        path(); c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = '#7a4a05'; c.stroke();
        Gfx.star4(c, -30, -28, 24, '#fff');
        Gfx.star4(c, 44, 20, 12, 'rgba(255,255,255,0.8)');
    };

    draw.WILD = c => {
        const n = 18;
        c.shadowColor = 'rgba(255,200,60,0.9)'; c.shadowBlur = 24;
        c.beginPath();
        for (let i = 0; i < n * 2; i++) {
            const a = i * Math.PI / n, r = i % 2 ? 80 : 98;
            c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fillStyle = Gfx.lin(c, 0, -98, 0, 98, GOLD); c.fill();
        c.shadowBlur = 0;
        c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = '#6b3f00'; c.stroke();
        c.beginPath(); c.arc(0, 0, 68, 0, Math.PI * 2);
        c.fillStyle = Gfx.rad(c, 0, -20, 8, 0, 0, 70, [[0, '#ff6a58'], [1, '#6e0a08']]); c.fill();
        c.lineWidth = 7; c.strokeStyle = Gfx.lin(c, 0, -68, 0, 68, GOLD); c.stroke();
        c.font = 'bold 44px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 8; c.strokeStyle = '#2a0300'; c.strokeText('WILD', 0, 4);
        c.fillStyle = Gfx.lin(c, 0, -22, 0, 28, GOLD); c.fillText('WILD', 0, 4);
        Gfx.star4(c, 0, -43, 10, '#ffe9a0');
    };

    draw.SCATTER = c => {
        c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 12; c.shadowOffsetY = 5;
        [-40, 40, 0].forEach(x => {
            Gfx.rr(c, x - 19, -52, 38, 124, 10);
            c.fillStyle = Gfx.lin(c, x - 19, 0, x + 19, 0, [[0, '#7d0f0f'], [0.35, '#ff5a4a'], [1, '#8a1010']]); c.fill();
            c.shadowBlur = 0; c.shadowOffsetY = 0;
            c.lineWidth = 3; c.strokeStyle = '#3a0505'; c.stroke();
            c.fillStyle = 'rgba(255,255,255,0.25)'; Gfx.rr(c, x - 12, -46, 7, 108, 3); c.fill();
        });
        Gfx.rr(c, -64, -6, 128, 34, 4);
        c.fillStyle = Gfx.lin(c, 0, -6, 0, 28, [[0, '#f4e4b4'], [1, '#c8a560']]); c.fill();
        c.lineWidth = 3; c.strokeStyle = '#6b4f1a'; c.stroke();
        c.font = 'bold 26px Arial Black, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#3a2a0a'; c.fillText('TNT', 0, 12);
        c.beginPath(); c.moveTo(0, -52); c.bezierCurveTo(4, -78, 30, -70, 36, -92);
        c.lineWidth = 5; c.lineCap = 'round'; c.strokeStyle = '#2a1c10'; c.stroke();
        c.shadowColor = '#ffb020'; c.shadowBlur = 24;
        Gfx.star4(c, 38, -96, 24, '#ffe14a');
        Gfx.star4(c, 38, -96, 11, '#fff');
    };

    function build() {
        const out = {};
        for (const id in draw) {
            const cv = document.createElement('canvas');
            cv.width = cv.height = SIZE;
            const c = cv.getContext('2d');
            c.translate(SIZE / 2, SIZE / 2);
            c.scale(SCALE, SCALE);
            draw[id](c);
            out[id] = cv;
        }
        return out;
    }

    return { build };
})();
