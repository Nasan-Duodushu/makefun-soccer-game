// Monsoon Derby — configuration: pitch, teams, physics, weather, match.
// One job: every number the game tunes lives here, so world.js and
// render.js never hard-code a value that a playtest might want to change.

export const VIEW = { w: 1280, h: 800 };

// The pitch sits inside the stands: top stand, pitch, bottom stand.
export const PITCH = {
  x: 100, y: 150, w: 1080, h: 520,
  stripeW: 90,           // mowing stripes, in px
  line: '#e8f3e8',       // chalk lines
  grassA: '#2e7d46',     // dry-ish stripe
  grassB: '#276b3c',     // wet stripe
  wetSheen: 'rgba(180, 210, 255, 0.10)',
  goalW: 26,             // goal mouth depth
  goalH: 170,            // goal mouth height
  boxW: 150, boxH: 300,  // penalty box
  arcR: 95,              // centre circle + penalty arc radius
  spotR: 4,
};

// Stands: two rows of crowd, top and bottom, with umbrellas in the rain.
export const STANDS = {
  top: { y: 52, h: 78 },
  bottom: { y: 690, h: 78 },
  fanGap: 15,            // horizontal gap between fans
  umbrellaChance: 0.62,  // share of fans holding an umbrella
};

export const TEAMS = {
  home: {
    name: 'Rain City Rovers', short: 'ROV',
    kit: '#ffc93c', trim: '#7a4d00', socks: '#8a5a00',
    keeperKit: '#ff5d73',
  },
  away: {
    name: 'Harbour Lights', short: 'HAR',
    kit: '#22d3ee', trim: '#075e6e', socks: '#0e7490',
    keeperKit: '#a3e635',
  },
};

// 5-a-side: keeper + 4 outfield. Spots are relative to the pitch, from the
// team's own left goal, as [x, y] fractions of (w, h). Attacking team defends
// the left goal in the first half; ends swap at half-time.
export const FORMATIONS = {
  attack: { label: '2-2 Attack', spots: [
    [0.10, 0.50],                    // keeper
    [0.32, 0.26], [0.32, 0.74],      // defenders
    [0.58, 0.30], [0.58, 0.70],      // forwards
  ]},
  balanced: { label: '2-1-1 Balanced', spots: [
    [0.10, 0.50],
    [0.30, 0.28], [0.30, 0.72],
    [0.52, 0.50],
    [0.68, 0.50],
  ]},
  defend: { label: '1-2-1 Defend', spots: [
    [0.10, 0.50],
    [0.30, 0.50],
    [0.52, 0.26], [0.52, 0.74],
    [0.68, 0.50],
  ]},
};
export const FORMATION_ORDER = ['attack', 'balanced', 'defend'];

export const PRESS = {
  high: { label: 'High press', pressDist: 260, holdLine: 0.42 },
  drop: { label: 'Drop off', pressDist: 150, holdLine: 0.30 },
};
export const PRESS_ORDER = ['high', 'drop'];

// Match: two halves of 90 seconds, clock counts down.
export const MATCH = {
  halfSeconds: 90,
  halves: 2,
  kickoffCountdown: 3,   // seconds of "KICK OFF" banner
  goalBannerSeconds: 2.5,
  halfTimeSeconds: 6,
};

// Ball physics. The ball has x/y on the pitch and z height; a shot rises
// (z up, gravity pulls it back) while its shadow stays on the ground.
export const BALL = {
  r: 9,
  friction: 0.985,       // per tick on dry grass
  puddleFriction: 0.94,  // per tick inside a puddle: the ball dies there
  puddleDeflect: 0.12,   // sideways nudge per tick in a puddle
  maxSpeed: 13,
  passSpeed: 8.5,
  shootSpeed: 12.5,
  chargeMax: 1.6,        // hold-to-charge multiplier on a shot
  gravity: 0.55,         // z velocity loss per tick
  bounce: 0.45,          // z velocity kept on landing
  trail: 10,             // trail points kept for the speed read
};

// Players run, sprint and slide. Sprint drains stamina; walking refills it.
export const PLAYER = {
  r: 13,
  walkSpeed: 2.6,
  sprintSpeed: 4.3,
  sprintDrain: 1.1,      // stamina per tick while sprinting
  refill: 0.45,          // stamina per tick while not sprinting
  staminaMax: 100,
  tiredAt: 25,           // below this, sprint is refused
  slideFriction: 0.965,  // sliding on wet grass keeps gliding
  slideTime: 22,         // ticks a slide lasts
  tackleReach: 30,
  passLead: 0.9,         // lead a pass by this share of the target's speed
  keeperDive: 5.2,       // keeper burst speed when diving for a shot
};

// Rain: streaks fall diagonally; splashes ring where they land. Puddles are
// seeded per match: the ball slows and deflects inside them.
export const WEATHER = {
  drops: 260,            // rain streaks on screen
  dropSpeed: [9, 15],
  dropLen: [10, 18],
  splashLife: 14,        // ticks a splash ring lives
  splashesPerTick: 6,
  puddleCount: 7,
  puddleR: [26, 52],     // puddle radii
  lightningChance: 0.0012, // per tick; a flash lights the stands
};

// Crowd: excitement 0..1. A shot on target lifts it; a goal maxes it.
export const CROWD = {
  jumpOnGoal: 26,        // px a fan jumps on a goal
  roarSeconds: 3,
};

export const CONTROLS = [
  'WASD / arrows — move (auto-switches to the teammate nearest the ball)',
  'J or left click — pass (aim with the mouse)',
  'L — through ball',
  'K or Space — shoot (hold to charge, release to strike)',
  'Shift — sprint (drains stamina)',
  'E — slide tackle / press',
  'Q — switch player',
  'P — pause · M — mute · R — restart',
];

export const STRINGS = {
  title: 'MONSOON DERBY',
  subtitle: 'Rain City Rovers vs Harbour Lights — five-a-side in the rain',
  tacticsTitle: 'PICK YOUR SHAPE',
  tacticsHint: '1/2/3 formation · Tab press · Enter kick off · T toggles match length',
  kickoff: 'KICK OFF!',
  halfTime: 'HALF TIME',
  fullTime: 'FULL TIME',
  goal: 'GOAL!',
  draw: 'Honours even in the rain.',
  win: (name) => `${name} take the derby!`,
  restart: 'Press R for a rematch',
};
