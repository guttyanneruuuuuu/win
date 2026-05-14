// Orbit Clash - メインエントリ
import * as THREE from 'three';
import { Game } from './game.js';
import { audio } from './audio.js';

const $ = (id) => document.getElementById(id);

const state = {
  mode: '1v1',
  playerName: 'YOU',
  game: null,
  muted: false,
};

// --- メニューUI ---
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    state.mode = btn.dataset.mode;
    audio.unlock();
    audio.click();
  });
});

// 保存された名前/サウンド設定
try {
  const saved = localStorage.getItem('orbitclash_name');
  if (saved) $('playerName').value = saved;
  const m = localStorage.getItem('orbitclash_muted');
  if (m === '1') { state.muted = true; audio.setMuted(true); }
} catch(e){}

$('startBtn').addEventListener('click', () => {
  audio.unlock();
  audio.click();
  const nm = $('playerName').value.trim() || 'YOU';
  state.playerName = nm.slice(0, 10);
  try { localStorage.setItem('orbitclash_name', state.playerName); } catch(e){}
  startGame();
});

$('rematchBtn').addEventListener('click', () => {
  audio.click();
  $('result').classList.remove('visible');
  startGame();
});

$('menuBtn').addEventListener('click', () => {
  audio.click();
  $('result').classList.remove('visible');
  $('game').classList.remove('visible');
  $('menu').classList.add('visible');
  if (state.game) {
    state.game.dispose();
    state.game = null;
  }
});

// サウンドトグル
$('soundToggle').addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  $('soundToggle').classList.toggle('muted', state.muted);
  try { localStorage.setItem('orbitclash_muted', state.muted ? '1' : '0'); } catch(e){}
  if (!state.muted) audio.click();
});
if (state.muted) $('soundToggle').classList.add('muted');

// ポーズ
$('pauseBtn').addEventListener('click', () => {
  if (!state.game || state.game.ended) return;
  state.game.running = false;
  $('pause').classList.add('visible');
  audio.click();
});
$('resumeBtn').addEventListener('click', () => {
  if (!state.game) return;
  $('pause').classList.remove('visible');
  state.game._lastTime = performance.now();
  state.game.running = true;
  audio.click();
});
$('quitBtn').addEventListener('click', () => {
  audio.click();
  $('pause').classList.remove('visible');
  $('game').classList.remove('visible');
  $('menu').classList.add('visible');
  if (state.game) {
    state.game.dispose();
    state.game = null;
  }
});

function startGame() {
  $('menu').classList.remove('visible');
  $('game').classList.add('visible');
  $('pause').classList.remove('visible');
  if (state.game) state.game.dispose();
  state.game = new Game({
    mode: state.mode,
    playerName: state.playerName,
    onEnd: showResult,
  });
  state.game.start();
}

function showResult(result) {
  const r = $('result');
  const title = $('resultTitle');
  const scores = $('resultScores');
  title.classList.remove('lose', 'draw');
  if (result.outcome === 'win') { title.textContent = 'VICTORY'; }
  else if (result.outcome === 'lose') { title.textContent = 'DEFEAT'; title.classList.add('lose'); }
  else { title.textContent = 'DRAW'; title.classList.add('draw'); }

  scores.innerHTML = '';
  result.scoreboard.forEach(row => {
    const div = document.createElement('div');
    div.className = 'score-row' + (row.team ? ' team' : '');
    div.innerHTML = `<span class="nm"><span class="dot" style="background:${row.color}"></span>${row.name}</span><span class="sc">${row.score}</span>`;
    scores.appendChild(div);
  });
  r.classList.add('visible');
}

// ページ離脱・タブ非アクティブで自動ポーズ
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.game && state.game.running && !state.game.ended) {
    state.game.running = false;
    $('pause').classList.add('visible');
  }
});
