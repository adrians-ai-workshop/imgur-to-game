"use strict";

const $ = selector => document.querySelector(selector);
const format = n => n.toLocaleString("en-US");
const bets = [10, 20, 50, 100, 200];
const jackpots = { grand: 1000, major: 100, minor: 30, mini: 10 };
const lines = [
  "11111", "00000", "22222", "01210", "21012",
  "00100", "22122", "11011", "11211", "01110",
  "21112", "10001", "12221", "01010", "21212",
  "10101", "12121", "01221", "21001", "02120"
].map(line => [...line].map((row, column) => column * 3 + Number(row)));

// Weights out of 100; line prizes are in units of 1/10 of the total bet.
const symbols = [
  { name: "J", weight: 16, pays: [4, 12, 50], colors: ["#7bf6ff", "#187eff", "#0024bf"] },
  { name: "Q", weight: 15, pays: [5, 15, 60], colors: ["#f9b5ff", "#df50ff", "#7104b4"] },
  { name: "K", weight: 14, pays: [6, 18, 70], colors: ["#fffda5", "#ffd304", "#ec7300"] },
  { name: "A", weight: 13, pays: [7, 20, 80], colors: ["#ffaf83", "#ff391b", "#bd001c"] },
  { name: "Lotus", weight: 10, pays: [10, 30, 100] },
  { name: "Lantern", weight: 8, pays: [15, 50, 150] },
  { name: "Ingot", weight: 6, pays: [20, 80, 250] },
  { name: "Wild", weight: 3, pays: [30, 150, 500] }
];

const reels = $("#reels");
const spinButton = $("#spin");
const help = $("dialog");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let credits = 5000;
let betIndex = 1;
let win = 0;
let board = ["K", "Lotus", "A", "Lantern", "Q", "J", "A", "Wild", "K", "Lotus", "Ingot", "Q", "J", "Lantern", "A"];
let respins = 0;
let rolling = false;
let animations = [];
let celebrationTimer;
let sound = true;
let audio;

function chime(notes, length = .38, delay = .09) {
  if (!sound) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
  notes.forEach((note, i) => {
    const start = audio.currentTime + i * delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = note;
    gain.gain.setValueAtTime(.001, start);
    gain.gain.exponentialRampToValueAtTime(.13, start + .008);
    gain.gain.exponentialRampToValueAtTime(.001, start + length);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  });
}

function pearl() {
  const roll = Math.random();
  if (roll < .002) return "major";
  if (roll < .01) return "minor";
  if (roll < .04) return "mini";
  if (roll < .09) return 5;
  if (roll < .22) return 3;
  if (roll < .45) return 2;
  return 1;
}

function draw() {
  let roll = Math.random() * 100;
  for (const symbol of symbols) {
    roll -= symbol.weight;
    if (roll < 0) return symbol.name;
  }
  return pearl();
}

function isPearl(symbol) {
  return typeof symbol === "number" || Object.hasOwn(jackpots, symbol);
}

function lineWins(result, bet) {
  const wins = [];
  for (const line of lines) {
    let best = 0;
    let cells;
    for (const { name, pays } of symbols) {
      let count = 0;
      for (const index of line) {
        if (result[index] !== name && result[index] !== "Wild") break;
        count++;
      }
      if (count >= 3 && pays[count - 3] > best) {
        best = pays[count - 3];
        cells = line.slice(0, count);
      }
    }
    if (best) wins.push({ cells, value: best * bet / 10 });
  }
  return wins;
}

function pearlWin(result, bet) {
  const pearls = result.filter(isPearl);
  const grand = pearls.length === 15 ? jackpots.grand : 0;
  return bet * pearls.reduce((sum, item) => sum + (jackpots[item] ?? item), grand);
}

function createArt() {
  const defs = $("svg defs");
  for (const { name, colors } of symbols) {
    if (!colors) continue;
    defs.insertAdjacentHTML("beforeend", `
      <linearGradient id="fill${name}" x2="0" y2="1">
        <stop stop-color="white"/><stop offset=".14" stop-color="${colors[0]}"/>
        <stop offset=".48" stop-color="${colors[1]}"/><stop offset=".51" stop-color="${colors[2]}"/>
        <stop offset=".87" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[0]}"/>
      </linearGradient>
      <text id="letter${name}" x="90" y="141" font-size="173" font-family="Georgia,serif"
        font-weight="bold" text-anchor="middle" stroke-linejoin="round">${name}</text>
      <symbol id="${name}" viewBox="0 0 180 180">
        <use href="#letter${name}" y="4" stroke="#56200d" stroke-width="14"/>
        <use href="#letter${name}" stroke="url(#metal)" stroke-width="9" paint-order="stroke" fill="url(#fill${name})"/>
        <use href="#letter${name}" stroke="#fff9bf" stroke-width="2" fill="none"/>
      </symbol>`);
  }
  for (let i = 0; i < 70; i++) {
    const mote = document.createElement("i");
    mote.style.left = `${Math.random() * 100}%`;
    mote.style.width = `${1 + Math.random() * 3}px`;
    mote.style.animationDuration = `${5 + Math.random() * 14}s`;
    mote.style.animationDelay = `${-Math.random() * 18}s`;
    $("#embers").append(mote);
  }
}

