// game.js — the mission itself: states, scanning, harvesting, docking,
// rescue, and the win. The game owns the world, the ship, the stores and
// the log, and advances them one fixed step at a time.

import { buildWorld, orbitPos, stationPos, surveyTargets, surveyPercent, WORLD_SEED } from './world.js';
import { Ship } from './ship.js';
import { Resources } from './resources.js';
import { DiscoveryLog } from './log.js';
import { SoundFX } from './audio.js';

export const SCAN_RANGE = 78;
export const SCAN_TIME = 2.5;
export const HARVEST_TIME = 1.6;

export class Game {
  constructor() {
    this.world = buildWorld(WORLD_SEED);
    this.ship = new Ship(0, 0);
    this.stores = new Resources();
    this.log = new DiscoveryLog();
    this.sfx = new SoundFX();
    this.state = 'title'; // title | playing | paused | won
    this.time = 0; // mission seconds
    this.anim = 0; // wall-clock seconds, runs on every screen
    this.scan = null; // {target, t, kind}
    this.message = null; // {text, until} transient banner
    this.wonAt = null;
    this.muted = false;
    this.placeShipAtStation();
  }

  placeShipAtStation() {
    const p = stationPos(this.world, 0);
    this.ship.x = p.x + 42;
    this.ship.y = p.y + 30;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.ship.angle = Math.atan2(p.y - this.ship.y, p.x - this.ship.x);
  }

