// Procedural Arcade Art & World Renderer for Cotton Chicken Candy Nuggets
// Crisp 2.5D belt-scroller sprites, parallax carnival, and the iconic stand.

const HERO_ROSTER = [
  {
    id: 'crispy',
    name: 'CRISPY-O',
    initial: 'C',
    bandana: '#2d9cff',
    bandanaDark: '#1255a8',
    candyTop: '#ff94dc',
    candyAlt: '#7ce8ff',
    weapon: 'katana',
    weaponLabel: 'Drumstick Katanas',
    speed: 270,
    damage: 14,
    reach: 82,
    critChance: 0.16
  },
  {
    id: 'spicy',
    name: 'SPICY-R',
    initial: 'S',
    bandana: '#ff3b4e',
    bandanaDark: '#9e1322',
    candyTop: '#ff7eb3',
    candyAlt: '#ffd166',
    weapon: 'sai',
    weaponLabel: 'Hot-Sauce Sais',
    speed: 285,
    damage: 15,
    reach: 74,
    critChance: 0.30
  },
  {
    id: 'candy',
    name: 'CANDY-M',
    initial: 'M',
    bandana: '#ff981a',
    bandanaDark: '#b35400',
    candyTop: '#80edff',
    candyAlt: '#ff85d8',
    weapon: 'nunchuck',
    weaponLabel: 'Floss Nunchucks',
    speed: 310,
    damage: 13,
    reach: 86,
    critChance: 0.20
  },
  {
    id: 'nuggy',
    name: 'NUGGY-D',
    initial: 'N',
    bandana: '#a855f7',
    bandanaDark: '#5b1ea6',
    candyTop: '#d896ff',
    candyAlt: '#80edff',
    weapon: 'bo',
    weaponLabel: 'Fryer-Tongs Bo',
    speed: 255,
    damage: 17,
    reach: 102,
    critChance: 0.14
  }
];

window.HERO_ROSTER = HERO_ROSTER;