function art(symbol) {
  if (symbol === null) return "";
  if (isPearl(symbol)) {
    const tier = typeof symbol === "string";
    const label = tier ? symbol.toUpperCase() : format(symbol * bets[betIndex]);
    return `<span class="pearl ${tier ? `tier ${symbol}` : ""}">${label}</span>`;
  }
  if (symbol === "Wild") return '<img src="dragon.svg" alt=""><span>WILD</span>';
  if (symbol === "Lantern") return '<img src="lantern.svg" alt="">';
  return `<svg><use href="#${symbol.length === 1 ? symbol : symbol.toLowerCase()}"/></svg>`;
}

function cell(symbol, held = false) {
  return `<div class="cell${held ? " locked" : ""}"><div class="symbol${symbol === "Wild" ? " wild" : ""}">${art(symbol)}</div></div>`;
}

function renderBoard() {
  reels.innerHTML = "";
  for (let column = 0; column < 5; column++) {
    const items = board.slice(3 * column, 3 * column + 3);
    const content = items.map(s => cell(s, respins && isPearl(s))).join("");
    reels.insertAdjacentHTML("beforeend", `<div class="reel">${content}</div>`);
  }
  reels.setAttribute("aria-label", board.map(s => {
    if (isPearl(s)) return `Pearl ${jackpots[s] ? s : s * bets[betIndex]}`;
    return s ?? "Empty";
  }).join(", "));
}

function renderBet() {
  const bet = bets[betIndex];
  $("#stake b").textContent = format(bet);
  for (const [name, multiplier] of Object.entries(jackpots)) {
    $(`#meters .${name} b`).textContent = format(bet * multiplier);
  }
  $("tbody").innerHTML = symbols.map(({ name, pays }) =>
    `<tr><th>${name}</th>${pays.map(n => `<td>${format(n * bet / 10)}</td>`).join("")}</tr>`
  ).join("");
}

function update(message) {
  $("#balance b").textContent = format(credits);
  $("#win b").textContent = format(win);
  $("#down").disabled = rolling || respins > 0 || betIndex === 0;
  $("#up").disabled = rolling || respins > 0 || betIndex === bets.length - 1 || bets[betIndex + 1] > credits;
  let action = "Spin";
  if (rolling) action = "Stop";
  else if (respins) action = "Respin";
  else if (credits < bets[0]) {
    action = "Restart";
    message = "Out of credits  \u2022  Start a new game";
  } else if (credits < bets[betIndex]) {
    message = "Lower your bet to keep playing";
  }
  spinButton.textContent = action;
  spinButton.disabled = !rolling && !respins && credits >= bets[0] && credits < bets[betIndex];
  $("#message").textContent = message;
}

function showLines(wins) {
  const cells = reels.querySelectorAll(".cell");
  for (const { cells: path } of wins) {
    for (const index of path) cells[index].classList.add("hit");
    $("#lines").insertAdjacentHTML("beforeend", `<polyline points="${points(path)}"/>`);
  }
}

function points(path) {
  return path.map((index, col) => `${col * 100 + 50},${index % 3 * 100 + 50}`).join(" ");
}

function celebrate(title, value) {
  const banner = $("#celebrate");
  banner.innerHTML = `${title}<br>${format(value)}`;
  for (let i = 0; i < 32; i++) {
    banner.insertAdjacentHTML("beforeend", `<i style="left:${Math.random() * 98}%;animation-delay:${Math.random()}s"></i>`);
  }
  banner.hidden = false;
  celebrationTimer = setTimeout(() => { banner.hidden = true; }, 2500);
  chime([392, 494, 587, 784, 988, 1175, 1568], .75);
}

function clearResult() {
  clearTimeout(celebrationTimer);
  $("#celebrate").hidden = true;
  $("#lines").replaceChildren();
  $("#machine").classList.remove("bonus");
}

