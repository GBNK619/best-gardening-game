/* Sunsprout Valley: a cosy garden sim. Vanilla canvas, no libraries, no
   network, no audio files. All state lives in one object; every action
   (plant, water, harvest, next day) is a plain function so the scripted
   screenshot staging calls the exact same code as a player's click. */
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280;
const H = 800;

const CROPS = {
  carrot:  { name: 'Carrot',  price: 5,  colour: '#e8722a', leaf: '#4d8f3a', seed: 8 },
  tomato:  { name: 'Tomato',  price: 8,  colour: '#d93b2b', leaf: '#3f7d33', seed: 6 },
  pumpkin: { name: 'Pumpkin', price: 15, colour: '#e8960f', leaf: '#4d8f3a', seed: 4 },
};
const CROP_ORDER = ['carrot', 'tomato', 'pumpkin'];
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const GOAL_COINS = 100;
const COLS = 6;
const ROWS = 4;
const BED_W = 150;
const BED_H = 96;
const BED_GAP = 16;
const GRID_X = (W - (COLS * BED_W + (COLS - 1) * BED_GAP)) / 2;
const GRID_Y = 104;

const state = {
  day: 1,
  season: 0,
  coins: 0,
  seeds: { carrot: 8, tomato: 6, pumpkin: 4 },
  harvest: { carrot: 0, tomato: 0, pumpkin: 0 },
  beds: [],
  tool: 'plant',
  selectedSeed: 'carrot',
  goalReached: false,
  mouse: { x: -1, y: -1, inside: false },
  cursorBed: -1,
  message: '',
  messageUntil: 0,
};
for (let i = 0; i < COLS * ROWS; i++) state.beds.push({ crop: null, stage: 0, watered: false });

/* ---------- sound: tiny WebAudio plucks, built on first gesture only ---------- */
let audioCtx = null;
function ensureAudio() {
  if (audioCtx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  } catch (e) { audioCtx = null; }
}
function pluck(freq, dur, type) {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is decoration; never break the game */ }
}

/* ---------- actions: the same functions serve clicks, keys and staging ---------- */
function bedAt(x, y) {
  for (let i = 0; i < state.beds.length; i++) {
    const bx = GRID_X + (i % COLS) * (BED_W + BED_GAP);
    const by = GRID_Y + Math.floor(i / COLS) * (BED_H + BED_GAP);
    if (x >= bx && x < bx + BED_W && y >= by && y < by + BED_H) return i;
  }
  return -1;
}
function plantAt(i) {
  const bed = state.beds[i];
  if (!bed || bed.crop) return false;
  if (state.seeds[state.selectedSeed] <= 0) {
    say('No ' + CROPS[state.selectedSeed].name + ' seeds left. A new season brings more.');
    return false;
  }
  bed.crop = state.selectedSeed;
  bed.stage = 1;
  bed.watered = false;
  state.seeds[state.selectedSeed]--;
  pluck(520, 0.12, 'triangle');
  return true;
}
function waterAt(i) {
  const bed = state.beds[i];
  if (!bed || !bed.crop || bed.stage >= 3) return false;
  if (bed.watered) return false;
  bed.watered = true;
  pluck(340, 0.18, 'sine');
  return true;
}
function harvestAt(i) {
  const bed = state.beds[i];
  if (!bed || !bed.crop || bed.stage !== 3) return false;
  state.harvest[bed.crop]++;
  state.coins += CROPS[bed.crop].price;
  bed.crop = null;
  bed.stage = 0;
  bed.watered = false;
  pluck(660, 0.1, 'triangle');
  setTimeout(function () { pluck(880, 0.14, 'triangle'); }, 90);
  if (state.coins >= GOAL_COINS && !state.goalReached) {
    state.goalReached = true;
    say('Season complete! You earned ' + GOAL_COINS + ' coins. Keep gardening if you like.');
  }
  return true;
}
function nextDay() {
  for (const bed of state.beds) {
    if (bed.crop && bed.watered && bed.stage < 3) bed.stage++;
    bed.watered = false;
  }
  state.day++;
  if (state.day > 7) {
    state.day = 1;
    state.season = (state.season + 1) % SEASONS.length;
    for (const key of CROP_ORDER) state.seeds[key] += 4;
    say('A new season begins: ' + SEASONS[state.season] + '. Fresh seeds arrived.');
  }
  pluck(440, 0.12, 'sine');
}
function restart() {
  state.day = 1;
  state.season = 0;
  state.coins = 0;
  state.goalReached = false;
  for (const key of CROP_ORDER) {
    state.seeds[key] = CROPS[key].seed;
    state.harvest[key] = 0;
  }
  for (const bed of state.beds) { bed.crop = null; bed.stage = 0; bed.watered = false; }
  say('A fresh garden. Day 1 of Spring.');
}
function say(text) {
  state.message = text;
  state.messageUntil = Date.now() + 4000;
  if (statusEl) statusEl.textContent = text;
}
function applyTool(i) {
  if (i < 0) return;
  if (state.tool === 'plant') plantAt(i);
  else if (state.tool === 'water') waterAt(i);
  else harvestAt(i);
}

