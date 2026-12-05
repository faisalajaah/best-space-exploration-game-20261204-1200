// render.js — everything the player sees, drawn on one canvas:
// the starfield and nebulae, the star and its orbiting worlds, the ship,
// and the HUD: resource bar, discovery log, prompts and overlays.
// The whole system is drawn in world space through one transform.

import { orbitPos, stationPos, surveyPercent } from './world.js';

// The view: world (0,0) is the star, mapped onto the 1280x720 canvas.
export const VIEW = { cx: 478, cy: 392, scale: 0.52 };

const W = 1280;
const H = 720;

function w2s(x, y) {
  return { x: VIEW.cx + x * VIEW.scale, y: VIEW.cy + y * VIEW.scale };
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight || '400'} ${size}px "Courier New", monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

// Wrap one log line into as many lines as fit in `width` at `size`.
function wrapText(ctx, str, size, width) {
  ctx.font = `400 ${size}px "Courier New", monospace`;
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > width && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function render(ctx, game) {
  const world = game.world;
  const t = game.time;
  const ship = game.ship;

  // --- deep space ---
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#04060d');
  bg.addColorStop(0.6, '#070b18');
  bg.addColorStop(1, '#0a0f22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Nebulae, soft and slow.
  for (const n of world.nebulae) {
    const p = w2s(n.x, n.y);
    const r = n.r * VIEW.scale;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, n.hue + '55');
    g.addColorStop(1, n.hue + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Starfield with a gentle twinkle.
  for (const s of world.stars) {
    const p = w2s(s.x, s.y);
    const a = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(game.anim * 1.4 + s.tw));
    ctx.fillStyle = `rgba(220, 230, 255, ${a.toFixed(3)})`;
    ctx.fillRect(p.x, p.y, s.r, s.r);
  }

  // Orbit rings.
  ctx.strokeStyle = 'rgba(160, 190, 255, 0.10)';
  ctx.lineWidth = 1;
  for (const p of world.planets) {
    const c = w2s(0, 0);
    ctx.beginPath();
    ctx.arc(c.x, c.y, p.orbit * VIEW.scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --- the star ---
  const star = w2s(0, 0);
  const sg = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, 90);
  sg.addColorStop(0, 'rgba(255, 244, 200, 0.95)');
  sg.addColorStop(0.25, 'rgba(255, 196, 90, 0.55)');
  sg.addColorStop(1, 'rgba(255, 160, 40, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(star.x, star.y, 90, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, world.star.radius * VIEW.scale);
  core.addColorStop(0, '#fff8dc');
  core.addColorStop(0.7, '#ffd76a');
  core.addColorStop(1, '#ff9a2e');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(star.x, star.y, world.star.radius * VIEW.scale, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'KESTREL', star.x, star.y + world.star.radius * VIEW.scale + 16, 11, '#ffd76a', 'center', '700');

  drawComet(ctx, game);
  for (const a of world.anomalies) drawAnomaly(ctx, game, a);
  for (const p of world.planets) drawPlanet(ctx, game, p);
  drawStation(ctx, game);

  // --- nav line and ship ---
  if (ship.navTarget && game.state === 'playing') {
    const s = w2s(ship.x, ship.y);
    const tp = w2s(ship.navTarget.x, ship.navTarget.y);
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tp.x, tp.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 7, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, ship.navTarget.label.toUpperCase(), tp.x, tp.y - 12, 10, '#78dcff', 'center', '700');
  }
  drawShip(ctx, game);

  // --- scan progress ring ---
  if (game.scan) {
    const target = game.scan.target;
    const pos = orbitPos(target, t);
    const p = w2s(pos.x, pos.y);
    const r = (target.radius + 16) * VIEW.scale + 6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    const frac = game.scan.t / game.scan.total;
    ctx.strokeStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    const label = game.scan.kind === 'harvest' ? 'MINING' : 'SCANNING';
    // A fixed banner under the HUD: it can never collide with a planet label.
    const scanText = `${label} ${target.name.toUpperCase()} ${Math.floor(frac * 100)}%`;
    ctx.font = '700 13px "Courier New", monospace';
    const sw = ctx.measureText(scanText).width + 28;
    ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.6)';
    ctx.beginPath();
    ctx.roundRect(640 - sw / 2, 64, sw, 28, 6);
    ctx.fill();
    ctx.stroke();
    text(ctx, scanText, 640, 83, 13, '#ffd76a', 'center', '700');
  }

  drawHud(ctx, game);
  drawLogPanel(ctx, game);
  drawPrompts(ctx, game);

  if (game.state === 'title') drawTitle(ctx, game);
  if (game.state === 'paused') drawPaused(ctx);
  if (game.state === 'won') drawWon(ctx, game);
}

function drawPlanet(ctx, game, planet) {
  const pos = orbitPos(planet, game.time);
  const p = w2s(pos.x, pos.y);
  const r = Math.max(4, planet.radius * VIEW.scale);
  // Light comes from the star: the lit side faces the centre.
  const la = Math.atan2(-pos.y, -pos.x);
  const lx = Math.cos(la) * r * 0.35;
  const ly = Math.sin(la) * r * 0.35;
  const g = ctx.createRadialGradient(p.x + lx, p.y + ly, r * 0.1, p.x, p.y, r * 1.15);
  g.addColorStop(0, planet.color);
  g.addColorStop(0.75, planet.color);
  g.addColorStop(1, planet.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Atmosphere glow.
  ctx.strokeStyle = planet.glow + '66';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 2.5, 0, Math.PI * 2);
  ctx.stroke();
  // Ostrum's ring.
  if (planet.name === 'Ostrum') {
    ctx.strokeStyle = 'rgba(220, 200, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.9, r * 0.55, -0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Surface shading: a darker crescent on the far side.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.arc(p.x - lx * 0.8, p.y - ly * 0.8, r * 0.85, 0, Math.PI * 2);
  ctx.fill();
  // Label.
  text(ctx, planet.name.toUpperCase(), p.x, p.y - r - 16, 12, '#e8eefc', 'center', '700');
  if (planet.scanned) {
    text(ctx, 'CHARTED ✓', p.x, p.y - r - 4, 9, '#7ee2a0', 'center', '700');
  } else {
    text(ctx, planet.kind.toUpperCase(), p.x, p.y - r - 4, 9, 'rgba(200, 210, 235, 0.75)', 'center');
  }
}

function drawAnomaly(ctx, game, anomaly) {
  const pos = orbitPos(anomaly, game.time);
  const p = w2s(pos.x, pos.y);
  const pulse = 1 + 0.18 * Math.sin(game.anim * 2.4);
  const r = anomaly.radius * VIEW.scale * pulse;
  // Pulsing diamond marker.
  ctx.strokeStyle = anomaly.scanned ? 'rgba(126, 226, 160, 0.9)' : 'rgba(255, 215, 106, 0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - r - 4);
  ctx.lineTo(p.x + r + 4, p.y);
  ctx.lineTo(p.x, p.y + r + 4);
  ctx.lineTo(p.x - r - 4, p.y);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = anomaly.scanned ? 'rgba(126, 226, 160, 0.25)' : 'rgba(255, 215, 106, 0.3)';
  ctx.fill();
  text(ctx, anomaly.name.toUpperCase(), p.x, p.y - r - 12, 10, anomaly.scanned ? '#7ee2a0' : '#ffd76a', 'center', '700');
  text(ctx, anomaly.scanned ? 'CHARTED ✓' : anomaly.kind.toUpperCase(), p.x, p.y + r + 16, 9, 'rgba(200, 210, 235, 0.75)', 'center');
}

function drawComet(ctx, game) {
  const pos = orbitPos(game.world.comet, game.time);
  const p = w2s(pos.x, pos.y);
  const tail = { x: pos.x - Math.cos(game.anim * 0.1) * 30, y: pos.y - Math.sin(game.anim * 0.1) * 30 };
  const tp = w2s(tail.x, tail.y);
  const g = ctx.createLinearGradient(p.x, p.y, tp.x, tp.y);
  g.addColorStop(0, 'rgba(190, 225, 255, 0.9)');
  g.addColorStop(1, 'rgba(190, 225, 255, 0)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(tp.x, tp.y);
  ctx.stroke();
  ctx.fillStyle = '#dff1ff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'COMET ILYA', p.x, p.y - 10, 9, 'rgba(200, 220, 255, 0.8)', 'center');
}

function drawStation(ctx, game) {
  const pos = stationPos(game.world, game.time);
  const p = w2s(pos.x, pos.y);
  const r = game.world.station.radius * VIEW.scale;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(game.anim * 0.25);
  ctx.strokeStyle = '#9fb8d8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c8d8ea';
  ctx.fillRect(-r - 9, -2, 5, 4);
  ctx.fillRect(r + 4, -2, 5, 4);
  ctx.restore();
  ctx.fillStyle = '#e8f0fa';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a6ea8';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'WAYFARER STATION', p.x, p.y - r - 12, 10, '#c8d8ea', 'center', '700');
  text(ctx, 'DOCK · REFUEL · SELL', p.x, p.y + r + 14, 9, 'rgba(200, 210, 235, 0.75)', 'center');
}

function drawShip(ctx, game) {
  const ship = game.ship;
  const p = w2s(ship.x, ship.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 8 + Math.random() * 7;
    const fg = ctx.createLinearGradient(-10, 0, -10 - flick - 8, 0);
    fg.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    fg.addColorStop(0.5, 'rgba(255, 140, 50, 0.8)');
    fg.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-9, 4.5);
    ctx.lineTo(-10 - flick - 8, 0);
    ctx.lineTo(-9, -4.5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a slim survey dart, pale against the dark.
  const hg = ctx.createLinearGradient(0, -8, 0, 8);
  hg.addColorStop(0, '#f2f6ff');
  hg.addColorStop(0.5, '#aebfd8');
  hg.addColorStop(1, '#5d748f');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-7, 8);
  ctx.lineTo(-11, 4);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-11, -4);
  ctx.lineTo(-7, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 248, 255, 0.9)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#2ec8ff';
  ctx.beginPath();
  ctx.arc(5, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Name the ship, unless it is sitting on top of a planet's own label.
  const nearBody = game.world.planets.some((pl) => {
    const pos = orbitPos(pl, game.time);
    return Math.hypot(ship.x - pos.x, ship.y - pos.y) < 80;
  });
  if (!nearBody) text(ctx, 'SSV WAYFINDER', p.x, p.y + 26, 10, '#e8eefc', 'center', '700');
}

function drawHud(ctx, game) {
  const s = game.stores;
  const pct = surveyPercent(game.world);
  ctx.fillStyle = 'rgba(5, 10, 22, 0.88)';
  ctx.fillRect(0, 0, W, 52);
  ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 52);
  ctx.lineTo(W, 52);
  ctx.stroke();

  text(ctx, 'STARFALL SURVEY', 16, 22, 17, '#ffd76a', 'left', '700');
  text(ctx, 'KESTREL REACH', 16, 40, 10, 'rgba(200, 210, 235, 0.8)', 'left');

  let x = 250;
  const chip = (label, value, color, barFrac) => {
    text(ctx, label, x, 20, 10, 'rgba(200, 210, 235, 0.8)', 'left', '700');
    text(ctx, value, x, 40, 16, color, 'left', '700');
    if (barFrac !== undefined) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(x + 62, 30, 70, 8);
      ctx.fillStyle = color;
      ctx.fillRect(x + 62, 30, 70 * Math.max(0, Math.min(1, barFrac)), 8);
    }
    x += barFrac !== undefined ? 168 : 108;
  };
  const fuelColor = s.fuel > 25 ? '#7ee2a0' : '#ff7a5c';
  chip('FUEL', String(Math.floor(s.fuel)), fuelColor, s.fuel / 100);
  chip('ALLOYS', String(s.alloys), '#e8c07a');
  chip('DATA', String(s.data), '#7cc0ff');
  chip('CREDITS', `${s.credits} cr`, '#ffd76a');
  chip('SURVEY', `${pct}%`, pct >= 100 ? '#7ee2a0' : '#e8eefc');
  chip('TIME', game.clock(), '#e8eefc');
}

function drawLogPanel(ctx, game) {
  const x0 = 968;
  const y0 = 64;
  const w = 296;
  const h = 576;
  ctx.fillStyle = 'rgba(5, 10, 22, 0.78)';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = 'rgba(120, 160, 220, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  text(ctx, 'DISCOVERY LOG', x0 + 12, y0 + 22, 12, '#ffd76a', 'left', '700');
  text(ctx, `${game.log.length} ENTRIES`, x0 + w - 12, y0 + 22, 10, 'rgba(200, 210, 235, 0.7)', 'right');
  ctx.beginPath();
  ctx.moveTo(x0 + 12, y0 + 30);
  ctx.lineTo(x0 + w - 12, y0 + 30);
  ctx.strokeStyle = 'rgba(120, 160, 220, 0.25)';
  ctx.stroke();

  const entries = game.log.recent(30);
  // Lay out from the bottom up so the newest entry is always visible.
  let y = y0 + h - 14;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    const color = e.kind === 'find' ? '#ffd76a' : e.kind === 'warn' ? '#ff8a6a' : '#c9d4e8';
    const lines = wrapText(ctx, `${e.clock}  ${e.text}`, 11, w - 24);
    y -= lines.length * 14;
    if (y < y0 + 34) break;
    for (let j = 0; j < lines.length; j++) {
      text(ctx, lines[j], x0 + 12, y + j * 14 + 12, 11, color, 'left');
    }
    y -= 5;
  }
  if (entries.length === 0) {
    text(ctx, 'No discoveries yet.', x0 + 12, y0 + 56, 11, 'rgba(200, 210, 235, 0.6)', 'left');
    text(ctx, 'Fly to a planet and press E to scan.', x0 + 12, y0 + 74, 11, 'rgba(200, 210, 235, 0.6)', 'left');
  }
}

function drawPrompts(ctx, game) {
  // Controls, bottom left.
  text(ctx, 'W/↑ thrust · A/D steer · S brake · CLICK set course · E scan · F mine · R dock · H rescue · P pause · M sound', 16, 700, 11, 'rgba(200, 210, 235, 0.65)', 'left');
  if (game.state !== 'playing') return;

  const near = game.nearby();
  let prompt = null;
  if (game.scan) {
    prompt = null; // the progress ring speaks for itself
  } else if (near) {
    if (near.kind === 'station') prompt = 'R — DOCK AT WAYFARER STATION · refuel & sell cargo';
    else if (near.kind === 'comet') prompt = near.target.scanned ? 'Comet Ilya already charted.' : 'E — SCAN COMET ILYA';
    else if (near.target.scanned && near.kind === 'target' && near.target.harvestsLeft > 0) {
      prompt = `F — MINE ALLOYS · ${near.target.name} (${near.target.harvestsLeft} seam${near.target.harvestsLeft === 1 ? '' : 's'} left)`;
    } else if (!near.target.scanned) {
      prompt = `E — SCAN ${near.target.name.toUpperCase()} · ${near.target.kind}`;
    }
  } else if (game.stores.fuel <= 0) {
    prompt = 'FUEL EMPTY — H — CALL RESCUE TUG';
  }
  if (game.message && game.time < game.message.until && !prompt) prompt = game.message.text;
  else if (game.message && game.time < game.message.until && prompt) {
    // Show the banner above the prompt.
    text(ctx, game.message.text, 640, 78, 13, '#ffd76a', 'center', '700');
  }
  if (prompt) {
    ctx.font = '700 13px "Courier New", monospace';
    const pw = ctx.measureText(prompt).width + 28;
    ctx.fillStyle = 'rgba(5, 10, 22, 0.85)';
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.6)';
    ctx.beginPath();
    ctx.roundRect(640 - pw / 2, 648, pw, 30, 6);
    ctx.fill();
    ctx.stroke();
    text(ctx, prompt, 640, 668, 13, '#ffd76a', 'center', '700');
  } else if (game.message && game.time < game.message.until) {
    text(ctx, game.message.text, 640, 78, 13, '#ffd76a', 'center', '700');
  }
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.72)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'STARFALL SURVEY', 640, 190, 52, '#ffd76a', 'center', '700');
  text(ctx, 'CHART THE KESTREL REACH', 640, 224, 16, '#e8eefc', 'center', '700');
  const lines = [
    'Pilot the survey ship SSV Wayfinder across a living star system.',
    'Scan 7 planets and 3 anomalies to chart the Reach — 100% survey wins.',
    'Fuel is life: thrusting burns it, and only Wayfarer Station refills it.',
    'Sell data and alloys at the station. Discoveries change where you fly next.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 268 + i * 22, 13, 'rgba(210, 220, 240, 0.9)', 'center'));
  text(ctx, 'W/↑ THRUST    A/D STEER    S BRAKE    CLICK SET COURSE', 640, 392, 13, '#7cc0ff', 'center', '700');
  text(ctx, 'E SCAN    F MINE ALLOYS    R DOCK    H RESCUE    P PAUSE', 640, 416, 13, '#7cc0ff', 'center', '700');
  const blink = 0.6 + 0.4 * Math.sin(game.anim * 3);
  text(ctx, 'PRESS ENTER TO LAUNCH', 640, 480, 20, `rgba(255, 215, 106, ${blink.toFixed(2)})`, 'center', '700');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', 640, 340, 36, '#e8eefc', 'center', '700');
  text(ctx, 'Press P to resume', 640, 376, 14, 'rgba(210, 220, 240, 0.85)', 'center');
}

function drawWon(ctx, game) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.66)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'SYSTEM FULLY CHARTED', 640, 250, 40, '#7ee2a0', 'center', '700');
  text(ctx, 'The Kestrel Reach is mapped — every planet, every anomaly.', 640, 288, 15, '#e8eefc', 'center');
  const s = game.stores;
  text(ctx, `SURVEY 100%   ·   DATA ${s.data}   ·   ALLOYS ${s.alloys}   ·   CREDITS ${s.credits} cr   ·   TIME ${game.clock()}`, 640, 330, 14, '#ffd76a', 'center', '700');
  text(ctx, 'Press R to keep exploring the Reach', 640, 380, 14, 'rgba(210, 220, 240, 0.85)', 'center');
}
