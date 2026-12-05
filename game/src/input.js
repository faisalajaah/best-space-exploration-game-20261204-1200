// input.js — keyboard and mouse, kept in one place so the game loop
// never touches the DOM directly. Keys are tracked by state; one-shot
// actions (scan, dock, rescue, pause) fire on keydown through a queue.

const KEYMAP = {
  ArrowUp: 'thrust', KeyW: 'thrust',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'brake', KeyS: 'brake',
};

export class Input {
  constructor(canvas) {
    this.keys = { thrust: false, left: false, right: false, brake: false };
    this.pressed = []; // one-shot codes, consumed by the game each frame
    this.click = null; // {x, y} in canvas pixels, consumed each frame
    this.onFirstGesture = null; // audio unlock hook

    window.addEventListener('keydown', (e) => {
      if (this.onFirstGesture) this.onFirstGesture();
      const action = KEYMAP[e.code];
      if (action) {
        this.keys[action] = true;
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.push(e.code);
    });
    window.addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (action) this.keys[action] = false;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.onFirstGesture) this.onFirstGesture();
      const rect = canvas.getBoundingClientRect();
      this.click = {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
      };
    });
    // Keep keys from sticking when the window loses focus.
    window.addEventListener('blur', () => {
      this.keys.thrust = this.keys.left = this.keys.right = this.keys.brake = false;
    });
  }

  // Was this code pressed since the last frame? Consumes it.
  wasPressed(code) {
    const i = this.pressed.indexOf(code);
    if (i === -1) return false;
    this.pressed.splice(i, 1);
    return true;
  }

  endFrame() {
    this.pressed.length = 0;
    this.click = null;
  }
}
