// ship.js — the survey ship SSV Wayfinder: Newtonian drift with a
// throttle. Rotate to aim, thrust to push, and let momentum carry you.
// An autopilot can steer toward a clicked nav target and brake on arrival.

export const THRUST = 150; // world units per second squared
export const TURN = 2.9; // radians per second
export const MAX_SPEED = 170;

export class Ship {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2; // nose up
    this.thrusting = false;
    this.navTarget = null; // {x, y, label} or null
    this.autopilot = false;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // Manual controls. Returns true while the main engine is burning.
  steer(dt, keys, canThrust) {
    this.thrusting = false;
    if (keys.left) this.angle -= TURN * dt;
    if (keys.right) this.angle += TURN * dt;
    if (keys.thrust && canThrust) {
      this.vx += Math.cos(this.angle) * THRUST * dt;
      this.vy += Math.sin(this.angle) * THRUST * dt;
      this.thrusting = true;
    }
    if (keys.brake) {
      // Retro burn: kill most of the velocity, gently.
      this.vx *= Math.max(0, 1 - 2.2 * dt);
      this.vy *= Math.max(0, 1 - 2.2 * dt);
    }
    return this.thrusting;
  }

  // Autopilot: turn toward the target, burn until close, then brake.
  // Returns 'arrived' when the ship settles on the target.
  runAutopilot(dt, canThrust) {
    if (!this.navTarget) return 'idle';
    const dx = this.navTarget.x - this.x;
    const dy = this.navTarget.y - this.y;
    const dist = Math.hypot(dx, dy);
    const want = Math.atan2(dy, dx);
    let diff = want - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = Math.max(-TURN, Math.min(TURN, diff * 3));
    this.angle += turn * dt;
    this.thrusting = false;
    // Coast in when close and slow; brake hard when overshooting.
    const closing = (this.vx * dx + this.vy * dy) / Math.max(dist, 1);
    if (dist > 46 && Math.abs(diff) < 0.5 && canThrust) {
      this.vx += Math.cos(this.angle) * THRUST * 0.8 * dt;
      this.vy += Math.sin(this.angle) * THRUST * 0.8 * dt;
      this.thrusting = true;
    } else if (dist < 120 || closing < 0) {
      this.vx *= Math.max(0, 1 - 1.6 * dt);
      this.vy *= Math.max(0, 1 - 1.6 * dt);
    }
    if (dist < 34 && this.speed() < 14) {
      this.vx = 0;
      this.vy = 0;
      return 'arrived';
    }
    return 'flying';
  }

  integrate(dt) {
    // A whisper of drag keeps the ship from drifting forever.
    this.vx *= Math.max(0, 1 - 0.02 * dt);
    this.vy *= Math.max(0, 1 - 0.02 * dt);
    const sp = this.speed();
    if (sp > MAX_SPEED) {
      this.vx = (this.vx / sp) * MAX_SPEED;
      this.vy = (this.vy / sp) * MAX_SPEED;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // The Reach is wide, but not endless: bounce softly at its edge.
    const r = Math.hypot(this.x, this.y);
    if (r > 780) {
      const nx = this.x / r;
      const ny = this.y / r;
      this.x = nx * 780;
      this.y = ny * 780;
      const outward = this.vx * nx + this.vy * ny;
      if (outward > 0) {
        this.vx -= outward * nx * 1.6;
        this.vy -= outward * ny * 1.6;
      }
    }
  }
}
