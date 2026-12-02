// Ember Apex GP — every tunable number for the game lives in this file.
// Nothing here is read from the network; the whole game is drawn from code.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const WORLD_W = 4200;
export const WORLD_H = 2600;
export const LAPS = 3;
export const STEP = 1 / 120;
export const TRACK_HALF_WIDTH = 72;
export const GRASS_LIMIT = 190;
export const SECTORS = 8;
export const SAMPLES_PER_SEGMENT = 48;

// Sunset Circuit: a closed loop with a start straight, a fast right kink,
// a sweeping right-hander, an S-curve and a tight hairpin at the top right
// where the loop doubles back on itself.
export const CONTROL_POINTS = [
  [600, 1400],
  [900, 2050],
  [1500, 2250],
  [2300, 2200],
  [3200, 2050],
  [3900, 1750],
  [3850, 1100],
  [3700, 600],
  [3650, 1500],
  [3200, 900],
  [2600, 900],
  [3200, 300],
  [2400, 300],
  [1400, 450],
];

export const GAME_TITLE = 'EMBER APEX GP';
export const TRACK_NAME = 'SUNSET CIRCUIT';

// The four cars. The player is fastest on paper but starts in traffic,
// so a race stays close. Skill multiplies top speed.
export const CAR_DEFS = [
  { name: 'YOU', color: '#e5484d', dark: '#7f1d1d', number: 7, skill: 1.0, offset: 0, player: true },
  { name: 'VEX', color: '#3b82f6', dark: '#1e3a8a', number: 12, skill: 1.0, offset: -18 },
  { name: 'NOVA', color: '#facc15', dark: '#854d0e', number: 23, skill: 0.965, offset: 14 },
  { name: 'ORCA', color: '#22c55e', dark: '#14532d', number: 44, skill: 0.945, offset: -10 },
];

export const PHYSICS = {
  accelRoad: 980,
  accelGrass: 340,
  topRoad: 640,
  topGrass: 330,
  brake: 1650,
  reverseAccel: 420,
  reverseCap: 140,
  drag: 0.12,
  turnRate: 3.1,
  turnFade: 0.45,
  maxSlideRatio: 0.38,
  gripNormal: 8,
  gripDrift: 2.2,
  driftSlide: 55,
  driftSpeed: 120,
  carRadius: 26,
  gridRowGap: 0.008,
  gridCol: 34,
};

export const COLORS = {
  grass: '#3d7a37',
  grassLight: '#4a8a42',
  grassDark: '#33682e',
  asphalt: '#3a3f46',
  asphaltEdge: '#d8dbe0',
  curbRed: '#d43d2a',
  curbWhite: '#f2f2f2',
  checkerDark: '#141414',
  checkerLight: '#f5f5f5',
  tree: '#2c6b2a',
  treeDark: '#1e4d1e',
  tyre: '#1c1e22',
  tyreRing: '#3c4046',
  hudPanel: 'rgba(10, 14, 18, 0.72)',
  hudText: '#f5f7fa',
  hudMuted: '#aab4bf',
  accent: '#ffb020',
  green: '#37d67a',
  amber: '#ffb020',
  skid: 'rgba(20, 20, 24, 0.55)',
  dust: 'rgba(214, 196, 160, 0.5)',
  speedLine: 'rgba(255, 255, 255, 0.35)',
};

// How fast the speedometer reads: arcade kilometres per hour.
export const KMH_FACTOR = 0.45;
