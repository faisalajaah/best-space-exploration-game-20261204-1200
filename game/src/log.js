// log.js — the discovery log: everything the survey finds, in order,
// with the mission clock stamped on each line. The log is the game's
// memory, and it is drawn on the right of the screen at all times.

export class DiscoveryLog {
  constructor() {
    this.entries = [];
  }

  add(clock, kind, text) {
    this.entries.push({ clock, kind, text });
    if (this.entries.length > 60) this.entries.shift();
  }

  info(clock, text) {
    this.add(clock, 'info', text);
  }

  find(clock, text) {
    this.add(clock, 'find', text);
  }

  warn(clock, text) {
    this.add(clock, 'warn', text);
  }

  // The most recent lines, newest last, for the on-screen panel.
  recent(count) {
    return this.entries.slice(-count);
  }

  get length() {
    return this.entries.length;
  }
}