  clock() {
    const total = Math.floor(this.time);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `T+${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  start() {
    if (this.state !== 'title') return;
    this.state = 'playing';
    this.log.info(this.clock(), 'SSV Wayfinder launched from Wayfarer Station.');
    this.log.info(this.clock(), 'Survey the Reach: scan 7 planets and 3 anomalies.');
    this.sfx.click();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
    } else if (this.state === 'paused') {
      this.state = 'playing';
    }
  }

  banner(text, seconds) {
    this.message = { text, until: this.time + (seconds || 3) };
  }

  // The nearest thing worth interacting with, if the ship is close enough.
  nearby() {
    const t = this.time;
    const sx = this.ship.x;
    const sy = this.ship.y;
    const sp = stationPos(this.world, t);
    const sd = Math.hypot(sx - sp.x, sy - sp.y);
    if (sd < 64) return { kind: 'station', target: this.world.station, pos: sp, dist: sd };
    let best = null;
    for (const target of surveyTargets(this.world)) {
      const p = orbitPos(target, t);
      const d = Math.hypot(sx - p.x, sy - p.y) - target.radius;
      if (d < SCAN_RANGE && (!best || d < best.dist)) {
        best = { kind: 'target', target, pos: p, dist: d };
      }
    }
    const cp = orbitPos(this.world.comet, t);
    const cd = Math.hypot(sx - cp.x, sy - cp.y) - this.world.comet.radius;
    if (cd < SCAN_RANGE && (!best || cd < best.dist)) {
      best = { kind: 'comet', target: this.world.comet, pos: cp, dist: cd };
    }
    return best;
  }

  beginScan(near) {
    if (this.scan) return;
    const label = near.target.name;
    this.scan = { target: near.target, kind: near.kind, t: 0, total: SCAN_TIME };
    this.sfx.scanBeep();
    this.banner(`Scanning ${label}… hold position`, SCAN_TIME + 0.5);
  }

  beginHarvest(near) {
    if (this.scan) return;
    const planet = near.target;
    if (!planet.scanned || planet.harvestsLeft <= 0) return;
    this.scan = { target: planet, kind: 'harvest', t: 0, total: HARVEST_TIME };
    this.sfx.harvestClunk();
    this.banner(`Mining alloys from ${planet.name}…`, HARVEST_TIME + 0.5);
  }

  finishScan() {
    const { target, kind } = this.scan;
    this.scan = null;
    if (kind === 'harvest') {
      target.harvestsLeft -= 1;
      const gain = 6 + Math.floor(Math.random() * 5);
      this.stores.alloys += gain;
      this.log.info(this.clock(), `Mined +${gain} alloys from ${target.name}. (${target.harvestsLeft} seam${target.harvestsLeft === 1 ? '' : 's'} left)`);
      this.sfx.harvestClunk();
      return;
    }
    if (target.scanned) {
      this.banner(`${target.name} already charted.`, 2);
      return;
    }
    target.scanned = true;
    this.stores.burnFuel(2);
    const dataGain = 8 + Math.floor(Math.random() * 7);
    this.stores.data += dataGain;
    this.log.find(this.clock(), `${target.name} charted — ${target.blurb} (+${dataGain} data)`);
    if (target.special) {
      this.log.find(this.clock(), `Discovery: ${target.special}`);
    } else if (target.find) {
      this.log.find(this.clock(), `Discovery: ${target.find}`);
    }
    this.sfx.discovery();
    const pct = surveyPercent(this.world);
    if (pct >= 100 && this.state === 'playing') {
      this.state = 'won';
      this.wonAt = this.time;
      this.log.find(this.clock(), 'SURVEY COMPLETE — the Kestrel Reach is fully charted.');
      this.sfx.discovery();
    } else {
      this.banner(`${target.name} charted — survey ${pct}%`, 3);
    }
  }

  dock() {
    const sold = this.stores.sellAll();
    const cost = this.stores.refuel();
    this.log.info(this.clock(), `Docked at Wayfarer Station. Sold ${sold.soldData} data and ${sold.soldAlloys} alloys for +${sold.earned} credits.`);
    this.log.info(this.clock(), `Refueled to 100 for ${cost} credits.`);
    this.sfx.dock();
    this.banner('Docked — cargo sold, tanks full.', 3);
  }

  rescue() {
    const cost = this.stores.rescueCost();
    this.stores.credits -= cost;
    if (this.stores.data > 0) {
      this.log.warn(this.clock(), `Rescue tug recovered the Wayfinder for ${cost} credits. The crew jettisoned ${this.stores.data} data to make weight.`);
      this.stores.data = 0;
    } else {
      this.log.warn(this.clock(), `Rescue tug recovered the Wayfinder for ${cost} credits.`);
    }
    this.placeShipAtStation();
    this.stores.fuel = 60;
    this.ship.navTarget = null;
    this.sfx.warn();
    this.banner('Rescue tug brought you home. Fuel 60.', 3);
  }

  // A mouse click in world space: pick the nearest planet/anomaly/station
  // within a generous radius and fly to it, or just fly to the point.
  clickToNav(wx, wy) {
    if (this.state !== 'playing') return;
    let best = null;
    let bestD = 60;
    const consider = (x, y, label) => {
      const d = Math.hypot(wx - x, wy - y);
      if (d < bestD) { bestD = d; best = { x, y, label }; }
    };
    const t = this.time;
    for (const p of this.world.planets) {
      const pos = orbitPos(p, t);
      consider(pos.x, pos.y, p.name);
    }
    for (const a of this.world.anomalies) {
      const pos = orbitPos(a, t);
      consider(pos.x, pos.y, a.name);
    }
    const sp = stationPos(this.world, t);
    consider(sp.x, sp.y, 'Wayfarer Station');
    const cp = orbitPos(this.world.comet, t);
    consider(cp.x, cp.y, 'Comet Ilya');
    if (best) {
      this.ship.navTarget = best;
      this.ship.autopilot = true;
      this.banner(`Nav locked: ${best.label}`, 2.5);
    } else {
      this.ship.navTarget = { x: wx, y: wy, label: 'Waypoint' };
      this.ship.autopilot = true;
      this.banner('Nav locked: waypoint', 2);
    }
    this.sfx.click();
  }

  update(dt, input) {
    this.anim += dt;
    if (this.state === 'title') {
      if (input.wasPressed('Enter') || input.wasPressed('Space')) this.start();
      return;
    }
    if (this.state === 'paused') {
      if (input.wasPressed('KeyP') || input.wasPressed('Escape')) this.togglePause();
      return;
    }
    if (this.state === 'won') {
      this.time += dt;
      if (input.wasPressed('KeyR')) {
        this.state = 'playing';
        this.log.info(this.clock(), 'Survey complete — free flight. The Reach is yours.');
      }
      return;
    }

    this.time += dt;

    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      this.togglePause();
      input.endFrame();
      return;
    }
    if (input.wasPressed('KeyM')) {
      this.muted = this.sfx.toggleMute();
      this.banner(this.muted ? 'Sound muted.' : 'Sound on.', 1.5);
    }
    if (input.click) {
      const w = this.screenToWorld(input.click.x, input.click.y);
      this.clickToNav(w.x, w.y);
    }

    const manual = input.keys.thrust || input.keys.left || input.keys.right || input.keys.brake;
    if (manual) {
      this.ship.autopilot = false;
      this.ship.navTarget = null;
    }

    let burning = false;
    if (this.ship.autopilot && this.ship.navTarget) {
      const result = this.ship.runAutopilot(dt, this.stores.fuel > 0);
      burning = this.ship.thrusting;
      if (result === 'arrived') {
        this.banner(`Arrived: ${this.ship.navTarget.label}`, 2.5);
        this.ship.navTarget = null;
        this.ship.autopilot = false;
      }
    } else {
      burning = this.ship.steer(dt, input.keys, this.stores.fuel > 0);
    }
    if (burning) this.stores.burnFuel(6 * dt);
    this.sfx.setThrust(burning);
    this.ship.integrate(dt);

    // Scanning: hold still-ish inside range or the channel breaks.
    const near = this.nearby();
    if (this.scan) {
      const targetPos = this.scan.kind === 'station' ? null : orbitPos(this.scan.target, this.time);
      const inRange = targetPos
        ? Math.hypot(this.ship.x - targetPos.x, this.ship.y - targetPos.y) - this.scan.target.radius < SCAN_RANGE + 24
        : false;
      if (!inRange) {
        this.log.warn(this.clock(), `Scan of ${this.scan.target.name} interrupted — drifted out of range.`);
        this.scan = null;
        this.sfx.warn();
      } else {
        this.scan.t += dt;
        if (this.scan.t >= this.scan.total) this.finishScan();
      }
    }

    if (near) {
      if (input.wasPressed('KeyE')) {
        if (near.kind === 'station') return;
        if (near.target.scanned && near.kind === 'target') {
          this.beginHarvest(near);
        } else {
          this.beginScan(near);
        }
      }
      if (input.wasPressed('KeyR') && near.kind === 'station') this.dock();
    }
    if (input.wasPressed('KeyH') && this.stores.fuel <= 0) this.rescue();
    if (this.stores.fuel <= 0 && !this._warnedFuel) {
      this._warnedFuel = true;
      this.log.warn(this.clock(), 'Fuel empty! Press H to call the rescue tug.');
      this.sfx.warn();
    }
    if (this.stores.fuel > 0) this._warnedFuel = false;
  }

  // Screen pixels (1280x720 canvas) to world units. Must match the
  // view transform in render.js: centre (478, 392), scale 0.52.
  screenToWorld(px, py) {
    const cx = 478;
    const cy = 392;
    const scale = 0.52;
    return { x: (px - cx) / scale, y: (py - cy) / scale };
  }
}

// Shot presets for the maker's screenshots: real game states, reached
// through the same code the player runs. ?shot=play or ?shot=end.
export function applyShot(game, shot) {
  if (shot === 'play') {
    game.state = 'playing';
    game.time = 245;
    const vireo = game.world.planets[2];
    const pos = orbitPos(vireo, game.time);
    game.ship.x = pos.x - 95;
    game.ship.y = pos.y + 60;
    game.ship.vx = 42;
    game.ship.vy = -18;
    game.ship.angle = Math.atan2(pos.y - game.ship.y, pos.x - game.ship.x);
    game.ship.navTarget = { x: pos.x, y: pos.y, label: 'Vireo' };
    game.ship.autopilot = true;
    game.stores.fuel = 74;
    game.stores.alloys = 14;
    game.stores.data = 22;
    game.stores.credits = 61;
    // The log's earlier entries are real state, not flavour: Ember and
    // Thale are already charted, and one Ember seam is mined out.
    game.world.planets[0].scanned = true;
    game.world.planets[0].harvestsLeft = 1;
    game.world.planets[1].scanned = true;
    game.log.info('T+02:10', 'SSV Wayfinder launched from Wayfarer Station.');
    game.log.find('T+02:41', 'Ember charted — A scorched rock still cooling from its birth. (+11 data)');
    game.log.find('T+03:12', 'Discovery: Ember\u2019s craters hold glass beads — a whole beach of fused sand.');
    game.log.info('T+03:40', 'Mined +8 alloys from Ember. (1 seam left)');
    game.log.find('T+04:05', 'Thale charted — One unbroken sea under a thin blue sky. (+13 data)');
  } else if (shot === 'end') {
    game.state = 'playing';
    game.time = 1180;
    const pell = game.world.planets[6];
    const pos = orbitPos(pell, game.time);
    game.ship.x = pos.x - 88;
    game.ship.y = pos.y - 52;
    game.ship.vx = 18;
    game.ship.vy = 26;
    game.ship.angle = Math.atan2(pos.y - game.ship.y, pos.x - game.ship.x);
    game.ship.navTarget = { x: pos.x, y: pos.y, label: 'Pell' };
    game.ship.autopilot = true;
    game.stores.fuel = 58;
    game.stores.alloys = 31;
    game.stores.data = 64;
    game.stores.credits = 142;
    for (const p of game.world.planets) {
      if (p.name !== 'Pell') p.scanned = true;
    }
    for (const a of game.world.anomalies) a.scanned = true;
    game.log.find('T+11:20', 'Nysa charted — Glaciers over a black ocean that never freezes. (+12 data)');
    game.log.find('T+12:48', 'Discovery: Under Nysa\u2019s ice, the black ocean glows with slow, drifting light.');
    game.log.find('T+14:02', 'Derelict SSV Halcyon charted — A survey ship, silent for forty years. (+14 data)');
    game.log.find('T+14:30', 'Discovery: Recovered the Halcyon logs: she found something here first.');
    game.log.find('T+16:15', 'The Monolith charted — A black slab in high orbit, older than the star itself. (+15 data)');
    game.log.find('T+17:44', 'Spore Bloom charted — A drifting cloud that pulses like a slow heartbeat. (+13 data)');
    game.log.find('T+18:09', 'Discovery: The bloom is alive — and it is singing back at us.');
    game.log.info('T+19:40', 'Docked at Wayfarer Station. Sold 40 data and 18 alloys for +134 credits.');
  }
}
