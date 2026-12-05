// main.js — boot and the frame loop. One canvas, one game, one input
// handler; a fixed-step update and a render every animation frame.

import { Game, applyShot } from './game.js';
import { Input } from './input.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = new Game();
const input = new Input(canvas);
input.onFirstGesture = () => game.sfx.unlock();

// A maker's screenshot preset: ?shot=start (title), ?shot=play,
// ?shot=end (late game). Plain loads always start at the title.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot === 'play' || shot === 'end') {
  applyShot(game, shot);
}

// Fit the 1280x720 canvas into the window, keeping its aspect.
function fit() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
window.addEventListener('resize', fit);
fit();

// A handle for automated play-testing; harmless in the shipped game.
window.__starfall = { game, input };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt, input);
  render(ctx, game);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