function settle(result) {
  const bet = bets[betIndex];
  const count = result.filter(isPearl).length;
  let message;
  if (respins) {
    respins = count > board.filter(isPearl).length ? 3 : respins - 1;
  } else {
    const wins = lineWins(result, bet);
    win = wins.reduce((sum, hit) => sum + hit.value, 0);
    credits += win;
    if (count >= 6) respins = 3;
    else {
      board = result;
      renderBoard();
      showLines(wins);
      if (win >= 10 * bet) celebrate("Big Win", win);
      else if (win) chime([659, 784, 988], .48);
      message = win ? `${wins.length} winning line${wins.length === 1 ? "" : "s"}  \u2022  ${format(win)} credits`
        : `${count} of 6 pearls  \u2022  Collect 6 in one spin for respins`;
      update(message);
      return;
    }
  }

  board = result.map(s => isPearl(s) ? s : null);
  $("#machine").classList.add("bonus");
  if (count === 15) respins = 0;
  renderBoard();
  const prize = pearlWin(board, bet);
  if (respins) {
    message = `Locked: ${format(prize)}  \u2022  ${respins} free respin${respins === 1 ? "" : "s"} left`;
    if (respins === 3) chime([523, 659, 784, 1047, 1319], .55);
  } else {
    credits += prize;
    win += prize;
    message = `${count === 15 ? "Grand jackpot" : "Dragon Pearls"}  \u2022  ${format(prize)} credits`;
    celebrate(count === 15 ? "Grand" : "Pearl Win", prize);
  }
  update(message);
}

function animateReels(result) {
  animations = [];
  if (reducedMotion.matches) return;
  [...reels.children].forEach((reel, col) => {
    const start = col * 3;
    const old = board.slice(start, start + 3);
    if (respins && old.every(isPearl)) return;
    const strip = document.createElement("div");
    strip.className = "strip";
    strip.setAttribute("aria-hidden", "true");
    const passing = Array.from({ length: 5 + col * 2 }, () => respins ? pearl() : draw());
    const items = [...result.slice(start, start + 3), ...passing, ...old];
    strip.innerHTML = items.map(s => cell(s)).join("");
    reel.querySelectorAll(".cell").forEach((item, row) => {
      if (!respins || !isPearl(old[row])) item.style.visibility = "hidden";
    });
    reel.append(strip);
    const animation = strip.animate([
      { transform: `translateY(-${(items.length - 3) * 100 / 3}%)`, easing: "cubic-bezier(.29,.11,.55,1)" },
      { transform: "translateY(3%)", offset: .91 },
      { transform: "translateY(0)" }
    ], { duration: 670 + col * 178, fill: "both" });
    animation.onfinish = () => chime([196 + 49 * col], .12);
    animations.push(animation);
  });
}

async function spin() {
  if (rolling) {
    for (const animation of animations) animation.finish();
    return;
  }
  if (!respins && credits < bets[0]) {
    location.reload();
    return;
  }
  if (!respins) {
    if (credits < bets[betIndex]) return;
    clearResult();
    credits -= bets[betIndex];
    win = 0;
  }
  rolling = true;
  update(respins ? "Each new pearl restores 3 respins" : "Spinning\u2026");
  chime([196, 294, 392], .2, .045);
  const result = board.map(s => {
    if (!respins) return draw();
    if (isPearl(s)) return s;
    return Math.random() < .08 ? pearl() : null;
  });
  animateReels(result);
  await Promise.all(animations.map(animation => animation.finished));
  rolling = false;
  settle(result);
}

function changeBet(step) {
  betIndex += step;
  chime([step > 0 ? 784 : 523], .16);
  renderBet();
  update("20 lines  \u2022  6 pearls trigger free respins");
}

$("#start").onclick = () => {
  $("#intro").hidden = true;
  $("#machine").hidden = false;
  document.body.classList.add("playing");
  renderBoard();
  update("20 lines  \u2022  6 pearls trigger free respins");
  chime([392, 523, 587, 659, 784, 1047], .67);
};
$("#up").onclick = () => changeBet(1);
$("#down").onclick = () => changeBet(-1);
spinButton.onclick = spin;
$("#info").onclick = () => help.showModal();
$("#sound").onclick = () => {
  sound = !sound;
  $("#sound").setAttribute("aria-pressed", String(sound));
  if (!sound && audio) audio.suspend();
  if (sound) chime([659, 988]);
};
document.addEventListener("keydown", event => {
  if (help.open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) ($("#intro").hidden ? spinButton : $("#start")).click();
  } else if (event.key.toLowerCase() === "m" && !event.repeat) $("#sound").click();
});
createArt();
renderBet();
$("#patterns").innerHTML = lines.map(line =>
  `<svg viewBox="0 0 500 300"><polyline points="${points(line)}" stroke-width="16"/></svg>`
).join("");