/* ---------- drawing ---------- */
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawCrop(cx, cy, type, stage, t, showReady) {
  const crop = CROPS[type];
  const bob = stage === 3 ? Math.sin(t / 300 + cx) * 2 : 0;
  ctx.save();
  ctx.translate(cx, cy + bob);
  if (stage === 1) {
    ctx.strokeStyle = crop.leaf;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 6); ctx.quadraticCurveTo(-8, -8, -12, -14);
    ctx.moveTo(0, 6); ctx.quadraticCurveTo(8, -8, 12, -14);
    ctx.stroke();
  } else if (stage === 2) {
    ctx.fillStyle = crop.leaf;
    ctx.beginPath(); ctx.ellipse(-10, -4, 12, 7, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, -4, 12, 7, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -12, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    if (type === 'carrot') {
      ctx.fillStyle = crop.colour;
      ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(11, -6); ctx.lineTo(0, 20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = crop.leaf;
      ctx.beginPath(); ctx.ellipse(-6, -10, 7, 5, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(6, -10, 7, 5, 0.6, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'tomato') {
      ctx.fillStyle = crop.leaf;
      ctx.beginPath(); ctx.ellipse(0, -8, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = crop.colour;
      ctx.beginPath(); ctx.arc(-9, 4, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9, 4, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 10, 9, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = crop.colour;
      ctx.beginPath(); ctx.ellipse(0, 4, 20, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b96a00';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-10, 4, -8, 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -8); ctx.quadraticCurveTo(10, 4, 8, 16); ctx.stroke();
      ctx.strokeStyle = crop.leaf;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(2, -18, 8, -20); ctx.stroke();
    }
    if (showReady !== false) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('READY', 0, 34);
    }
  }
  ctx.restore();
}
function drawWateringCan(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#5b8bc0';
  roundRect(-16, -8, 26, 18, 5);
  ctx.fill();
  ctx.strokeStyle = '#5b8bc0';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(10, -2); ctx.lineTo(26, -12); ctx.stroke();
  ctx.fillStyle = '#7fb3e8';
  ctx.beginPath(); ctx.arc(28, -13, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3f6d9e';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-20, 1, 8, Math.PI * 0.4, Math.PI * 1.6); ctx.stroke();
  ctx.restore();
}
function drawBed(i, t) {
  const bed = state.beds[i];
  const bx = GRID_X + (i % COLS) * (BED_W + BED_GAP);
  const by = GRID_Y + Math.floor(i / COLS) * (BED_H + BED_GAP);
  ctx.fillStyle = bed.watered ? '#5a3d24' : '#7a5233';
  roundRect(bx, by, BED_W, BED_H, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 2;
  for (let r = 1; r < 3; r++) {
    ctx.beginPath();
    ctx.moveTo(bx + 8, by + r * (BED_H / 3));
    ctx.lineTo(bx + BED_W - 8, by + r * (BED_H / 3));
    ctx.stroke();
  }
  if (bed.watered) {
    ctx.fillStyle = '#7fb3e8';
    for (let d = 0; d < 4; d++) {
      ctx.beginPath();
      ctx.arc(bx + 20 + d * 36, by + 14, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (bed.crop) drawCrop(bx + BED_W / 2, by + BED_H / 2 + 6, bed.crop, bed.stage, t);
  const hovered = state.cursorBed === i || (state.mouse.inside && bedAt(state.mouse.x, state.mouse.y) === i);
  if (hovered) {
    ctx.strokeStyle = '#b7791f';
    ctx.lineWidth = 3;
    roundRect(bx - 2, by - 2, BED_W + 4, BED_H + 4, 12);
    ctx.stroke();
  }
}
function drawHUD(t) {
  ctx.fillStyle = '#fff8e6';
  ctx.fillRect(0, 0, W, 72);
  ctx.fillStyle = '#e8d5a8';
  ctx.fillRect(0, 72, W, 4);
  ctx.fillStyle = '#5a4632';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNSPROUT VALLEY', 28, 38);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8a6d1f';
  ctx.beginPath(); ctx.arc(W / 2 - 62, 36, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath(); ctx.arc(W / 2 - 62, 36, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a4632';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(state.coins + ' coins', W / 2 + 8, 38);
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(SEASONS[state.season] + '  ·  Day ' + state.day + ' of 7', W - 28, 26);
  for (let d = 0; d < 7; d++) {
    const dx = W - 28 - (6 - d) * 26;
    ctx.fillStyle = d + 1 === state.day ? '#e8960f' : '#d9c9a3';
    ctx.beginPath(); ctx.arc(dx, 56, d + 1 === state.day ? 9 : 6, 0, Math.PI * 2); ctx.fill();
    if (d + 1 < state.day) {
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(dx - 4, 56); ctx.lineTo(dx + 4, 56); ctx.stroke();
    }
  }
}
function drawBottomBar() {
  ctx.fillStyle = '#fff8e6';
  ctx.fillRect(0, 560, W, 240);
  ctx.fillStyle = '#e8d5a8';
  ctx.fillRect(0, 560, W, 4);
  ctx.fillStyle = '#5a4632';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SEEDS  (keys 1-3)', 40, 592);
  ctx.fillText('HARVEST', 920, 592);
  CROP_ORDER.forEach(function (key, idx) {
    const x = 40 + idx * 150;
    const selected = state.selectedSeed === key;
    ctx.fillStyle = selected ? '#fdeecb' : '#f3e7c8';
    roundRect(x, 610, 136, 96, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#b7791f' : '#d9c9a3';
    ctx.lineWidth = selected ? 3 : 2;
    roundRect(x, 610, 136, 96, 10);
    ctx.stroke();
    drawCrop(x + 28, 656, key, 3, 0, false);
    ctx.fillStyle = '#5a4632';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(CROPS[key].name, x + 52, 640);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('x' + state.seeds[key], x + 52, 664);
    ctx.fillText(CROPS[key].price + ' coins', x + 52, 686);
  });
  const tools = [
    { id: 'plant', label: 'Plant (P)' },
    { id: 'water', label: 'Water (W)' },
    { id: 'harvest', label: 'Harvest (H)' },
  ];
  tools.forEach(function (tool, idx) {
    const x = 500 + idx * 128;
    const selected = state.tool === tool.id;
    ctx.fillStyle = selected ? '#e8960f' : '#f3e7c8';
    roundRect(x, 610, 116, 44, 22);
    ctx.fill();
    ctx.fillStyle = selected ? '#fff8e6' : '#5a4632';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tool.label, x + 58, 633);
  });
  ctx.fillStyle = '#5a4632';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Goal: ' + GOAL_COINS + ' coins', 500, 682);
  ctx.fillStyle = '#d9c9a3';
  roundRect(500, 694, 240, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#e8960f';
  roundRect(500, 694, 240 * Math.min(1, state.coins / GOAL_COINS), 12, 6);
  ctx.fill();
  ctx.fillStyle = '#e8960f';
  roundRect(500, 720, 240, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#fff8e6';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Next Day (Space)', 620, 741);
  CROP_ORDER.forEach(function (key, idx) {
    const x = 920 + idx * 110;
    ctx.fillStyle = '#f3e7c8';
    roundRect(x, 610, 98, 96, 10);
    ctx.fill();
    drawCrop(x + 49, 652, key, 3, 0, false);
    ctx.fillStyle = '#5a4632';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('x' + state.harvest[key], x + 49, 692);
  });
  ctx.fillStyle = '#8a7a5a';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Click a bed to plant, water or harvest. Space advances the day. R restarts.', W / 2, 784);
}
function draw(t) {
  ctx.fillStyle = '#f7ead0';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#c98f5f';
  ctx.fillRect(0, 560, W, 8);
  for (let i = 0; i < state.beds.length; i++) drawBed(i, t);
  drawHUD(t);
  drawBottomBar();
  if (state.goalReached) {
    ctx.fillStyle = 'rgba(90,70,50,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff8e6';
    roundRect(W / 2 - 260, H / 2 - 90, 520, 180, 16);
    ctx.fill();
    ctx.fillStyle = '#5a4632';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Season Complete!', W / 2, H / 2 - 34);
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('You earned ' + state.coins + ' coins. The valley thanks you.', W / 2, H / 2 + 8);
    ctx.fillText('Press R for a fresh garden, or keep playing.', W / 2, H / 2 + 40);
  } else if (state.message && Date.now() < state.messageUntil) {
    ctx.fillStyle = 'rgba(90,70,50,0.85)';
    const tw = ctx.measureText(state.message).width + 36;
    roundRect(W / 2 - tw / 2, 92, tw, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#fff8e6';
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, 111);
  }
  if (state.mouse.inside && state.tool === 'water') {
    drawWateringCan(state.mouse.x + 18, state.mouse.y - 6, 0.9);
  }
}
function frame(t) {
  draw(t || 0);
  requestAnimationFrame(frame);
}

/* ---------- input ---------- */
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}
canvas.addEventListener('pointermove', function (e) {
  const p = toCanvas(e);
  state.mouse.x = p.x;
  state.mouse.y = p.y;
  state.mouse.inside = true;
});
canvas.addEventListener('pointerleave', function () { state.mouse.inside = false; });
canvas.addEventListener('pointerdown', function (e) {
  ensureAudio();
  const p = toCanvas(e);
  const i = bedAt(p.x, p.y);
  if (i >= 0) { applyTool(i); return; }
  for (let s = 0; s < 3; s++) {
    const x = 40 + s * 150;
    if (p.x >= x && p.x < x + 136 && p.y >= 610 && p.y < 706) {
      state.selectedSeed = CROP_ORDER[s];
      state.tool = 'plant';
      pluck(520, 0.1, 'triangle');
      return;
    }
  }
  const tools = ['plant', 'water', 'harvest'];
  for (let s = 0; s < 3; s++) {
    const x = 500 + s * 128;
    if (p.x >= x && p.x < x + 116 && p.y >= 610 && p.y < 654) {
      state.tool = tools[s];
      pluck(440, 0.1, 'sine');
      return;
    }
  }
  if (p.x >= 500 && p.x < 740 && p.y >= 720 && p.y < 760) nextDay();
});
canvas.addEventListener('keydown', function (e) {
  ensureAudio();
  const k = e.key;
  if (k === '1' || k === '2' || k === '3') {
    state.selectedSeed = CROP_ORDER[Number(k) - 1];
    state.tool = 'plant';
  } else if (k === 'w' || k === 'W') state.tool = 'water';
  else if (k === 'h' || k === 'H') state.tool = 'harvest';
  else if (k === 'p' || k === 'P') state.tool = 'plant';
  else if (k === ' ') { e.preventDefault(); nextDay(); }
  else if (k === 'r' || k === 'R') restart();
  else if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault();
    if (state.cursorBed < 0) state.cursorBed = 0;
    else {
      const col = state.cursorBed % COLS;
      const row = Math.floor(state.cursorBed / COLS);
      if (k === 'ArrowRight') state.cursorBed = row * COLS + Math.min(COLS - 1, col + 1);
      if (k === 'ArrowLeft') state.cursorBed = row * COLS + Math.max(0, col - 1);
      if (k === 'ArrowDown') state.cursorBed = Math.min(COLS * ROWS - 1, state.cursorBed + COLS);
      if (k === 'ArrowUp') state.cursorBed = Math.max(0, state.cursorBed - COLS);
    }
  } else if (k === 'Enter') {
    if (state.cursorBed >= 0) applyTool(state.cursorBed);
  }
});

requestAnimationFrame(frame);
say('Welcome to Sunsprout Valley. Plant a seed, water it, harvest when ready.');

/* ---------- screenshot staging: deterministic play through the real actions ----------
   ?shot=cover|early|harvest|goal drives the game with the same plant/water/
   harvest/next-day functions a player's clicks call, so every screenshot is a
   real render of the game's own code at a chosen moment. */
(function stageShot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return;
  function waterAll() {
    for (let i = 0; i < state.beds.length; i++) waterAt(i);
  }
  function harvestAllReady() {
    for (let i = 0; i < state.beds.length; i++) harvestAt(i);
  }
  function plantRow(row, type) {
    state.selectedSeed = type;
    state.tool = 'plant';
    for (let c = 0; c < COLS; c++) plantAt(row * COLS + c);
  }
  if (shot === 'cover') {
    plantRow(0, 'carrot');
    waterAll();
    nextDay();
    plantRow(1, 'tomato');
    waterAll();
    nextDay();
    state.selectedSeed = 'pumpkin';
    state.tool = 'plant';
    plantAt(12);
    plantAt(13);
    waterAll();
    harvestAt(0);
    harvestAt(1);
    state.tool = 'water';
    state.mouse = { x: 391, y: 264, inside: true };
  } else if (shot === 'early') {
    state.selectedSeed = 'carrot';
    plantAt(0); plantAt(1); plantAt(2);
    waterAll();
  } else if (shot === 'harvest') {
    plantRow(0, 'carrot');
    plantRow(1, 'tomato');
    waterAll();
    nextDay();
    waterAll();
    nextDay();
    harvestAt(0); harvestAt(1); harvestAt(2); harvestAt(3);
    harvestAt(6); harvestAt(7);
  } else if (shot === 'goal') {
    let guard = 0;
    while (state.coins < GOAL_COINS && guard < 40) {
      guard++;
      for (let i = 0; i < state.beds.length; i++) {
        if (!state.beds[i].crop) {
          state.selectedSeed = state.seeds.pumpkin > 0 ? 'pumpkin' : state.seeds.tomato > 0 ? 'tomato' : 'carrot';
          plantAt(i);
        }
      }
      waterAll();
      nextDay();
      harvestAllReady();
    }
  }
  state.message = '';
  state.messageUntil = 0;
})();
