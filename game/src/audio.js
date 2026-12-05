// audio.js — every sound is synthesized with WebAudio: no audio files,
// no network, just oscillators and a little noise. Created lazily on the
// first key or click, so browsers never autoplay-block it.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.thrustOsc = null;
    this.thrustGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch (err) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.setThrust(false);
    return this.muted;
  }

  // A short tone: frequency slides from `from` to `to` over `dur` seconds.
  tone(from, to, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  click() {
    this.tone(720, 520, 0.07, 'square', 0.06);
  }

  scanBeep() {
    this.tone(520, 980, 0.35, 'sine', 0.1);
  }

  harvestClunk() {
    this.tone(180, 90, 0.18, 'triangle', 0.14);
  }

  // A little two-note chime when a discovery lands.
  discovery() {
    this.tone(660, 660, 0.16, 'sine', 0.12);
    setTimeout(() => this.tone(880, 990, 0.28, 'sine', 0.12), 130);
  }

  dock() {
    this.tone(330, 495, 0.22, 'triangle', 0.1);
  }

  warn() {
    this.tone(220, 160, 0.3, 'sawtooth', 0.08);
  }

  // A low rumble while the engine burns, silent otherwise.
  setThrust(on) {
    if (!this.ctx) return;
    if (on && !this.muted) {
      if (!this.thrustOsc) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 52;
        gain.gain.value = 0.045;
        osc.connect(gain).connect(this.ctx.destination);
        osc.start();
        this.thrustOsc = osc;
        this.thrustGain = gain;
      }
    } else if (this.thrustOsc) {
      try { this.thrustOsc.stop(); } catch (err) { /* already stopped */ }
      this.thrustOsc = null;
      this.thrustGain = null;
    }
  }
}
