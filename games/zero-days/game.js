// Zero Days Game
// A yellow dot with a caution cone hat runs from nonsense

class ZeroDaysGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.attractScreen = document.getElementById('attract-screen');
    this.gameOverScreen = document.getElementById('gameover-screen');
    
    this.running = false;
    this.days = 0;
    this.lastTime = 0;
    this.dayAccumulator = 0;
    this.dayInterval = 1.5; // Days per second
    
    this.player = {
      x: 0,
      y: 0,
      radius: 30,
      speed: 0,
      targetX: 0,
      legs: 0,
      facing: 1
    };
    
    this.obstacles = [];
    this.particles = [];
    this.bgScroll = 0;
    this.roadLines = [];
    this.copiedNonsense = [];
    
    this.keys = { left: false, right: false };
    
    this.init();
  }
  
  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    
    for (let i = 0; i < 10; i++) {
      this.roadLines.push({
        x: (Math.random() - 0.5) * this.canvas.width * 0.6,
        y: i * 80 - 40,
        offset: Math.random() * 100
      });
    }
    
    for (let i = 0; i < 30; i++) {
      this.particles.push(this.createParticle());
    }
    
    document.addEventListener('keydown', (e) => this.handleKey(e, true));
    document.addEventListener('keyup', (e) => this.handleKey(e, false));
    
    this.canvas.addEventListener('touchstart', (e) => this.handleTouch(e, true));
    this.canvas.addEventListener('touchmove', (e) => this.handleTouch(e, false));
    
    document.getElementById('start-btn').addEventListener('click', () => this.start());
    document.getElementById('restart-btn').addEventListener('click', () => this.restart());
    
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) {
        document.documentElement.requestFullscreen();
      }
    });
    document.getElementById('fullscreen-button')?.addEventListener('click', () => {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        document.documentElement.requestFullscreen();
      }
    });
    
    this.startAttractLoop();
  }
  
  resize() {
    const parent = this.canvas.parentElement;
    this.canvas.width = parent.clientWidth;
    this.canvas.height = parent.clientHeight;
    
    this.player.x = this.canvas.width / 2;
    this.player.y = this.canvas.height / 2 + 100;
    this.player.targetX = this.player.x;
  }
  
  handleKey(e, pressed) {
    if (e.key === 'ArrowLeft' || e.key === 'a') this.keys.left = pressed;
    if (e.key === 'ArrowRight' || e.key === 'd') this.keys.right = pressed;
  }
  
  handleTouch(e, pressed) {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = this.canvas.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    
    if (x < this.canvas.width / 2) {
      this.keys.left = pressed;
      this.keys.right = false;
    } else {
      this.keys.right = pressed;
      this.keys.left = false;
    }
  }
  
  createParticle() {
    return {
      x: Math.random() * this.canvas.width,
      y: Math.random() * this.canvas.height,
      size: Math.random() * 3 + 1,
      speedY: Math.random() * -2 - 0.5,
      speedX: (Math.random() - 0.5) * 2,
      alpha: Math.random() * 0.5 + 0.2,
      color: Math.random() > 0.5 ? '#f59e0b' : '#f97316'
    };
  }
  
  spawnObstacle() {
    if (!this.running) return;
    
    const types = ['pill', 'meme', 'word', 'emoji'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    let nonsense = {
      x: this.canvas.width + 50,
      y: this.canvas.height / 2 + Math.sin(Date.now() * 0.002 + this.obstacles.length) * 100,
      type: type,
      size: 35
    };
    
    switch(type) {
      case 'pill':
        nonsense.text = Math.random() > 0.5 ? '💊' : '💊';
        nonsense.speed = 4 + Math.random() * 3;
        break;
      case 'meme':
        nonsense.text = '🤡';
        nonsense.speed = 3 + Math.random() * 2;
        break;
      case 'word':
        const words = ['LOL', 'BRB', 'WTF', 'SMH', 'LMAO', 'ASAP', 'FTFY'];
        nonsense.text = words[Math.floor(Math.random() * words.length)];
        nonsense.speed = 5 + Math.random() * 3;
        break;
      case 'emoji':
        const emojis = ['💩', '🤮', '🤡', '💀', '🦴', '👀', '✨'];
        nonsense.text = emojis[Math.floor(Math.random() * emojis.length)];
        nonsense.speed = 3.5 + Math.random() * 2.5;
        break;
    }
    
    this.obstacles.push(nonsense);
  }
  
  start() {
    this.running = true;
    this.days = 0;
    this.dayAccumulator = 0;
    this.obstacles = [];
    this.attractScreen.hidden = true;
    this.gameOverScreen.hidden = true;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }
  
  restart() {
    this.start();
  }
  
  gameOver() {
    this.running = false;
    document.getElementById('final-days').textContent = this.days.toFixed(2);
    this.gameOverScreen.hidden = false;
  }
  
  loop(timestamp) {
    if (!this.running) return;
    
    const dt = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;
    
    this.update(dt);
    this.draw(timestamp);
    
    requestAnimationFrame((t) => this.loop(t));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.zeroDaysGame = new ZeroDaysGame();
});