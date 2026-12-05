// world.js — the Kestrel Reach star system: one star, seven named planets,
// three scannable anomalies, one wandering comet, and the home station.
// All positions are deterministic from the seed; planets drift along their
// orbits as mission time passes.

import { mulberry32, range } from './rng.js';

export const WORLD_SEED = 7;

const PLANET_DEFS = [
  {
    name: 'Ember', kind: 'Rocky ember world', orbit: 150, radius: 16,
    color: '#e8632c', dark: '#7a2c10', glow: '#ff9a4d',
    blurb: 'A scorched rock still cooling from its birth.',
  },
  {
    name: 'Thale', kind: 'Ocean world', orbit: 212, radius: 20,
    color: '#2f7fd0', dark: '#123a66', glow: '#7cc0ff',
    blurb: 'One unbroken sea under a thin blue sky.',
  },
  {
    name: 'Vireo', kind: 'Jungle world', orbit: 272, radius: 18,
    color: '#3fae5a', dark: '#14532a', glow: '#8fe6a8',
    blurb: 'Canopy from pole to pole, humming with growth.',
  },
  {
    name: 'Karg', kind: 'Desert world', orbit: 334, radius: 22,
    color: '#c99a4a', dark: '#6b4a1c', glow: '#f2cd7e',
    blurb: 'Dune seas and dry riverbeds older than memory.',
  },
  {
    name: 'Nysa', kind: 'Ice world', orbit: 402, radius: 17,
    color: '#bcd9ea', dark: '#5d7f96', glow: '#e8f6ff',
    blurb: 'Glaciers over a black ocean that never freezes.',
  },
  {
    name: 'Ostrum', kind: 'Ringed gas giant', orbit: 482, radius: 34,
    color: '#9a7fd0', dark: '#4a3670', glow: '#c9b2f2',
    blurb: 'Banded storms wider than whole continents.',
  },
  {
    name: 'Pell', kind: 'Volcanic world', orbit: 560, radius: 15,
    color: '#c22f2f', dark: '#4d0d0d', glow: '#ff7a5c',
    blurb: 'Cracked crust glowing through rivers of lava.',
  },
];

const ANOMALY_DEFS = [
  {
    id: 'derelict', name: 'Derelict SSV Halcyon', kind: 'Derelict ship',
    angle: 0.9, orbit: 334, radius: 10,
    blurb: 'A survey ship, silent for forty years. Her logs are intact.',
    find: 'Recovered the Halcyon logs: she found something here first.',
  },
  {
    id: 'artifact', name: 'The Monolith', kind: 'Alien artifact',
    angle: 3.6, orbit: 560, radius: 11,
    blurb: 'A black slab in high orbit, older than the star itself.',
    find: 'The Monolith answered the scan with a star chart of its own.',
  },
  {
    id: 'life', name: 'Spore Bloom', kind: 'Life signs',
    angle: 2.2, orbit: 402, radius: 10,
    blurb: 'A drifting cloud that pulses like a slow heartbeat.',
    find: 'The bloom is alive — and it is singing back at us.',
  },
];

export function buildWorld(seed) {
  const rand = mulberry32(seed);
  const planets = PLANET_DEFS.map((def, i) => ({
    ...def,
    angle: range(rand, 0, Math.PI * 2),
    // Inner worlds lap the star faster than the outer ones.
    speed: (Math.PI * 2) / (95 + i * 26),
    scanned: false,
    harvestsLeft: 2,
    special: null,
  }));
  // Each planet hides one special discovery on its first scan.
  planets[1].special = 'Thale\u2019s sea holds ruins under the waves — a drowned city, perfectly kept.';
  planets[2].special = 'Vireo\u2019s canopy hides a clearing that spells a perfect spiral.';
  planets[3].special = 'Karg\u2019s dunes bury a crashed lander from a crew nobody sent.';
  planets[4].special = 'Under Nysa\u2019s ice, the black ocean glows with slow, drifting light.';
  planets[5].special = 'Ostrum\u2019s storm bands hide a calm eye — and something parked inside it.';
  planets[6].special = 'Pell\u2019s lava rivers spell out a map of the whole Reach.';
  planets[0].special = 'Ember\u2019s craters hold glass beads — a whole beach of fused sand.';

  const anomalies = ANOMALY_DEFS.map((def) => ({
    ...def,
    scanned: false,
  }));

  return {
    seed,
    star: { x: 0, y: 0, radius: 34 },
    station: {
      name: 'Wayfarer Station', angle: -0.7, orbit: 96, radius: 12,
    },
    planets,
    anomalies,
    comet: {
      name: 'Comet Ilya', angle: 5.1, orbit: 620, radius: 8,
      speed: (Math.PI * 2) / 240, scanned: false,
      blurb: 'A dirty snowball on its long way around the star.',
    },
    // A seeded starfield, fixed in world space so it never shimmers wrong.
    stars: Array.from({ length: 260 }, () => ({
      x: range(rand, -760, 760),
      y: range(rand, -760, 760),
      r: range(rand, 0.5, 1.9),
      tw: range(rand, 0, Math.PI * 2),
    })),
    nebulae: Array.from({ length: 6 }, () => ({
      x: range(rand, -620, 620),
      y: range(rand, -560, 560),
      r: range(rand, 180, 340),
      hue: pickHue(rand),
    })),
  };
}

function pickHue(rand) {
  const hues = ['#1d3a6e', '#3a1d5e', '#0e4a4a', '#5e1d2e', '#2a2a5e'];
  return hues[Math.floor(rand() * hues.length)];
}

// Where a body on a circular orbit sits at mission time t (seconds).
export function orbitPos(body, t) {
  const a = body.angle + body.speed * t;
  return { x: Math.cos(a) * body.orbit, y: Math.sin(a) * body.orbit };
}

// The station keeps a fixed bearing, slowly circling the star.
export function stationPos(world, t) {
  const a = world.station.angle + t * 0.02;
  return {
    x: Math.cos(a) * world.station.orbit,
    y: Math.sin(a) * world.station.orbit,
  };
}

// Every scannable target in the system: 7 planets + 3 anomalies = 10.
export function surveyTargets(world) {
  return [...world.planets, ...world.anomalies];
}

export function surveyPercent(world) {
  const targets = surveyTargets(world);
  const done = targets.filter((t) => t.scanned).length;
  return Math.round((done / targets.length) * 100);
}