const Sprites = {
  // Deterministic starfield cache
  stars: Array.from({ length: 65 }, (_, i) => ({
    x: (i * 197.3) % 1,
    y: (i * 73.1) % 0.42,
    r: 1 + (i % 3) * 0.7,
    phase: i * 1.1
  })),

  drawWorld(ctx, w, h, camX, time, groundTop, groundBottom) {
    // 1. Twilight-carnival sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundTop);
    skyGrad.addColorStop(0, '#0c0620');
    skyGrad.addColorStop(0.55, '#25114a');
    skyGrad.addColorStop(1, '#541e58');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, groundTop + 10);

    // Twinkling stars
    for (const s of this.stars) {
      const alpha = 0.45 + 0.55 * Math.sin(time * 2.4 + s.phase);
      ctx.fillStyle = `rgba(255, 248, 220, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * groundTop * 1.6, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant warm carnival glow on horizon
    const glowGrad = ctx.createRadialGradient(w * 0.5, groundTop, 30, w * 0.5, groundTop, w * 0.65);
    glowGrad.addColorStop(0, 'rgba(255, 110, 180, 0.25)');
    glowGrad.addColorStop(1, 'rgba(255, 110, 180, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, groundTop);

    // 2. Far Parallax: Ferris Wheel & Coaster & Tents
    this.drawFarParallax(ctx, w, groundTop, camX, time);

    // 3. Midground Carnival Midway Booths (world-anchored)
    this.drawMidgroundBooths(ctx, w, groundTop, camX, time);

    // 4. Playable Street / Midway Floor
    this.drawGround(ctx, w, h, camX, time, groundTop, groundBottom);
  },

  drawFarParallax(ctx, w, groundTop, camX, time) {
    const pX = -camX * 0.22;

    // Distant rollercoaster silhouette
    ctx.save();
    ctx.strokeStyle = '#33175c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = -100; x <= w + 120; x += 24) {
      const wx = x - pX;
      const y = groundTop - 52 - Math.sin(wx * 0.009) * 38 - Math.cos(wx * 0.021) * 18;
      if (x === -100) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Support struts
    ctx.strokeStyle = 'rgba(42, 18, 76, 0.7)';
    ctx.lineWidth = 2;
    for (let x = ((pX % 48) + 48) % 48 - 48; x < w + 48; x += 48) {
      const wx = x - pX;
      const y = groundTop - 52 - Math.sin(wx * 0.009) * 38 - Math.cos(wx * 0.021) * 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, groundTop);
      ctx.stroke();
    }

    // Two giant Ferris Wheels along the horizon
    const wheelPositions = [380, 1120];
    for (const wx of wheelPositions) {
      const sx = wx + pX;
      if (sx < -220 || sx > w + 220) continue;
      const cy = groundTop - 125;
      const r = 92;

      // Legs
      ctx.strokeStyle = '#241042';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sx - 46, groundTop);
      ctx.lineTo(sx, cy);
      ctx.lineTo(sx + 46, groundTop);
      ctx.stroke();

      // Glowing rim
      ctx.strokeStyle = '#ff6ec7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#6de2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, cy, r * 0.65, 0, Math.PI * 2);
      ctx.stroke();

      // Spokes & gondolas
      const spokes = 12;
      for (let i = 0; i < spokes; i++) {
        const a = time * 0.35 + (i * Math.PI * 2) / spokes;
        const gx = sx + Math.cos(a) * r;
        const gy = cy + Math.sin(a) * r;
        ctx.strokeStyle = 'rgba(255, 220, 160, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, cy);
        ctx.lineTo(gx, gy);
        ctx.stroke();

        // Gondola bulb
        ctx.fillStyle = i % 2 === 0 ? '#ffe66d' : '#ff6ec7';
        ctx.fillRect(gx - 5, gy - 2, 10, 9);
      }

      // Hub
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.arc(sx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant striped carnival tent roofs
    for (let i = 0; i < 8; i++) {
      const tx = i * 320 + pX * 1.45 + 60;
      if (tx < -160 || tx > w + 160) continue;
      ctx.fillStyle = i % 2 === 0 ? '#3a165d' : '#4a1756';
      ctx.beginPath();
      ctx.moveTo(tx - 70, groundTop);
      ctx.lineTo(tx, groundTop - 68);
      ctx.lineTo(tx + 70, groundTop);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe66d';
      ctx.fillRect(tx - 1, groundTop - 82, 2, 16);
      ctx.fillStyle = '#ff4fa3';
      ctx.beginPath();
      ctx.moveTo(tx + 1, groundTop - 82);
      ctx.lineTo(tx + 16, groundTop - 77);
      ctx.lineTo(tx + 1, groundTop - 72);
      ctx.fill();
    }
    ctx.restore();
  },

  drawMidgroundBooths(ctx, w, groundTop, camX, time) {
    // Low boardwalk fence behind the curb
    ctx.fillStyle = '#24143e';
    ctx.fillRect(0, groundTop - 34, w, 34);

    // 1. THE ICONIC "COTTON CHICKEN CANDY NUGGETS" CONCESSION STAND!
    // Positioned at world X = 90..570 so it's front-and-center in Attract Mode and Zone 1!
    this.drawIconicStand(ctx, 110 - camX, groundTop, time);

    // 2. Other Carnival Booths along the 3500px stage
    const booths = [
      { x: 680, w: 300, title: 'RING TOSS', sub: 'WIN A PLUSH!', color: '#ff4d79', trim: '#ffe66d' },
      { x: 1080, w: 340, title: 'DEEP FRY DOJO', sub: 'EXTRA CRISPY', color: '#ff9f1c', trim: '#80edff' },
      { x: 1540, w: 320, title: 'SUGAR SPIN', sub: 'FLUFFY FLOSS', color: '#c77dff', trim: '#ff9ce3' },
      { x: 1980, w: 340, title: 'PICKLE BARREL', sub: 'CRUNCH CHALLENGE', color: '#2ec4b6', trim: '#ffe66d' },
      { x: 2450, w: 330, title: 'ARCADE ALLEY', sub: 'TOKENS 25¢', color: '#3a86ff', trim: '#ffbe0b' },
      { x: 2920, w: 460, title: 'DEEP FRYER DOCK', sub: 'DANGER: THE GRATER', color: '#d90429', trim: '#ffbe0b', boss: true }
    ];

    for (const b of booths) {
      const sx = b.x - camX;
      if (sx + b.w < -60 || sx > w + 60) continue;
      this.drawCarnivalBooth(ctx, sx, groundTop, b, time);
    }

    // Overhead festoon string lights across the whole strip
    ctx.save();
    const span = 180;
    const startIdx = Math.floor(camX / span) - 1;
    const endIdx = Math.ceil((camX + w) / span) + 1;
    const lightColors = ['#ffe66d', '#ff6ec7', '#6de2ff', '#9ef01a'];
    for (let i = startIdx; i <= endIdx; i++) {
      const x1 = i * span - camX;
      const x2 = (i + 1) * span - camX;
      const yTop = groundTop - 195;
      ctx.strokeStyle = 'rgba(20, 10, 35, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, yTop);
      ctx.quadraticCurveTo((x1 + x2) * 0.5, yTop + 34, x2, yTop);
      ctx.stroke();

      for (let j = 1; j <= 4; j++) {
        const t = j / 5;
        const bx = x1 + (x2 - x1) * t;
        const by = yTop + 4 * t * (1 - t) * 34;
        const col = lightColors[(Math.abs(i * 4 + j)) % lightColors.length];
        const pulse = 0.75 + 0.25 * Math.sin(time * 5 + i + j);
        ctx.fillStyle = col;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(bx, by + 3, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.22 * pulse;
        ctx.beginPath();
        ctx.arc(bx, by + 3, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  },

  drawIconicStand(ctx, sx, groundTop, time) {
    const sw = 440;
    if (sx + sw < -80 || sx > ctx.canvas.width + 80) return;

    ctx.save();
    const baseY = groundTop;
    const counterH = 62;
    const openH = 74;
    const signH = 72;
    const topY = baseY - counterH - openH - 22 - signH;

    // Stand interior (warm fluorescent concession glow like the photo!)
    const intGrad = ctx.createLinearGradient(sx, baseY - counterH - openH, sx, baseY - counterH);
    intGrad.addColorStop(0, '#fff4b8');
    intGrad.addColorStop(1, '#c9a252');
    ctx.fillStyle = intGrad;
    ctx.fillRect(sx + 16, baseY - counterH - openH, sw - 32, openH);

    // Yellow menu board on the left inside the stand
    ctx.fillStyle = '#f5dc73';
    ctx.fillRect(sx + 38, baseY - counterH - openH + 10, 68, 44);
    ctx.strokeStyle = '#5c4520';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 38, baseY - counterH - openH + 10, 68, 44);
    ctx.fillStyle = '#473318';
    for (let r = 0; r < 5; r++) {
      ctx.fillRect(sx + 44, baseY - counterH - openH + 16 + r * 7, 42, 2.5);
      ctx.fillRect(sx + 92, baseY - counterH - openH + 16 + r * 7, 8, 2.5);
    }

    // Iconic concession microwave/fryer box on the counter
    ctx.fillStyle = '#e5dfd3';
    ctx.fillRect(sx + 165, baseY - counterH - 40, 82, 40);
    ctx.strokeStyle = '#8b8378';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 165, baseY - counterH - 40, 82, 40);
    ctx.fillStyle = '#4c4945';
    ctx.fillRect(sx + 173, baseY - counterH - 34, 48, 28);
    ctx.fillStyle = '#999082';
    ctx.fillRect(sx + 227, baseY - counterH - 34, 14, 28);

    // Cotton candy spinner machine on right
    ctx.fillStyle = '#ff85d8';
    ctx.beginPath();
    ctx.arc(sx + 345, baseY - counterH - 26, 22, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#d4d8e2';
    ctx.fillRect(sx + 320, baseY - counterH - 26, 50, 26);

    // Lower counter front (striped carnival base)
    ctx.fillStyle = '#332b40';
    ctx.fillRect(sx + 8, baseY - counterH, sw - 16, counterH);
    ctx.fillStyle = '#d9c9b4';
    ctx.fillRect(sx + 4, baseY - counterH - 6, sw - 8, 10);

    // Side pillars
    ctx.fillStyle = '#2b2438';
    ctx.fillRect(sx + 8, baseY - counterH - openH, 16, openH + counterH);
    ctx.fillRect(sx + sw - 24, baseY - counterH - openH, 16, openH + counterH);

    // Metal awning overhang with glowing bulbs
    ctx.fillStyle = '#46545f';
    ctx.fillRect(sx - 8, baseY - counterH - openH - 22, sw + 16, 24);
    ctx.fillStyle = '#8e9ba6';
    ctx.fillRect(sx - 8, baseY - counterH - openH - 22, sw + 16, 6);
    for (let i = 0; i < 11; i++) {
      const bx = sx + 14 + i * 41;
      const by = baseY - counterH - openH - 9;
      const lit = Math.floor(time * 4 + i) % 2 === 0;
      ctx.fillStyle = lit ? '#fff5a5' : '#b89448';
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // THE FAMOUS WHITE MARQUEE SIGN BOARD
    ctx.fillStyle = '#dcd9d0';
    ctx.fillRect(sx + 10, topY, sw - 20, signH);
    ctx.strokeStyle = '#736d66';
    ctx.lineWidth = 3;
    ctx.strokeRect(sx + 10, topY, sw - 20, signH);

    // Bold crimson serif lettering: "COTTON CHICKEN" / "CANDY NUGGETS"
    ctx.fillStyle = '#7d1616';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px Georgia, "Times New Roman", serif';
    ctx.fillText('COTTON CHICKEN', sx + sw * 0.5, topY + 23);
    ctx.font = 'bold 29px Georgia, "Times New Roman", serif';
    ctx.fillText('CANDY NUGGETS', sx + sw * 0.5, topY + 52);

    ctx.restore();
  },

  drawCarnivalBooth(ctx, sx, groundTop, b, time) {
    ctx.save();
    const bh = b.boss ? 195 : 158;
    const topY = groundTop - bh;

    // Back wall
    ctx.fillStyle = b.boss ? '#260b16' : '#1f1236';
    ctx.fillRect(sx, topY + 34, b.w, bh - 34);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(sx, topY + 34, b.w, bh - 34);

    // Striped canopy awning
    const stripes = 8;
    const sw = b.w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? b.color : '#fff5e4';
      ctx.fillRect(sx + i * sw, topY + 34, sw + 0.5, 24);
    }

    // Counter
    ctx.fillStyle = '#2f1a4d';
    ctx.fillRect(sx + 6, groundTop - 52, b.w - 12, 52);
    ctx.fillStyle = b.trim;
    ctx.fillRect(sx + 2, groundTop - 56, b.w - 4, 8);

    // Sign header
    ctx.fillStyle = '#140a26';
    ctx.fillRect(sx + 12, topY - 4, b.w - 24, 38);
    ctx.strokeStyle = b.trim;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(sx + 12, topY - 4, b.w - 24, 38);

    // Neon flicker text
    const flicker = b.boss ? (Math.sin(time * 16) > -0.7 ? 1 : 0.55) : 1;
    ctx.globalAlpha = flicker;
    ctx.fillStyle = b.trim;
    ctx.font = 'bold 20px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.title, sx + b.w * 0.5, topY + 11);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.fillText(b.sub, sx + b.w * 0.5, topY + 26);
    ctx.restore();
  },

  drawGround(ctx, w, h, camX, time, groundTop, groundBottom) {
    // Curb separating booths from playable lane
    ctx.fillStyle = '#5f4b7a';
    ctx.fillRect(0, groundTop - 8, w, 10);
    ctx.fillStyle = '#33244a';
    ctx.fillRect(0, groundTop + 2, w, 5);

    // Midway asphalt / boardwalk gradient
    const roadGrad = ctx.createLinearGradient(0, groundTop, 0, h);
    roadGrad.addColorStop(0, '#302545');
    roadGrad.addColorStop(0.5, '#251c38');
    roadGrad.addColorStop(1, '#181126');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, groundTop + 6, w, h - groundTop);

    // Subtle boardwalk plank / pavement joints scrolling with camX
    const tileW = 140;
    const offset = -(camX % tileW);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 2;
    for (let x = offset; x < w + tileW; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, groundTop + 8);
      ctx.lineTo(x - 28, h);
      ctx.stroke();
    }

    // TMNT Easter Egg: Sewer manhole covers along the midway!
    for (let mx = 420; mx < 3600; mx += 760) {
      const sx = mx - camX;
      if (sx < -60 || sx > w + 60) continue;
      const my = groundTop + (groundBottom - groundTop) * 0.55;
      ctx.save();
      ctx.fillStyle = '#3d3652';
      ctx.beginPath();
      ctx.ellipse(sx, my, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6c628a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(sx, my, 24, 8, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Gentle steam wisps
      const steamP = (time * 0.7 + mx) % 1;
      ctx.fillStyle = `rgba(210, 235, 255, ${(1 - steamP) * 0.16})`;
      ctx.beginPath();
      ctx.arc(sx + Math.sin(time * 2 + mx) * 6, my - steamP * 38, 8 + steamP * 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Foreground safety stripe along very bottom edge
    ctx.fillStyle = 'rgba(255, 207, 64, 0.14)';
    ctx.fillRect(0, groundBottom + 10, w, 4);
  },

  drawShadow(ctx, x, y, radiusX, z = 0) {
    const scale = Math.max(0.45, 1 - z / 240);
    ctx.save();
    ctx.fillStyle = 'rgba(8, 3, 18, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX * scale, radiusX * 0.34 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },

  // ---------- HERO: COTTON CHICKEN CANDY NUGGET ----------
  drawHero(ctx, p, camX, time) {
    const hero = HERO_ROSTER[p.heroIndex];
    const sx = p.x - camX;
    const sy = p.y - p.z;

    this.drawShadow(ctx, sx, p.y, 26, p.z);

    // Invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0) return;

    ctx.save();
    ctx.translate(sx, sy);

    // Special spin vortex!
    if (p.state === 'special') {
      const spinA = time * 26;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(spinA + (i * Math.PI * 2) / 3);
        ctx.strokeStyle = i % 2 === 0 ? hero.candyTop : hero.candyAlt;
        ctx.lineWidth = 8 - i * 1.5;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(0, -34, 48 + i * 12, 0, Math.PI * 1.35);
        ctx.stroke();
        ctx.restore();
      }
      ctx.scale(Math.cos(time * 34) >= 0 ? 1 : -1, 1);
    } else {
      ctx.scale(p.facing, 1);
    }

    const moving = Math.hypot(p.vx, p.vy) > 12 && p.z === 0;
    const bob = moving ? Math.abs(Math.sin(time * 15)) * 5 : Math.sin(time * 4) * 1.5;
    const legSwing = moving ? Math.sin(time * 15) * 10 : 0;

    // Slight forward lean on attack or dash
    if (p.state === 'attack' || p.state === 'airkick') {
      ctx.rotate(0.14);
    } else if (p.state === 'hurt') {
      ctx.rotate(-0.22);
    }

    // Flowing bandana tails behind head
    const tailWave = Math.sin(time * 14) * 6;
    ctx.strokeStyle = hero.bandana;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, -46 - bob);
    ctx.quadraticCurveTo(-34, -48 - bob + tailWave, -44, -38 - bob + tailWave * 1.3);
    ctx.moveTo(-18, -43 - bob);
    ctx.quadraticCurveTo(-31, -39 - bob - tailWave * 0.7, -40, -30 - bob - tailWave);
    ctx.stroke();

    // Legs (crispy stubby ninja feet)
    ctx.fillStyle = '#c86d19';
    ctx.strokeStyle = '#3b1806';
    ctx.lineWidth = 2.5;
    if (p.state === 'airkick') {
      // Extended flying karate kick!
      ctx.beginPath();
      ctx.roundRect(-14, -18, 16, 12, 6);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(6, -24, 28, 13, 6);
      ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(-13 - legSwing * 0.5, -15, 13, 15, 5);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(2 + legSwing * 0.5, -15, 13, 15, 5);
      ctx.fill(); ctx.stroke();
    }

    // Golden-fried Chicken Nugget Body (organic crispy silhouette)
    const bodyGrad = ctx.createRadialGradient(-4, -44 - bob, 6, 0, -34 - bob, 32);
    bodyGrad.addColorStop(0, '#ffd470');
    bodyGrad.addColorStop(0.65, '#e88d25');
    bodyGrad.addColorStop(1, '#b5560e');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#3b1806';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(-22, -26 - bob);
    ctx.bezierCurveTo(-28, -42 - bob, -22, -62 - bob, 0, -64 - bob);
    ctx.bezierCurveTo(23, -63 - bob, 28, -42 - bob, 22, -24 - bob);
    ctx.bezierCurveTo(16, -12 - bob, -16, -12 - bob, -22, -26 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crispy breading texture specks
    ctx.fillStyle = 'rgba(255, 240, 180, 0.55)';
    const specks = [[-11, -30], [10, -28], [-6, -22], [12, -52], [-13, -52]];
    for (const [sx2, sy2] of specks) {
      ctx.beginPath();
      ctx.arc(sx2, sy2 - bob, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ninja Belt with Initial Buckle
    ctx.fillStyle = '#4a2511';
    ctx.fillRect(-21, -26 - bob, 42, 7);
    ctx.fillStyle = '#ffe66d';
    ctx.strokeStyle = '#241005';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(4, -22.5 - bob, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#241005';
    ctx.font = 'bold 9px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hero.initial, 4, -22 - bob);

    // TMNT-Style Ninja Bandana Mask across eyes
    ctx.fillStyle = hero.bandana;
    ctx.strokeStyle = '#1b0829';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-23, -52 - bob, 46, 13, 5);
    ctx.fill();
    ctx.stroke();

    // Fierce Cartoon Ninja Eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-4, -49 - bob);
    ctx.lineTo(6, -47 - bob);
    ctx.lineTo(4, -42 - bob);
    ctx.lineTo(-4, -43 - bob);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(10, -47 - bob);
    ctx.lineTo(19, -49 - bob);
    ctx.lineTo(18, -43 - bob);
    ctx.lineTo(11, -42 - bob);
    ctx.closePath();
    ctx.fill();

    // Determined grin / battle shout
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#3b1806';
    ctx.lineWidth = 1.6;
    if (p.state === 'attack' || p.state === 'special') {
      ctx.beginPath();
      ctx.ellipse(7, -33 - bob, 7, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(1, -34 - bob);
      ctx.quadraticCurveTo(8, -30 - bob, 14, -34 - bob);
      ctx.stroke();
    }

    // Fluffy Cotton Candy Crest on Top!
    const puffs = [
      [-12, -66, 11, hero.candyTop],
      [0, -72, 13, hero.candyAlt],
      [12, -66, 11, hero.candyTop],
      [-5, -62, 10, hero.candyTop],
      [7, -63, 10, hero.candyAlt]
    ];
    for (const [px, py, pr, col] of puffs) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py - bob, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cotton candy highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(-3, -75 - bob, 5, 0, Math.PI * 2);
    ctx.fill();

    // Signature Weapon & Attack Arc!
    this.drawHeroWeapon(ctx, p, hero, bob, time);

    ctx.restore();
  },

  drawHeroWeapon(ctx, p, hero, bob, time) {
    const attacking = p.state === 'attack';
    const progress = attacking ? 1 - p.attackTimer / Math.max(0.01, p.attackDuration) : 0;
    const swingAngle = attacking ? -1.4 + progress * 2.9 : 0.25 + Math.sin(time * 5) * 0.08;

    ctx.save();
    ctx.translate(16, -34 - bob);
    ctx.rotate(swingAngle);

    if (hero.weapon === 'katana') {
      // Drumstick Katana!
      ctx.fillStyle = '#fff5d6';
      ctx.strokeStyle = '#3b1806';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-4, -4, 14, 7, 3);
      ctx.fill(); ctx.stroke();
      // Gleaming blade
      ctx.fillStyle = '#e0f7ff';
      ctx.beginPath();
      ctx.moveTo(10, -4);
      ctx.lineTo(48, -2);
      ctx.lineTo(42, 4);
      ctx.lineTo(10, 3);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (hero.weapon === 'sai') {
      // Hot-Sauce Sai!
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(36, 0);
      ctx.moveTo(10, -10);
      ctx.quadraticCurveTo(16, -12, 22, -6);
      ctx.moveTo(10, 10);
      ctx.quadraticCurveTo(16, 12, 22, 6);
      ctx.stroke();
    } else if (hero.weapon === 'nunchuck') {
      // Cotton Candy Floss Nunchucks!
      ctx.fillStyle = '#ff6ec7';
      ctx.fillRect(0, -3, 18, 6);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(28, attacking ? 12 : 6);
      ctx.stroke();
      ctx.fillStyle = '#6de2ff';
      ctx.save();
      ctx.translate(28, attacking ? 12 : 6);
      ctx.rotate(attacking ? time * 30 : 0.7);
      ctx.fillRect(0, -3, 20, 6);
      ctx.restore();
    } else {
      // Giant Fryer-Tongs Bo Staff!
      ctx.fillStyle = '#d4e2f0';
      ctx.strokeStyle = '#2a3441';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -3.5, 78, 7, 3);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = hero.bandana;
      ctx.fillRect(4, -4, 14, 8);
    }
    ctx.restore();

    // Bright arcade slash smear when attacking!
    if (attacking && progress > 0.15 && progress < 0.85) {
      ctx.save();
      ctx.strokeStyle = p.comboStep === 3 ? '#ffe66d' : hero.candyTop;
      ctx.lineWidth = p.comboStep === 3 ? 11 : 7;
      ctx.globalAlpha = 0.72 * (1 - Math.abs(progress - 0.5) * 1.8);
      ctx.beginPath();
      ctx.arc(16, -34 - bob, hero.reach * 0.62, -1.0, 1.15);
      ctx.stroke();
      ctx.restore();
    }
  },

  // ---------- ENEMIES ----------
  drawEnemy(ctx, e, camX, time) {
    const sx = e.x - camX;
    const sy = e.y - e.z;
    const shadowR = e.type === 'boss' ? 46 : e.type === 'pickle' ? 30 : 22;
    this.drawShadow(ctx, sx, e.y, shadowR, e.z);

    if (e.deadTimer > 0 && Math.floor(time * 22) % 2 === 0) return;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(e.facing, 1);

    const flash = e.hurtTimer > 0.08;
    const bob = e.state === 'walk' ? Math.abs(Math.sin(time * 12 + e.seed)) * 4 : Math.sin(time * 4 + e.seed) * 1.5;

    if (e.state === 'hurt' || e.deadTimer > 0) {
      ctx.rotate(-0.28);
    }

    if (e.type === 'foot_fry') {
      this.drawFootFry(ctx, bob, e, flash, time);
    } else if (e.type === 'ketchup') {
      this.drawKetchupNinja(ctx, bob, e, flash, time);
    } else if (e.type === 'pickle') {
      this.drawSoggyPickle(ctx, bob, e, flash, time);
    } else if (e.type === 'spatula') {
      this.drawSpatulaBot(ctx, bob, e, flash, time);
    } else if (e.type === 'boss') {
      this.drawBossGrater(ctx, bob, e, flash, time);
    }

    ctx.restore();

    // Compact enemy HP bar (non-boss, when damaged)
    if (e.type !== 'boss' && e.hp > 0 && e.hp < e.maxHp) {
      const bw = 42;
      const by = sy - (e.type === 'pickle' ? 88 : 76);
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(sx - bw / 2, by, bw, 6);
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(sx - bw / 2 + 1, by + 1, (bw - 2) * (e.hp / e.maxHp), 4);
    }
  },

  drawFootFry(ctx, bob, e, flash, time) {
    // Purple Foot-Clan French Fry Ninja!
    const atk = e.state === 'attack';
    const swing = e.state === 'walk' ? Math.sin(time * 12 + e.seed) * 8 : 0;

    // Legs
    ctx.fillStyle = '#3b1c5a';
    ctx.fillRect(-10 - swing * 0.4, -14, 8, 14);
    ctx.fillRect(3 + swing * 0.4, -14, 8, 14);

    // Tall golden french fry body
    ctx.fillStyle = flash ? '#fff' : '#f4b942';
    ctx.strokeStyle = '#2d1245';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-14, -64 - bob, 28, 52, 6);
    ctx.fill(); ctx.stroke();

    // Foot-Clan purple tunic & hood
    ctx.fillStyle = flash ? '#fff' : (e.variant ? '#7a1c4b' : '#4a1c7a');
    ctx.fillRect(-14, -40 - bob, 28, 28);
    ctx.beginPath();
    ctx.roundRect(-15, -66 - bob, 30, 18, 6);
    ctx.fill(); ctx.stroke();

    // Crimson Foot headband & menacing eyes
    ctx.fillStyle = '#ff2e55';
    ctx.fillRect(-15, -56 - bob, 30, 5);
    ctx.fillStyle = '#ffe66d';
    ctx.fillRect(-4, -50 - bob, 6, 4);
    ctx.fillRect(6, -50 - bob, 6, 4);

    // Attacking karate chop / fry-stick
    ctx.fillStyle = '#222';
    if (atk) {
      ctx.fillRect(10, -38 - bob, 28, 7);
    } else {
      ctx.fillRect(8, -36 - bob, 14, 6);
    }
  },

  drawKetchupNinja(ctx, bob, e, flash) {
    // Red Ketchup Bottle Ninja!
    ctx.fillStyle = '#2a0814';
    ctx.fillRect(-9, -13, 7, 13);
    ctx.fillRect(3, -13, 7, 13);

    // Bottle body
    ctx.fillStyle = flash ? '#fff' : '#d90429';
    ctx.strokeStyle = '#2b0610';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-15, -56 - bob, 30, 45, 9);
    ctx.fill(); ctx.stroke();

    // Pointy nozzle hat
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.moveTo(-7, -56 - bob);
    ctx.lineTo(0, -72 - bob);
    ctx.lineTo(7, -56 - bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Label & ninja eyes
    ctx.fillStyle = '#fff5d6';
    ctx.fillRect(-11, -34 - bob, 22, 16);
    ctx.fillStyle = '#1b0710';
    ctx.fillRect(-13, -49 - bob, 26, 9);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-4, -47 - bob, 6, 4);
    ctx.fillRect(6, -47 - bob, 6, 4);
  },

  drawSoggyPickle(ctx, bob, e, flash, time) {
    // Big chunky Dill-Pickle Bruiser!
    const stomp = e.state === 'walk' ? Math.sin(time * 9 + e.seed) * 7 : 0;
    ctx.fillStyle = '#234f1e';
    ctx.strokeStyle = '#0e240c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-18 - stomp * 0.4, -18, 15, 18, 5);
    ctx.roundRect(4 + stomp * 0.4, -18, 15, 18, 5);
    ctx.fill(); ctx.stroke();

    // Thick bumpy pickle torso
    ctx.fillStyle = flash ? '#fff' : '#4f9d3a';
    ctx.beginPath();
    ctx.ellipse(0, -48 - bob, 26, 36, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Pickle bumps
    ctx.fillStyle = '#2e6b20';
    for (const [bx, by] of [[-14, -56], [14, -36], [-10, -28], [12, -62]]) {
      ctx.beginPath();
      ctx.arc(bx, by - bob, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spiked punk bandana & mean brow
    ctx.fillStyle = '#1f1235';
    ctx.fillRect(-24, -66 - bob, 48, 10);
    ctx.fillStyle = '#ffbe0b';
    ctx.fillRect(-4, -54 - bob, 9, 5);
    ctx.fillRect(9, -54 - bob, 9, 5);

    // Big punching fist
    ctx.fillStyle = flash ? '#fff' : '#3d822b';
    const fistX = e.state === 'attack' ? 32 : 18;
    ctx.beginPath();
    ctx.arc(fistX, -40 - bob, 11, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  },

  drawSpatulaBot(ctx, bob, e, flash, time) {
    // Mouser-style hopping chrome Spatula Bot!
    const hop = Math.abs(Math.sin(time * 14 + e.seed)) * 6;
    ctx.fillStyle = flash ? '#fff' : '#b8c6db';
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2.5;

    // Mechanical legs
    ctx.fillRect(-10, -14, 6, 14);
    ctx.fillRect(4, -14, 6, 14);

    // Slotted spatula head
    ctx.beginPath();
    ctx.roundRect(-18, -44 - hop, 36, 30, 8);
    ctx.fill(); ctx.stroke();

    // Glowing red cyclops visor
    ctx.fillStyle = '#111827';
    ctx.fillRect(-12, -38 - hop, 28, 9);
    ctx.fillStyle = '#ff2e55';
    ctx.fillRect(0, -36 - hop, 14, 5);

    // Clacking jaw slots
    ctx.fillStyle = '#475569';
    ctx.fillRect(-10, -24 - hop, 5, 8);
    ctx.fillRect(0, -24 - hop, 5, 8);
    ctx.fillRect(10, -24 - hop, 5, 8);
  },

  drawBossGrater(ctx, bob, e, flash, time) {
    // BOSS: THE GRATER (Shredder-style Chrome Cheese-Grater Samurai Chef!)
    const rage = e.hp < e.maxHp * 0.5;
    const capeWave = Math.sin(time * 9) * 8;

    // Flowing crimson chef-cape
    ctx.fillStyle = rage ? '#b5002a' : '#7a0c2e';
    ctx.beginPath();
    ctx.moveTo(-22, -88 - bob);
    ctx.lineTo(-56, -12 + capeWave);
    ctx.lineTo(-10, -16);
    ctx.closePath();
    ctx.fill();

    // Armored boots
    ctx.fillStyle = '#374151';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.fillRect(-24, -22, 18, 22); ctx.strokeRect(-24, -22, 18, 22);
    ctx.fillRect(8, -22, 18, 22); ctx.strokeRect(8, -22, 18, 22);

    // Metallic Cheese-Grater Torso!
    const metal = ctx.createLinearGradient(-32, -96, 32, -22);
    metal.addColorStop(0, flash ? '#fff' : '#e2e8f0');
    metal.addColorStop(0.5, flash ? '#fff' : '#94a3b8');
    metal.addColorStop(1, flash ? '#fff' : '#475569');
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(-28, -94 - bob);
    ctx.lineTo(28, -94 - bob);
    ctx.lineTo(34, -22 - bob);
    ctx.lineTo(-34, -22 - bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Grater holes across chest!
    ctx.fillStyle = '#1e293b';
    for (let r = 0; r < 4; r++) {
      for (let c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.arc(c * 14, -76 + r * 13 - bob, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Spiked Shredder Pauldrons
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(-34, -84 - bob, 14, 10, -0.3, 0, Math.PI * 2);
    ctx.ellipse(34, -84 - bob, 14, 10, 0.3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Shredder-Chef Horned Helmet
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(-24, -124 - bob, 48, 32, 8);
    ctx.fill(); ctx.stroke();

    // Metallic chef-crest blade on helmet
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-6, -124 - bob);
    ctx.lineTo(2, -146 - bob);
    ctx.lineTo(10, -124 - bob);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Glowing furnace eyes
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-16, -110 - bob, 36, 10);
    ctx.fillStyle = rage ? '#ff2e55' : '#ffbe0b';
    ctx.fillRect(-6, -108 - bob, 9, 5);
    ctx.fillRect(9, -108 - bob, 9, 5);

    // Giant Fryer Cleaver!
    ctx.save();
    ctx.translate(28, -62 - bob);
    const atkRot = e.state === 'attack' ? 0.9 : e.state === 'telegraph' ? -1.1 : -0.25 + Math.sin(time * 6) * 0.1;
    ctx.rotate(atkRot);
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(0, -14, 48, 22, 4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-12, -5, 14, 10);
    ctx.restore();
  },

  // ---------- PROPS & PICKUPS & PROJECTILES ----------
  drawProp(ctx, prop, camX) {
    const sx = prop.x - camX;
    const sy = prop.y;
    this.drawShadow(ctx, sx, sy, 24, 0);

    ctx.save();
    ctx.translate(sx, sy);
    if (prop.shake > 0) ctx.translate(Math.sin(prop.shake * 50) * 4, 0);

    // Wooden Carnival Sauce Barrel / Crate
    ctx.fillStyle = prop.kind === 'barrel' ? '#9c4a1a' : '#b06d2c';
    ctx.strokeStyle = '#2d1406';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-22, -46, 44, 46, prop.kind === 'barrel' ? 12 : 4);
    ctx.fill(); ctx.stroke();

    // Metal bands
    ctx.fillStyle = '#475569';
    ctx.fillRect(-22, -36, 44, 6);
    ctx.fillRect(-22, -16, 44, 6);

    // Label
    ctx.fillStyle = '#ffe66d';
    ctx.font = 'bold 10px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prop.kind === 'barrel' ? 'SAUCE' : 'FRIES', 0, -22);
    ctx.restore();
  },

  drawPickup(ctx, item, camX, time) {
    const sx = item.x - camX;
    const floatY = Math.sin(time * 6 + item.x) * 4;
    const sy = item.y - 16 + floatY;
    this.drawShadow(ctx, sx, item.y, 16, 10 + floatY);

    ctx.save();
    ctx.translate(sx, sy);

    // Soft arcade glow
    ctx.fillStyle = 'rgba(255, 230, 109, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    if (item.kind === 'pizza') {
      // TMNT Golden Pizza Slice!
      ctx.fillStyle = '#f4a261';
      ctx.strokeStyle = '#3b1806';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(16, 12);
      ctx.lineTo(-16, 12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(12, 8);
      ctx.lineTo(-12, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(-3, 2, 3, 0, Math.PI * 2);
      ctx.arc(4, 4, 2.5, 0, Math.PI * 2);
      ctx.arc(0, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'candy') {
      // Cotton Candy Cone!
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-5, 2);
      ctx.lineTo(5, 2);
      ctx.lineTo(0, 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff7ad9';
      ctx.beginPath();
      ctx.arc(-6, -6, 9, 0, Math.PI * 2);
      ctx.arc(6, -6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7ce8ff';
      ctx.beginPath();
      ctx.arc(0, -12, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Honey Mustard Dip Cup!
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#3b1806';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-13, -10, 26, 20, 5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffbe0b';
      ctx.fillRect(-10, -7, 20, 13);
    }
    ctx.restore();
  },

  drawProjectile(ctx, proj, camX, time) {
    const sx = proj.x - camX;
    const sy = proj.y - proj.z;
    this.drawShadow(ctx, sx, proj.y, 12, proj.z);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 14);
    if (proj.kind === 'ketchup') {
      ctx.fillStyle = '#ef233c';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.fillRect(-10, -6, 20, 12);
      ctx.strokeRect(-10, -6, 20, 12);
    } else {
      // Spinning fryer basket / cleaver wave
      ctx.strokeStyle = '#ffbe0b';
      ctx.fillStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
};

window.Sprites = Sprites;
