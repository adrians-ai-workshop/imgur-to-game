// Cotton Chicken Candy Nuggets — 2.5D Arcade Beat-'Em-Up Engine
(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hudEl = document.getElementById('hud');
  const hudHeroIcon = document.getElementById('hud-hero-icon');
  const hudHeroName = document.getElementById('hud-hero-name');
  const hudLives = document.getElementById('hud-lives');
  const hudHpFill = document.getElementById('hud-hp-fill');
  const hudHpText = document.getElementById('hud-hp-text');
  const hudSugarFill = document.getElementById('hud-sugar-fill');
  const hudSugarText = document.getElementById('hud-sugar-text');
  const hudStage = document.getElementById('hud-stage');
  const hudCombo = document.getElementById('hud-combo');
  const hudComboCount = document.getElementById('hud-combo-count');
  const hudScore = document.getElementById('hud-score');
  const hudHiscore = document.getElementById('hud-hiscore');
  const attractHiscore = document.getElementById('attract-hiscore');
  const squadButtons = Array.from(document.querySelectorAll('.squad-btn'));

  const bossHud = document.getElementById('boss-hud');
  const bossHpFill = document.getElementById('boss-hp-fill');
  const goArrow = document.getElementById('go-arrow');

  const attractOverlay = document.getElementById('attract-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const endOverlay = document.getElementById('end-overlay');
  const endKicker = document.getElementById('end-kicker');
  const endTitle = document.getElementById('end-title');
  const endSub = document.getElementById('end-sub');
  const endScore = document.getElementById('end-score');
  const endCombo = document.getElementById('end-combo');
  const endKos = document.getElementById('end-kos');

  const charCards = Array.from(document.querySelectorAll('.char-card'));
  const btnStart = document.getElementById('btn-start');
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnTitlePause = document.getElementById('btn-title-pause');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnBackTitle = document.getElementById('btn-back-title');
  const touchControls = document.getElementById('touch-controls');

  const audio = new window.ArcadeAudio();
  const ROSTER = window.HERO_ROSTER;
  const Sprites = window.Sprites;

  const WORLD_WIDTH = 3520;
  const STORAGE_KEY = 'cccn_hiscore_v1';
  const COMIC_WORDS = ['CRUNCH!', 'CRISPY!', 'SWEET!', 'CLUCK-POW!', 'BATTERED!', 'FLUFFY KO!'];

  // Viewport geometry (updated on resize)
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let groundTop = Math.floor(viewH * 0.56);
  let groundBottom = Math.floor(viewH * 0.90);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    groundTop = Math.max(230, Math.floor(viewH * 0.55));
    groundBottom = Math.max(groundTop + 110, Math.floor(viewH * 0.91));
  }
  window.addEventListener('resize', resize);
  resize();

  // Persistent High Score
  let hiScore = 0;
  try {
    hiScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10) || 0;
  } catch (_) {}

  function saveHiScore(val) {
    if (val > hiScore) {
      hiScore = val;
      try { localStorage.setItem(STORAGE_KEY, String(hiScore)); } catch (_) {}
    }
    hudHiscore.textContent = String(hiScore).padStart(6, '0');
    attractHiscore.textContent = String(hiScore).padStart(6, '0');
  }
  saveHiScore(hiScore);

  // Input state
  const keys = new Set();
  const justPressed = new Set();

  function setKeyDown(code) {
    if (!keys.has(code)) justPressed.add(code);
    keys.add(code);
  }
  function setKeyUp(code) {
    keys.delete(code);
  }

  window.addEventListener('keydown', (e) => {
    const relevant = [
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'KeyW', 'KeyA', 'KeyS', 'KeyD',
      'KeyJ', 'KeyK', 'KeyL', 'KeyZ', 'KeyX', 'Space',
      'Enter', 'Escape', 'KeyP', 'KeyM',
      'Digit1', 'Digit2', 'Digit3', 'Digit4'
    ];
    if (relevant.includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'KeyM') {
      toggleMute();
      return;
    }

    if (game.mode === 'attract') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') selectHero((selectedHero + 3) % 4);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') selectHero((selectedHero + 1) % 4);
      else if (e.code === 'Digit1') selectHero(0);
      else if (e.code === 'Digit2') selectHero(1);
      else if (e.code === 'Digit3') selectHero(2);
      else if (e.code === 'Digit4') selectHero(3);
      else if (e.code === 'Enter' || e.code === 'Space') startGame();
      return;
    }

    if (game.mode === 'playing' || game.mode === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        togglePause();
        return;
      }
    }

    if (game.mode === 'playing') {
      if (e.code === 'Digit1') tagHero(0);
      else if (e.code === 'Digit2') tagHero(1);
      else if (e.code === 'Digit3') tagHero(2);
      else if (e.code === 'Digit4') tagHero(3);
      setKeyDown(e.code);
    }
  });

  window.addEventListener('keyup', (e) => setKeyUp(e.code));

  // Touch bindings
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  document.querySelectorAll('.t-btn').forEach((btn) => {
    const code = btn.dataset.key;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setKeyDown(code);
    });
    btn.addEventListener('pointerup', (e) => {
      e.preventDefault();
      setKeyUp(code);
    });
    btn.addEventListener('pointercancel', () => setKeyUp(code));
    btn.addEventListener('pointerleave', () => setKeyUp(code));
  });

  // Character selection
  let selectedHero = 0;
  function selectHero(idx) {
    selectedHero = idx;
    charCards.forEach((c, i) => c.classList.toggle('selected', i === idx));
    audio.sfxSelect();
  }
  charCards.forEach((c) => {
    c.addEventListener('click', () => selectHero(parseInt(c.dataset.hero, 10)));
  });

  squadButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (game.mode === 'playing') tagHero(parseInt(btn.dataset.hero, 10));
    });
  });

  function toggleMute() {
    audio.init();
    const muted = audio.toggleMute();
    btnMute.textContent = muted ? '🔇' : '🔊';
  }
  btnMute.addEventListener('click', toggleMute);
  btnPause.addEventListener('click', togglePause);
  btnResume.addEventListener('click', togglePause);
  btnStart.addEventListener('click', startGame);
  btnPlayAgain.addEventListener('click', startGame);
  btnRestartPause.addEventListener('click', startGame);
  btnBackTitle.addEventListener('click', enterAttractMode);
  btnTitlePause.addEventListener('click', enterAttractMode);

  // ---------- GAME STATE ----------
  const game = {
    mode: 'attract', // 'attract' | 'playing' | 'paused' | 'victory' | 'gameover'
    time: 0,
    camX: 0,
    lockMinX: 0,
    lockMaxX: WORLD_WIDTH,
    hitStop: 0,
    shakeTimer: 0,
    shakeMag: 0,
    flashAlpha: 0,
    bannerText: '',
    bannerTimer: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    kos: 0,
    waveIndex: 0,
    waveActive: false,
    goTimer: 0,
    player: null,
    demoHeroes: [],
    enemies: [],
    props: [],
    pickups: [],
    projectiles: [],
    particles: [],
    popups: []
  };

  const WAVES = [
    {
      triggerX: 460,
      stageLabel: 'STAGE 1 · CONCESSION STRIP',
      spawns: [
        { type: 'foot_fry', side: 1, delay: 0.1 },
        { type: 'foot_fry', side: 1, delay: 0.4, variant: 1 },
        { type: 'foot_fry', side: -1, delay: 0.8 },
        { type: 'foot_fry', side: 1, delay: 1.4 }
      ]
    },
    {
      triggerX: 1050,
      stageLabel: 'STAGE 1 · RING TOSS ALLEY',
      spawns: [
        { type: 'foot_fry', side: 1, delay: 0.1 },
        { type: 'ketchup', side: 1, delay: 0.4 },
        { type: 'foot_fry', side: -1, delay: 0.7, variant: 1 },
        { type: 'spatula', side: 1, delay: 1.2 },
        { type: 'foot_fry', side: 1, delay: 1.8 }
      ]
    },
    {
      triggerX: 1680,
      stageLabel: 'STAGE 2 · DEEP FRY DOJO',
      spawns: [
        { type: 'pickle', side: 1, delay: 0.1 },
        { type: 'foot_fry', side: -1, delay: 0.4 },
        { type: 'spatula', side: 1, delay: 0.7 },
        { type: 'ketchup', side: -1, delay: 1.1 },
        { type: 'foot_fry', side: 1, delay: 1.6, variant: 1 }
      ]
    },
    {
      triggerX: 2340,
      stageLabel: 'STAGE 2 · ARCADE MIDWAY',
      spawns: [
        { type: 'pickle', side: 1, delay: 0.1 },
        { type: 'ketchup', side: 1, delay: 0.3 },
        { type: 'spatula', side: -1, delay: 0.6 },
        { type: 'foot_fry', side: 1, delay: 1.0, variant: 1 },
        { type: 'pickle', side: -1, delay: 1.6 },
        { type: 'foot_fry', side: 1, delay: 2.0 }
      ]
    },
    {
      triggerX: 2940,
      stageLabel: 'FINAL STAGE · DEEP FRYER DOCK',
      isBoss: true,
      spawns: [
        { type: 'boss', side: 1, delay: 0.3 },
        { type: 'foot_fry', side: -1, delay: 1.2 }
      ]
    }
  ];

  let pendingSpawns = [];

  function createPlayer(heroIndex, x, y) {
    return {
      heroIndex,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      hp: 100,
      maxHp: 100,
      lives: 3,
      sugar: 50,
      maxSugar: 100,
      state: 'idle', // 'idle' | 'attack' | 'airkick' | 'special' | 'hurt'
      attackTimer: 0,
      attackDuration: 0.24,
      attackHitIds: new Set(),
      comboStep: 0,
      comboWindow: 0,
      specialTimer: 0,
      hurtTimer: 0,
      invulnTimer: 0
    };
  }

  function createEnemy(type, x, y, variant = 0) {
    const specs = {
      foot_fry: { hp: 42, speed: 125, dmg: 9, reach: 56, score: 150, cd: 1.05 },
      ketchup:  { hp: 38, speed: 135, dmg: 11, reach: 240, score: 200, cd: 1.85 },
      spatula:  { hp: 32, speed: 165, dmg: 8, reach: 52, score: 180, cd: 0.9 },
      pickle:   { hp: 82, speed: 95, dmg: 15, reach: 66, score: 300, cd: 1.35 },
      boss:     { hp: 360, speed: 145, dmg: 18, reach: 88, score: 2500, cd: 1.25 }
    };
    const s = specs[type];
    return {
      id: Math.random().toString(36).slice(2),
      type,
      variant,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: -1,
      hp: s.hp,
      maxHp: s.hp,
      speed: s.speed,
      dmg: s.dmg,
      reach: s.reach,
      score: s.score,
      state: 'walk', // 'walk' | 'telegraph' | 'attack' | 'hurt' | 'dash'
      stateTimer: 0,
      attackCooldown: 0.5 + Math.random() * 0.7,
      baseCooldown: s.cd,
      hurtTimer: 0,
      deadTimer: 0,
      didHit: false,
      seed: Math.random() * 10,
      summonTimer: 7.5
    };
  }

  function spawnStageProps() {
    const midY = (groundTop + groundBottom) * 0.52;
    game.props = [
      { id: 'p1', x: 640, y: groundTop + 34, kind: 'barrel', hp: 2, drop: 'mustard', shake: 0 },
      { id: 'p2', x: 1220, y: groundBottom - 26, kind: 'crate', hp: 2, drop: 'candy', shake: 0 },
      { id: 'p3', x: 1850, y: groundTop + 38, kind: 'barrel', hp: 2, drop: 'pizza', shake: 0 },
      { id: 'p4', x: 2520, y: groundBottom - 30, kind: 'crate', hp: 2, drop: 'candy', shake: 0 },
      { id: 'p5', x: 2860, y: midY, kind: 'barrel', hp: 2, drop: 'pizza', shake: 0 }
    ];
  }

  // ---------- ATTRACT MODE DEMO ----------
  function enterAttractMode() {
    game.mode = 'attract';
    audio.stopMusic();
    hudEl.classList.add('hidden');
    bossHud.classList.add('hidden');
    goArrow.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
    touchControls.classList.add('hidden');
    attractOverlay.classList.remove('hidden');

    game.camX = 0;
    game.enemies = [];
    game.particles = [];
    game.popups = [];
    game.projectiles = [];
    game.pickups = [];
    game.props = [];

    const laneMid = (groundTop + groundBottom) * 0.56;
    game.demoHeroes = [0, 1, 2, 3].map((i) => {
      const p = createPlayer(i, 160 + i * 115, laneMid + (i % 2 === 0 ? -24 : 32));
      p.facing = i < 2 ? 1 : -1;
      return p;
    });
    for (let i = 0; i < 4; i++) {
      game.enemies.push(createEnemy(i % 2 === 0 ? 'foot_fry' : 'spatula', 260 + i * 125, laneMid + (i % 2 ? -18 : 28), i % 2));
    }
  }

  function updateAttractDemo(dt) {
    // Keep camera framed nicely on the iconic COTTON CHICKEN CANDY NUGGETS stand
    game.camX = Math.max(0, Math.sin(game.time * 0.35) * 45 + 35);

    for (const h of game.demoHeroes) {
      let target = game.enemies[0];
      let bestD = Infinity;
      for (const e of game.enemies) {
        const d = Math.hypot(e.x - h.x, e.y - h.y);
        if (d < bestD) { bestD = d; target = e; }
      }
      if (target) {
        const dx = target.x - h.x;
        const dy = target.y - h.y;
        h.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 58 || Math.abs(dy) > 22) {
          h.vx = Math.sign(dx) * 120;
          h.vy = Math.sign(dy) * 75;
          h.x += h.vx * dt;
          h.y = clamp(h.y + h.vy * dt, groundTop + 26, groundBottom - 10);
        } else {
          h.vx = 0; h.vy = 0;
          if (h.attackTimer <= 0) {
            h.state = 'attack';
            h.attackDuration = 0.25;
            h.attackTimer = 0.25;
            h.comboStep = (h.comboStep % 3) + 1;
            spawnHitBurst(target.x, target.y - 36, ROSTER[h.heroIndex].candyTop, 6);
            target.hurtTimer = 0.22;
            target.x += h.facing * 26;
          }
        }
      }
      if (h.attackTimer > 0) {
        h.attackTimer -= dt;
        if (h.attackTimer <= 0) h.state = 'idle';
      }
      h.x = clamp(h.x, 80, Math.max(660, viewW - 80));
    }

    for (const e of game.enemies) {
      if (e.hurtTimer > 0) e.hurtTimer -= dt;
      e.x = clamp(e.x + Math.sin(game.time * 2 + e.seed) * 40 * dt, 100, Math.max(680, viewW - 80));
      e.y = clamp(e.y + Math.cos(game.time * 1.5 + e.seed) * 28 * dt, groundTop + 26, groundBottom - 10);
    }

    updateParticles(dt);
  }

  // ---------- START / PAUSE / END ----------
  function startGame() {
    audio.init();
    audio.sfxStart();
    audio.startMusic('stage');

    game.mode = 'playing';
    game.camX = 0;
    game.lockMinX = 0;
    game.lockMaxX = WORLD_WIDTH;
    game.hitStop = 0;
    game.shakeTimer = 0;
    game.flashAlpha = 0.85;
    game.bannerText = 'COWABUNGA CLUCK! LET\'S FRY!';
    game.bannerTimer = 2.0;
    game.score = 0;
    game.combo = 0;
    game.maxCombo = 0;
    game.comboTimer = 0;
    game.kos = 0;
    game.waveIndex = 0;
    game.waveActive = false;
    game.goTimer = 0;

    game.enemies = [];
    game.pickups = [];
    game.projectiles = [];
    game.particles = [];
    game.popups = [];
    pendingSpawns = [];

    game.player = createPlayer(selectedHero, 220, (groundTop + groundBottom) * 0.58);
    spawnStageProps();

    attractOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
    bossHud.classList.add('hidden');
    goArrow.classList.add('hidden');
    hudEl.classList.remove('hidden');
    if (isTouchDevice) touchControls.classList.remove('hidden');

    hudStage.textContent = 'STAGE 1 · CONCESSION STRIP';
    syncHud();
  }

  function togglePause() {
    if (game.mode === 'playing') {
      game.mode = 'paused';
      pauseOverlay.classList.remove('hidden');
    } else if (game.mode === 'paused') {
      game.mode = 'playing';
      pauseOverlay.classList.add('hidden');
    }
  }

  function finishGame(won) {
    game.mode = won ? 'victory' : 'gameover';
    audio.stopMusic();
    if (won) audio.sfxVictory();
    else audio.sfxGameOver();

    saveHiScore(game.score);
    bossHud.classList.add('hidden');
    goArrow.classList.add('hidden');
    touchControls.classList.add('hidden');
    endOverlay.classList.remove('hidden');

    endKicker.textContent = won ? 'CARNIVAL SAVED!' : 'OUT OF CRISP!';
    endTitle.textContent = won ? 'NUGGET POWER!' : 'GAME OVER';
    endSub.textContent = won
      ? `${ROSTER[game.player.heroIndex].name} & the Cotton Chicken Candy Nuggets fried The Grater!`
      : 'The Foot-Fries took over the boardwalk. Ready for another batch?';
    endScore.textContent = String(game.score);
    endCombo.textContent = `${game.maxCombo}x`;
    endKos.textContent = String(game.kos);
  }

  function tagHero(idx) {
    const p = game.player;
    if (!p || p.heroIndex === idx) return;
    p.heroIndex = idx;
    selectedHero = idx;
    audio.sfxTag();
    spawnHitBurst(p.x, p.y - 36, ROSTER[idx].candyTop, 16);
    addPopup(p.x, p.y - 78, `${ROSTER[idx].name}!`, ROSTER[idx].bandana, true);
    syncHud();
  }

  // ---------- HUD SYNC ----------
  function syncHud() {
    const p = game.player;
    if (!p) return;
    const hero = ROSTER[p.heroIndex];
    hudHeroName.textContent = hero.name;
    hudHeroIcon.style.setProperty('--bandana', hero.bandana);
    hudLives.textContent = '♥ '.repeat(Math.max(0, p.lives)).trim() || '✕';

    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    hudHpFill.style.width = `${hpPct}%`;
    hudHpFill.classList.toggle('low', hpPct <= 30);
    hudHpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    const sugPct = Math.max(0, Math.min(100, (p.sugar / p.maxSugar) * 100));
    hudSugarFill.style.width = `${sugPct}%`;
    hudSugarText.textContent = sugPct >= 35 ? 'SUGAR RUSH READY!' : 'SUGAR RUSH';

    hudScore.textContent = String(game.score).padStart(6, '0');
    saveHiScore(game.score);

    squadButtons.forEach((b, i) => b.classList.toggle('active', i === p.heroIndex));

    if (game.combo >= 2 && game.comboTimer > 0) {
      hudCombo.classList.remove('hidden');
      hudComboCount.textContent = String(game.combo);
    } else {
      hudCombo.classList.add('hidden');
    }

    const boss = game.enemies.find((e) => e.type === 'boss' && e.hp > 0);
    if (boss) {
      bossHud.classList.remove('hidden');
      bossHpFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      bossHud.classList.add('hidden');
    }
  }

  // ---------- COMBAT & VFX HELPERS ----------
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function addShake(mag, duration = 0.14) {
    game.shakeMag = Math.max(game.shakeMag, mag);
    game.shakeTimer = Math.max(game.shakeTimer, duration);
  }

  function spawnHitBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      game.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        r: 3 + Math.random() * 5,
        color: i % 3 === 0 ? '#ffe66d' : color,
        life: 0.28 + Math.random() * 0.25,
        maxLife: 0.53
      });
    }
  }

  function addPopup(x, y, text, color = '#ffe66d', big = false) {
    game.popups.push({
      x,
      y,
      text,
      color,
      big,
      life: big ? 0.95 : 0.72,
      maxLife: big ? 0.95 : 0.72
    });
  }

  function addScore(pts) {
    game.score += pts;
  }

  function registerCombo() {
    game.combo++;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    game.comboTimer = 2.4;
  }

  // ---------- PLAYER UPDATE ----------
  function updatePlayer(dt) {
    const p = game.player;
    const hero = ROSTER[p.heroIndex];

    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.comboWindow > 0) {
      p.comboWindow -= dt;
      if (p.comboWindow <= 0) p.comboStep = 0;
    }

    // Hurt stun
    if (p.hurtTimer > 0) {
      p.hurtTimer -= dt;
      p.x += p.vx * dt;
      p.vx *= 0.88;
      if (p.hurtTimer <= 0) p.state = 'idle';
      clampPlayerBounds(p);
      return;
    }

    // Special Sugar Rush Spin!
    if (p.state === 'special') {
      p.specialTimer -= dt;
      // Allow steering during tornado spin
      const mx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      const my = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
      p.x += mx * hero.speed * 0.85 * dt;
      p.y += my * hero.speed * 0.55 * dt;
      clampPlayerBounds(p);

      // Periodic tornado hits
      if (Math.random() < 0.45) {
        spawnHitBurst(p.x + (Math.random() - 0.5) * 60, p.y - 34, Math.random() < 0.5 ? hero.candyTop : hero.candyAlt, 2);
      }
      checkPlayerHitbox(p, 95, 58, hero.damage * 0.65, true, true);

      if (p.specialTimer <= 0) {
        p.state = 'idle';
      }
      return;
    }

    // Movement input
    const mx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const my = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);

    const canMove = p.state !== 'attack' || p.z > 0;
    if (canMove) {
      const len = Math.hypot(mx, my) || 1;
      const nx = mx / len;
      const ny = my / len;
      p.vx = mx !== 0 ? nx * hero.speed : 0;
      p.vy = my !== 0 ? ny * hero.speed * 0.62 : 0;
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
    } else {
      p.vx *= 0.72;
      p.vy *= 0.72;
    }

    // Jump input
    if ((justPressed.has('Space') || justPressed.has('KeyK')) && p.z === 0 && p.state !== 'attack') {
      p.vz = 560;
      audio.sfxJump();
    }

    // Special Spin input
    if ((justPressed.has('KeyL') || justPressed.has('KeyX')) && p.sugar >= 35) {
      p.sugar = Math.max(0, p.sugar - 35);
      p.state = 'special';
      p.specialTimer = 0.62;
      p.invulnTimer = Math.max(p.invulnTimer, 0.72);
      p.attackHitIds.clear();
      audio.sfxSpecial();
      addShake(6, 0.2);
      addPopup(p.x, p.y - 84, 'SUGAR RUSH!', '#ff85d8', true);
      return;
    }

    // Attack input
    if (justPressed.has('KeyJ') || justPressed.has('KeyZ')) {
      if (p.z > 6 && p.state !== 'airkick') {
        p.state = 'airkick';
        p.attackHitIds.clear();
        audio.sfxSwing();
      } else if (p.z === 0 && p.state !== 'attack') {
        p.comboStep = p.comboWindow > 0 ? (p.comboStep % 3) + 1 : 1;
        p.comboWindow = 0.55;
        p.state = 'attack';
        p.attackDuration = p.comboStep === 3 ? 0.30 : 0.20;
        p.attackTimer = p.attackDuration;
        p.attackHitIds.clear();
        p.x += p.facing * (p.comboStep === 3 ? 16 : 6);
        audio.sfxSwing();
      }
    }

    // Apply physics
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.z > 0 || p.vz !== 0) {
      p.z += p.vz * dt;
      p.vz -= 1500 * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
        if (p.state === 'airkick') p.state = 'idle';
      }
    }

    // Attack active frames
    if (p.state === 'attack') {
      p.attackTimer -= dt;
      const heavy = p.comboStep === 3;
      const dmg = hero.damage * (heavy ? 1.55 : 1.0);
      if (p.attackTimer < p.attackDuration * 0.78 && p.attackTimer > p.attackDuration * 0.15) {
        checkPlayerHitbox(p, hero.reach, 36, dmg, heavy, false);
      }
      if (p.attackTimer <= 0) {
        p.state = 'idle';
      }
    } else if (p.state === 'airkick') {
      checkPlayerHitbox(p, hero.reach * 0.9, 38, hero.damage * 1.25, true, false);
    }

    // Pickups collection
    for (let i = game.pickups.length - 1; i >= 0; i--) {
      const item = game.pickups[i];
      if (Math.abs(item.x - p.x) < 38 && Math.abs(item.y - p.y) < 30 && p.z < 36) {
        audio.sfxPickup();
        if (item.kind === 'pizza') {
          p.hp = p.maxHp;
          p.sugar = Math.min(p.maxSugar, p.sugar + 35);
          addScore(500);
          addPopup(p.x, p.y - 74, 'PIZZA TIME! FULL HP!', '#ffe66d', true);
        } else if (item.kind === 'candy') {
          p.hp = Math.min(p.maxHp, p.hp + 45);
          p.sugar = Math.min(p.maxSugar, p.sugar + 50);
          addScore(250);
          addPopup(p.x, p.y - 74, 'SWEET BOOST!', '#ff85d8', true);
        } else {
          p.hp = Math.min(p.maxHp, p.hp + 30);
          addScore(150);
          addPopup(p.x, p.y - 74, '+30 HONEY MUSTARD!', '#ffbe0b', false);
        }
        spawnHitBurst(item.x, item.y - 18, '#ffe66d', 12);
        game.pickups.splice(i, 1);
      }
    }

    clampPlayerBounds(p);
  }

  function clampPlayerBounds(p) {
    const minX = game.waveActive ? game.lockMinX + 28 : Math.max(36, game.camX + 28);
    const maxX = game.waveActive ? game.lockMaxX - 28 : WORLD_WIDTH - 36;
    p.x = clamp(p.x, minX, maxX);
    p.y = clamp(p.y, groundTop + 22, groundBottom - 6);
  }

  function checkPlayerHitbox(p, reach, yTol, baseDmg, heavy, omnidirectional) {
    const hero = ROSTER[p.heroIndex];

    // Enemies
    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      const hitKey = omnidirectional ? `${e.id}_${Math.floor(game.time * 9)}` : e.id;
      if (p.attackHitIds.has(hitKey)) continue;

      const dx = e.x - p.x;
      const dy = Math.abs(e.y - p.y);
      const inRange = omnidirectional
        ? Math.abs(dx) < reach
        : (dx * p.facing > -18 && dx * p.facing < reach);

      if (inRange && dy < yTol) {
        p.attackHitIds.add(hitKey);
        const crit = Math.random() < hero.critChance;
        const dmg = Math.round(baseDmg * (crit ? 1.45 : 1));
        e.hp -= dmg;
        e.hurtTimer = e.type === 'boss' ? 0.14 : 0.28;
        if (e.type !== 'boss' || e.state !== 'dash') {
          e.state = 'hurt';
          e.stateTimer = e.hurtTimer;
        }
        const knockDir = dx === 0 ? p.facing : Math.sign(dx);
        e.vx = knockDir * (heavy ? 290 : 120) * (e.type === 'boss' ? 0.45 : 1);
        if (heavy && e.type !== 'boss') {
          e.vz = 230;
        }

        p.sugar = Math.min(p.maxSugar, p.sugar + (heavy ? 10 : 6));
        registerCombo();
        addScore(25 + game.combo * 5);
        audio.sfxHit(heavy || crit);
        spawnHitBurst(e.x, e.y - 38, crit ? '#ffe66d' : hero.candyTop, heavy ? 14 : 8);

        if (heavy || crit) {
          game.hitStop = 0.042;
          addShake(heavy ? 7 : 4, 0.14);
          const word = COMIC_WORDS[Math.floor(Math.random() * COMIC_WORDS.length)];
          addPopup(e.x, e.y - 78, crit ? `${word} ${dmg}!` : word, crit ? '#ffe66d' : '#ff85d8', true);
        } else {
          addPopup(e.x, e.y - 68, `${dmg}`, '#fff', false);
        }

        if (e.hp <= 0) {
          e.deadTimer = 0.65;
          e.vz = 320;
          e.vx = knockDir * 240;
          game.kos++;
          addScore(e.score);
          addPopup(e.x, e.y - 84, `KO! +${e.score}`, '#9ef01a', true);
          if (e.type === 'boss') {
            game.hitStop = 0.12;
            addShake(14, 0.45);
            spawnHitBurst(e.x, e.y - 60, '#ffe66d', 36);
            // Clear remaining minions on boss defeat
            for (const m of game.enemies) {
              if (m !== e && m.hp > 0) {
                m.hp = 0;
                m.deadTimer = 0.5;
              }
            }
          }
        }
      }
    }

    // Destructible props
    for (let i = game.props.length - 1; i >= 0; i--) {
      const prop = game.props[i];
      if (p.attackHitIds.has(prop.id)) continue;
      const dx = prop.x - p.x;
      const dy = Math.abs(prop.y - p.y);
      const inRange = omnidirectional ? Math.abs(dx) < reach : (dx * p.facing > -15 && dx * p.facing < reach);
      if (inRange && dy < 36) {
        p.attackHitIds.add(prop.id);
        prop.hp--;
        prop.shake = 0.25;
        audio.sfxCrateBreak();
        spawnHitBurst(prop.x, prop.y - 24, '#d97706', 10);
        if (prop.hp <= 0) {
          game.pickups.push({ x: prop.x, y: prop.y, kind: prop.drop });
          addScore(100);
          game.props.splice(i, 1);
        }
      }
    }
  }

  function hurtPlayer(dmg, knockDir) {
    const p = game.player;
    if (!p || p.invulnTimer > 0) return;
    p.hp -= dmg;
    p.hurtTimer = 0.28;
    p.invulnTimer = 0.95;
    p.state = 'hurt';
    p.vx = knockDir * 220;
    game.combo = 0;
    audio.sfxPlayerHurt();
    addShake(7, 0.18);
    spawnHitBurst(p.x, p.y - 36, '#ff3b4e', 10);
    addPopup(p.x, p.y - 74, `-${dmg}`, '#ff4d6d', false);

    if (p.hp <= 0) {
      p.lives--;
      if (p.lives > 0) {
        p.hp = p.maxHp;
        p.invulnTimer = 2.2;
        p.z = 90;
        p.vz = 140;
        addPopup(p.x, p.y - 90, 'FRESH BATCH!', '#ffe66d', true);
        // Push nearby enemies back on respawn
        for (const e of game.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < 150) {
            e.vx = Math.sign(e.x - p.x || 1) * 260;
          }
        }
      } else {
        p.hp = 0;
        finishGame(false);
      }
    }
  }

  // ---------- ENEMIES & BOSS AI ----------
  function updateEnemies(dt) {
    const p = game.player;
    for (let i = game.enemies.length - 1; i >= 0; i--) {
      const e = game.enemies[i];

      // Defeated knockback & blink out
      if (e.hp <= 0) {
        e.deadTimer -= dt;
        e.x += e.vx * dt;
        e.vx *= 0.94;
        if (e.z > 0 || e.vz !== 0) {
          e.z += e.vz * dt;
          e.vz -= 1300 * dt;
          if (e.z < 0) { e.z = 0; e.vz = 0; }
        }
        if (e.deadTimer <= 0) {
          const wasBoss = e.type === 'boss';
          game.enemies.splice(i, 1);
          if (wasBoss && game.mode === 'playing') {
            finishGame(true);
            return;
          }
        }
        continue;
      }

      if (e.hurtTimer > 0) e.hurtTimer -= dt;
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      // Vertical knockback physics
      if (e.z > 0 || e.vz !== 0) {
        e.z += e.vz * dt;
        e.vz -= 1300 * dt;
        if (e.z <= 0) { e.z = 0; e.vz = 0; }
      }

      // Hurt recovery
      if (e.state === 'hurt') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.vx *= 0.86;
        if (e.stateTimer <= 0) e.state = 'walk';
        e.x = clamp(e.x, game.lockMinX + 20, game.lockMaxX - 20);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      e.facing = dx >= 0 ? 1 : -1;

      // Boss special behaviors
      if (e.type === 'boss') {
        e.summonTimer -= dt;
        if (e.summonTimer <= 0 && game.enemies.length < 4) {
          e.summonTimer = 8.5;
          const side = Math.random() < 0.5 ? -1 : 1;
          const sx = side > 0 ? game.lockMaxX + 30 : game.lockMinX - 30;
          game.enemies.push(createEnemy(Math.random() < 0.5 ? 'foot_fry' : 'spatula', sx, (groundTop + groundBottom) * 0.58));
          addPopup(e.x, e.y - 140, 'FRY THEM!', '#ff4757', true);
        }
      }

      if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = e.type === 'boss' && Math.abs(dx) > 130 ? 'dash' : 'attack';
          e.stateTimer = e.state === 'dash' ? 0.42 : 0.28;
          e.didHit = false;
          if (e.type === 'ketchup') {
            // Throw ketchup packet!
            game.projectiles.push({
              x: e.x + e.facing * 20,
              y: e.y,
              z: 34,
              vx: e.facing * 310,
              dmg: e.dmg,
              kind: 'ketchup',
              life: 2.2
            });
            audio.sfxSwing();
          } else if (e.type === 'boss' && e.state === 'dash') {
            // Boss also flings a spinning fryer basket on rage!
            if (e.hp < e.maxHp * 0.65) {
              game.projectiles.push({
                x: e.x + e.facing * 30,
                y: e.y,
                z: 40,
                vx: e.facing * 340,
                dmg: 14,
                kind: 'basket',
                life: 2.4
              });
            }
            e.vx = e.facing * 390;
            audio.sfxSwing();
          } else {
            audio.sfxSwing();
          }
        }
        continue;
      }

      if (e.state === 'dash') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        if (!e.didHit && Math.abs(e.x - p.x) < 62 && Math.abs(e.y - p.y) < 34 && p.z < 42) {
          e.didHit = true;
          hurtPlayer(e.dmg, e.facing);
        }
        if (e.stateTimer <= 0) {
          e.state = 'walk';
          e.attackCooldown = e.baseCooldown;
        }
        e.x = clamp(e.x, game.lockMinX + 24, game.lockMaxX - 24);
        continue;
      }

      if (e.state === 'attack') {
        e.stateTimer -= dt;
        if (e.type !== 'ketchup' && !e.didHit && e.stateTimer < 0.18) {
          if (dx * e.facing > -10 && dx * e.facing < e.reach && Math.abs(dy) < 30 && p.z < 40) {
            e.didHit = true;
            hurtPlayer(e.dmg, e.facing);
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'walk';
          e.attackCooldown = e.baseCooldown + Math.random() * 0.45;
        }
        continue;
      }

      // Walk / flank positioning so enemies spread out naturally
      const desiredOffset = e.type === 'ketchup' ? 195 : (e.reach - 10);
      const flankSide = (i % 2 === 0 ? 1 : -1);
      const targetX = p.x + flankSide * desiredOffset;
      const targetY = p.y + Math.sin(game.time * 1.4 + e.seed) * 18;
      const toX = targetX - e.x;
      const toY = targetY - e.y;

      const inStrikeX = e.type === 'ketchup'
        ? Math.abs(dx) < e.reach && Math.abs(dx) > 95
        : Math.abs(dx) < e.reach;

      if (inStrikeX && Math.abs(dy) < 26 && e.attackCooldown <= 0) {
        e.state = 'telegraph';
        e.stateTimer = e.type === 'boss' ? 0.36 : 0.26;
      } else {
        const dist = Math.hypot(toX, toY) || 1;
        e.x += (toX / dist) * e.speed * dt;
        e.y += (toY / dist) * e.speed * 0.65 * dt;
      }

      e.y = clamp(e.y, groundTop + 22, groundBottom - 6);
    }
  }

  function updateProjectiles(dt) {
    const p = game.player;
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const pr = game.projectiles[i];
      pr.x += pr.vx * dt;
      pr.life -= dt;

      if (p && Math.abs(pr.x - p.x) < 28 && Math.abs(pr.y - p.y) < 26 && p.z < 45) {
        hurtPlayer(pr.dmg, Math.sign(pr.vx));
        game.projectiles.splice(i, 1);
        continue;
      }
      if (pr.life <= 0) game.projectiles.splice(i, 1);
    }
  }

  // ---------- WAVE & CAMERA DIRECTOR ----------
  function updateDirector(dt) {
    const p = game.player;

    // Trigger next wave when player reaches triggerX
    if (!game.waveActive && game.waveIndex < WAVES.length) {
      const w = WAVES[game.waveIndex];
      if (p.x >= w.triggerX) {
        game.waveActive = true;
        game.lockMinX = Math.max(0, Math.min(WORLD_WIDTH - viewW, w.triggerX - viewW * 0.35));
        game.lockMaxX = Math.min(WORLD_WIDTH, game.lockMinX + viewW);
        hudStage.textContent = w.stageLabel;
        goArrow.classList.add('hidden');
        pendingSpawns = w.spawns.map((s) => ({ ...s, timer: s.delay }));

        if (w.isBoss) {
          audio.sfxBossWarn();
          audio.startMusic('boss');
          game.bannerText = 'WARNING! THE GRATER APPROACHES!';
          game.bannerTimer = 2.4;
        }
      }
    }

    // Process wave spawns
    for (let i = pendingSpawns.length - 1; i >= 0; i--) {
      const s = pendingSpawns[i];
      s.timer -= dt;
      if (s.timer <= 0) {
        const sx = s.side > 0 ? game.lockMaxX + 35 : game.lockMinX - 35;
        const sy = groundTop + 34 + Math.random() * (groundBottom - groundTop - 52);
        game.enemies.push(createEnemy(s.type, sx, sy, s.variant || 0));
        pendingSpawns.splice(i, 1);
      }
    }

    // Unlock camera when wave cleared
    if (game.waveActive && pendingSpawns.length === 0 && game.enemies.length === 0) {
      game.waveActive = false;
      game.waveIndex++;
      if (game.waveIndex < WAVES.length) {
        game.goTimer = 3.2;
        goArrow.classList.remove('hidden');
        audio.sfxGo();
      }
    }

    if (game.goTimer > 0) {
      game.goTimer -= dt;
      if (game.goTimer <= 0) goArrow.classList.add('hidden');
    }

    // Smooth camera tracking
    const targetCam = game.waveActive
      ? game.lockMinX
      : clamp(p.x - viewW * 0.36, 0, Math.max(0, WORLD_WIDTH - viewW));
    game.camX += (targetCam - game.camX) * Math.min(1, dt * 6);
  }

  function updateParticles(dt) {
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const pt = game.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
      pt.life -= dt;
      if (pt.life <= 0) game.particles.splice(i, 1);
    }
    for (let i = game.popups.length - 1; i >= 0; i--) {
      const pop = game.popups[i];
      pop.y -= 42 * dt;
      pop.life -= dt;
      if (pop.life <= 0) game.popups.splice(i, 1);
    }
    for (const prop of game.props) {
      if (prop.shake > 0) prop.shake = Math.max(0, prop.shake - dt);
    }
  }

  // ---------- RENDER ----------
  function render() {
    ctx.save();
    if (game.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * game.shakeMag * 2;
      const sy = (Math.random() - 0.5) * game.shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // 1. World & Parallax Carnival
    Sprites.drawWorld(ctx, viewW, viewH, game.camX, game.time, groundTop, groundBottom);

    // 2. Depth-sorted draw list (props, pickups, heroes, enemies, projectiles)
    const drawList = [];

    for (const prop of game.props) {
      drawList.push({ y: prop.y, fn: () => Sprites.drawProp(ctx, prop, game.camX) });
    }
    for (const item of game.pickups) {
      drawList.push({ y: item.y, fn: () => Sprites.drawPickup(ctx, item, game.camX, game.time) });
    }
    if (game.mode === 'attract') {
      for (const h of game.demoHeroes) {
        drawList.push({ y: h.y, fn: () => Sprites.drawHero(ctx, h, game.camX, game.time) });
      }
    } else if (game.player) {
      drawList.push({ y: game.player.y, fn: () => Sprites.drawHero(ctx, game.player, game.camX, game.time) });
    }
    for (const e of game.enemies) {
      drawList.push({ y: e.y, fn: () => Sprites.drawEnemy(ctx, e, game.camX, game.time) });
    }
    for (const pr of game.projectiles) {
      drawList.push({ y: pr.y, fn: () => Sprites.drawProjectile(ctx, pr, game.camX, game.time) });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const d of drawList) d.fn();

    // 3. Particles
    for (const pt of game.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x - game.camX, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. Comic Impact Popups
    for (const pop of game.popups) {
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = pop.big
        ? '900 22px Impact, "Arial Black", sans-serif'
        : '900 16px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1b0829';
      ctx.strokeText(pop.text, pop.x - game.camX, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x - game.camX, pop.y);
      ctx.restore();
    }

    // 5. Stage / Boss Banner Callout
    if (game.bannerTimer > 0 && game.mode === 'playing') {
      const alpha = Math.min(1, game.bannerTimer * 1.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(20, 8, 38, 0.82)';
      ctx.fillRect(0, viewH * 0.34, viewW, 64);
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, viewH * 0.34); ctx.lineTo(viewW, viewH * 0.34);
      ctx.moveTo(0, viewH * 0.34 + 64); ctx.lineTo(viewW, viewH * 0.34 + 64);
      ctx.stroke();

      ctx.font = '900 32px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe66d';
      ctx.fillText(game.bannerText, viewW * 0.5, viewH * 0.34 + 33);
      ctx.restore();
    }

    // 6. Start transition flash
    if (game.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 245, 190, ${game.flashAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    ctx.restore();
  }

  // ---------- MAIN LOOP ----------
  let lastTs = performance.now();
  function loop(ts) {
    const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (game.mode !== 'paused') {
      game.time += rawDt;
    }

    if (game.flashAlpha > 0) game.flashAlpha = Math.max(0, game.flashAlpha - rawDt * 2.4);
    if (game.bannerTimer > 0) game.bannerTimer = Math.max(0, game.bannerTimer - rawDt);
    if (game.shakeTimer > 0) {
      game.shakeTimer -= rawDt;
      if (game.shakeTimer <= 0) game.shakeMag = 0;
    }

    if (game.mode === 'attract') {
      updateAttractDemo(rawDt);
    } else if (game.mode === 'playing') {
      if (game.hitStop > 0) {
        game.hitStop -= rawDt;
      } else {
        if (game.comboTimer > 0) {
          game.comboTimer -= rawDt;
          if (game.comboTimer <= 0) game.combo = 0;
        }
        updateDirector(rawDt);
        updatePlayer(rawDt);
        updateEnemies(rawDt);
        updateProjectiles(rawDt);
        updateParticles(rawDt);
        syncHud();
      }
    }

    justPressed.clear();
    render();
    requestAnimationFrame(loop);
  }

  // Boot into attract mode!
  enterAttractMode();
  requestAnimationFrame(loop);
})();
