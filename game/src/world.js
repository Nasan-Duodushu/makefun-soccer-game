// Monsoon Derby — world: match state and the pure simulation step.
// One job: everything that happens on the pitch, with no DOM, no canvas
// and no audio, so the same code runs in the browser and in Node tests.
// A tick is 1/60 s. The world is deterministic for a fixed seed and a
// fixed input stream, which is what makes the staged screenshots repeatable.

import { PITCH, TEAMS, FORMATIONS, PRESS, MATCH, BALL, PLAYER, WEATHER, CROWD } from './config.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist2 = (ax, ay, bx, by) => {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy;
};

// A player on the pitch. role is 'keeper' or 'field'. spot is the
// formation fraction [x, y] the player holds when the ball is far away.
function makePlayer(team, idx, spot, role) {
  return {
    team, idx, role, spot,
    x: 0, y: 0, vx: 0, vy: 0,
    stamina: PLAYER.staminaMax,
    sliding: 0,           // ticks of slide left, 0 = not sliding
    slideX: 0, slideY: 0, // slide direction
    number: role === 'keeper' ? 1 : idx + 1,
  };
}

function buildFans(rng) {
  const fans = [];
  const kitCols = [TEAMS.home.kit, TEAMS.away.kit, '#f8fafc', '#f472b6', '#facc15'];
  for (const stand of ['top', 'bottom']) {
    const y = stand === 'top' ? 52 : 690;
    for (let x = 108; x < 1172; x += 15) {
      fans.push({
        stand, x: x + rng.range(-4, 4), y: y + rng.range(6, 66),
        umbrella: rng.chance(0.62),
        color: kitCols[Math.floor(rng.next() * kitCols.length)],
        bob: rng.range(0, TAU),
        jump: 0,
      });
    }
  }
  return fans;
}

function buildDrops(rng) {
  const drops = [];
  for (let i = 0; i < WEATHER.drops; i++) {
    drops.push({
      x: rng.range(0, 1280), y: rng.range(0, 800),
      len: rng.range(WEATHER.dropLen[0], WEATHER.dropLen[1]),
      speed: rng.range(WEATHER.dropSpeed[0], WEATHER.dropSpeed[1]),
    });
  }
  return drops;
}

export function createWorld(seed, opts = {}) {
  const rng = makeRng((seed >>> 0) || 1);
  const formation = opts.formation || 'balanced';
  const press = opts.press || 'high';
  const halfSeconds = opts.halfSeconds || MATCH.halfSeconds;
  const spots = FORMATIONS[formation].spots;

  const players = [];
  for (const team of ['home', 'away']) {
    for (let i = 0; i < 5; i++) {
      players.push(makePlayer(team, i, spots[i], i === 0 ? 'keeper' : 'field'));
    }
  }

  const puddles = [];
  for (let i = 0; i < WEATHER.puddleCount; i++) {
    puddles.push({
      x: rng.range(PITCH.x + 90, PITCH.x + PITCH.w - 90),
      y: rng.range(PITCH.y + 70, PITCH.y + PITCH.h - 70),
      r: rng.range(WEATHER.puddleR[0], WEATHER.puddleR[1]),
    });
  }

  const w = {
    seed: seed >>> 0, rng,
    formation, press, halfSeconds,
    tick: 0,
    phase: 'kickoff',        // kickoff | play | goal | setpiece | halftime | fulltime
    phaseT: MATCH.kickoffCountdown * 60,
    half: 1,
    clock: halfSeconds * 60, // ticks left in this half
    score: { home: 0, away: 0 },
    players,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, trail: [] },
    puddles,
    fans: buildFans(rng),
    drops: buildDrops(rng),
    splashes: [],
    skids: [],               // slide skid marks: {x1,y1,x2,y2,life}
    events: [],              // drained by main.js each tick for audio/banners
    stats: {
      shots: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      possession: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
    },
    scorers: [],             // {team, number, minute}
    lastTouch: 'home',
    lastScorer: null,
    setPiece: null,          // {kind, team, x, y}
    kickoffTeam: 'home',
    controlled: 4,           // home player index the human drives
    excitement: 0.25,
    flash: 0,
    rain: true,
  };
  placeKickoff(w, 'home');
  return w;
}

// Put both teams on their formation spots for a kickoff. attackRight
// tells which way the home team attacks this half.
export function placeKickoff(w, kickoffTeam) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const p of w.players) {
    const homeAttacksRight = w.half === 1;
    const attacksRight = p.team === 'home' ? homeAttacksRight : !homeAttacksRight;
    const fx = attacksRight ? p.spot[0] : 1 - p.spot[0];
    p.x = PITCH.x + fx * PITCH.w;
    p.y = PITCH.y + p.spot[1] * PITCH.h;
    p.vx = 0; p.vy = 0; p.sliding = 0;
  }
  // The kickoff taker stands next to the ball; the other centre player
  // drops a step back so the pass has somewhere to go.
  const taker = w.players.find((p) => p.team === kickoffTeam && p.idx === 4);
  const partner = w.players.find((p) => p.team === kickoffTeam && p.idx === 3);
  w.ball.x = PITCH.x + PITCH.w / 2;
  w.ball.y = cy;
  w.ball.z = 0; w.ball.vx = 0; w.ball.vy = 0; w.ball.vz = 0;
  w.ball.owner = taker;
  w.ball.trail = [];
  taker.x = w.ball.x - 16; taker.y = cy + 8;
  partner.x = w.ball.x - 30; partner.y = cy - 42;
  w.kickoffTeam = kickoffTeam;
  w.lastTouch = kickoffTeam;
  w.controlled = taker.idx;
}

function ownGoalX(w, team) {
  // The x of the goal line the team defends this half.
  const homeDefendsLeft = w.half === 1;
  if (team === 'home') return homeDefendsLeft ? PITCH.x : PITCH.x + PITCH.w;
  return homeDefendsLeft ? PITCH.x + PITCH.w : PITCH.x;
}

function attackDir(w, team) {
  return ownGoalX(w, team) < PITCH.x + PITCH.w / 2 ? 1 : -1;
}

function goalMouthY() {
  return { top: PITCH.y + PITCH.h / 2 - PITCH.goalH / 2, bot: PITCH.y + PITCH.h / 2 + PITCH.goalH / 2 };
}

function inPuddle(w, x, y) {
  for (const p of w.puddles) {
    if (dist2(x, y, p.x, p.y) < p.r * p.r) return p;
  }
  return null;
}

function nearestTeammate(w, player, bx, by) {
  let best = null, bestD = Infinity;
  for (const p of w.players) {
    if (p.team !== player.team || p === player) continue;
    const d = dist2(p.x, p.y, bx, by);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function nearestPlayer(w, x, y, team) {
  let best = null, bestD = Infinity;
  for (const p of w.players) {
    if (team && p.team !== team) continue;
    const d = dist2(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// --- actions ---------------------------------------------------------------

function doPass(w, player, aim) {
  const mates = w.players.filter((p) => p.team === player.team && p !== player);
  let target = null, bestScore = -Infinity;
  for (const m of mates) {
    // Prefer the teammate closest to the aim point, with a bonus for
    // moving the ball forward.
    const dAim = Math.hypot(m.x - aim.x, m.y - aim.y);
    const fwd = (m.x - player.x) * attackDir(w, player.team);
    const score = -dAim + fwd * 0.55;
    if (score > bestScore) { bestScore = score; target = m; }
  }
  if (!target) return false;
  const leadX = target.x + target.vx * PLAYER.passLead * 10;
  const leadY = target.y + target.vy * PLAYER.passLead * 10;
  const dx = leadX - w.ball.x, dy = leadY - w.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(BALL.passSpeed, 4 + d / 28);
  w.ball.vx = (dx / d) * speed;
  w.ball.vy = (dy / d) * speed;
  w.ball.vz = 0.6;
  w.ball.owner = null;
  // A fresh pass belongs to the passing team for a few ticks: without
  // this, a defender standing next to the passer claims it instantly.
  w.ball.passTeam = player.team;
  w.ball.passTicks = 14;
  w.stats.passes[player.team]++;
  w.events.push({ type: 'kick', power: 0.4, team: player.team });
  return true;
}

function doThroughBall(w, player) {
  // Into space ahead of the furthest-forward teammate.
  const mates = w.players.filter((p) => p.team === player.team && p !== player);
  const dir = attackDir(w, player.team);
  mates.sort((a, b) => (b.x - a.x) * dir - (a.x - b.x) * dir);
  const runner = mates[0];
  const tx = clamp(runner.x + dir * 150, PITCH.x + 40, PITCH.x + PITCH.w - 40);
  const ty = clamp(runner.y, PITCH.y + 40, PITCH.y + PITCH.h - 40);
  const dx = tx - w.ball.x, dy = ty - w.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  w.ball.vx = (dx / d) * BALL.passSpeed;
  w.ball.vy = (dy / d) * BALL.passSpeed;
  w.ball.vz = 0.4;
  w.ball.owner = null;
  w.ball.passTeam = player.team;
  w.ball.passTicks = 14;
  w.stats.passes[player.team]++;
  w.events.push({ type: 'kick', power: 0.5, team: player.team });
  return true;
}

function doShoot(w, player, charge, aim) {
  const dir = attackDir(w, player.team);
  const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const mouth = goalMouthY();
  const gy = clamp(aim ? aim.y : PITCH.y + PITCH.h / 2, mouth.top + 12, mouth.bot - 12);
  const dx = goalX - w.ball.x, dy = gy - w.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.shootSpeed * (1 + charge * (BALL.chargeMax - 1));
  w.ball.vx = (dx / d) * speed;
  w.ball.vy = (dy / d) * speed;
  w.ball.vz = 1.5 + charge * 4.5;
  w.ball.owner = null;
  w.ball.passTicks = 0; // a shot is anyones ball the moment it leaves the boot
  w.stats.shots[player.team]++;
  w.excitement = Math.min(1, w.excitement + 0.35);
  w.events.push({ type: 'kick', power: 0.6 + charge * 0.4, team: player.team, shot: true });
  return true;
}

function doSlide(w, player, mx, my) {
  if (player.sliding > 0 || player.stamina < 15) return false;
  const len = Math.hypot(mx, my) || 1;
  player.sliding = PLAYER.slideTime;
  player.slideX = mx / len; player.slideY = my / len;
  player.stamina = Math.max(0, player.stamina - 12);
  return true;
}

// --- AI --------------------------------------------------------------------

function keeperSpot(w, keeper) {
  const gx = ownGoalX(w, keeper.team);
  const inset = keeper.team === 'home'
    ? (w.half === 1 ? 26 : -26)
    : (w.half === 1 ? -26 : 26);
  const ballY = w.ball.y;
  const cy = PITCH.y + PITCH.h / 2;
  const y = clamp(cy + (ballY - cy) * 0.32, cy - PITCH.goalH / 2 + 14, cy + PITCH.goalH / 2 - 14);
  return { x: gx + inset, y };
}

function aiMove(w, p, dt) {
  const ball = w.ball;
  const dir = attackDir(w, p.team);
  const teamHasBall = ball.owner && ball.owner.team === p.team;
  const iHaveBall = ball.owner === p;
  let tx, ty, speed = PLAYER.walkSpeed;

  if (p.role === 'keeper') {
    if (ball.owner && ball.owner.team !== p.team && Math.abs(ball.vx) > 7 &&
        Math.sign(ball.vx) === Math.sign(ownGoalX(w, p.team) - ball.x)) {
      // A shot is coming at my goal: dive across it.
      tx = ball.x + ball.vx * 6;
      ty = ball.y + ball.vy * 6;
      speed = PLAYER.keeperDive;
    } else {
      const spot = keeperSpot(w, p);
      tx = spot.x; ty = spot.y;
    }
  } else if (iHaveBall) {
    // Dribble upfield, veering away from the nearest opponent.
    const foe = nearestPlayer(w, p.x, p.y, p.team === 'home' ? 'away' : 'home');
    const awayX = foe ? (p.x - foe.x) : 0;
    const awayY = foe ? (p.y - foe.y) : 0;
    tx = p.x + dir * 90 + awayX * 0.6;
    ty = clamp(p.y + awayY * 0.6, PITCH.y + 24, PITCH.y + PITCH.h - 24);
    speed = PLAYER.walkSpeed * 1.15;
    // Shoot if close, pass if pressed.
    const goalX = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
    const goalD = Math.abs(goalX - p.x);
    if (goalD < 260 && Math.abs(p.y - (PITCH.y + PITCH.h / 2)) < 170) {
      doShoot(w, p, 0.55 + w.rng.next() * 0.3, null);
    } else if (foe && dist2(p.x, p.y, foe.x, foe.y) < 38 * 38 && w.rng.chance(0.06)) {
      doPass(w, p, { x: p.x + dir * 200, y: PITCH.y + PITCH.h / 2 });
    }
  } else if (teamHasBall) {
    // Make a run: hold the formation spot, shifted upfield with the ball.
    const pressCfg = PRESS[w.press];
    const fx = p.spot[0];
    const shift = (ball.x - (PITCH.x + PITCH.w / 2)) / (PITCH.w / 2) * 0.18;
    const sx = p.team === 'home' ? fx + shift : 1 - fx - shift;
    tx = PITCH.x + clamp(sx, 0.06, 0.94) * PITCH.w;
    ty = PITCH.y + p.spot[1] * PITCH.h + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.12;
    // The nearest teammate to a loose ball chases it.
    if (!ball.owner) {
      const chaser = nearestTeammate(w, ball.owner || { team: p.team, x: ball.x, y: ball.y }, ball.x, ball.y);
      if (chaser === p) { tx = ball.x; ty = ball.y; speed = PLAYER.sprintSpeed * 0.9; }
    }
  } else {
    // Defending: nearest outfield presses the carrier, the rest hold a line.
    const carrier = ball.owner;
    const pressCfg = PRESS[w.press];
    const mates = w.players.filter((q) => q.team === p.team && q.role !== 'keeper');
    const closest = carrier
      ? mates.reduce((a, b) => (dist2(a.x, a.y, carrier.x, carrier.y) < dist2(b.x, b.y, carrier.x, carrier.y) ? a : b))
      : null;
    if (closest === p && carrier) {
      tx = carrier.x; ty = carrier.y;
      speed = PLAYER.sprintSpeed * 0.92;
      if (dist2(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleReach * PLAYER.tackleReach &&
          w.rng.chance(0.05)) {
        // Poke the ball loose.
        ball.owner = null;
        ball.vx = (ball.x - p.x) * 0.12 + (w.rng.next() - 0.5) * 2;
        ball.vy = (ball.y - p.y) * 0.12 + (w.rng.next() - 0.5) * 2;
        w.stats.tackles[p.team]++;
        w.events.push({ type: 'tackle', team: p.team });
      }
    } else {
      const fx = p.spot[0];
      const holdX = p.team === 'home' ? fx : 1 - fx;
      const lineX = PITCH.x + clamp(holdX + pressCfg.holdLine * dir * 0.3, 0.06, 0.94) * PITCH.w;
      tx = lineX;
      ty = PITCH.y + p.spot[1] * PITCH.h + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.1;
      // A loose ball: the nearest defender goes for it.
      if (!ball.owner) {
        const chaser = mates.reduce((a, b) => (dist2(a.x, a.y, ball.x, ball.y) < dist2(b.x, b.y, ball.x, ball.y) ? a : b));
        if (chaser === p) { tx = ball.x; ty = ball.y; speed = PLAYER.sprintSpeed * 0.9; }
      }
    }
  }

  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const sp = Math.min(speed, d * 0.12);
    p.vx = (dx / d) * sp;
    p.vy = (dy / d) * sp;
  } else {
    p.vx *= 0.8; p.vy *= 0.8;
  }
}

// --- ball + goals + set pieces ----------------------------------------------

function scoreGoal(w, team) {
  w.score[team]++;
  const elapsed = (w.half - 1) * w.halfSeconds + (w.halfSeconds - w.clock / 60);
  const minute = Math.max(1, Math.ceil(elapsed / 60));
  const scorer = w.ball.owner || w.players.find((p) => p.team === team && p.idx === 4);
  w.scorers.push({ team, number: scorer ? scorer.number : 9, minute });
  w.lastScorer = team;
  w.excitement = 1;
  w.events.push({ type: 'goal', team });
  w.phase = 'goal';
  w.phaseT = Math.round(MATCH.goalBannerSeconds * 60);
}

function startSetPiece(w, kind, team, x, y) {
  w.phase = 'setpiece';
  w.phaseT = 50;
  w.setPiece = { kind, team, x: clamp(x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
                 y: clamp(y, PITCH.y + 30, PITCH.y + PITCH.h - 30) };
  w.ball.vx = 0; w.ball.vy = 0; w.ball.vz = 0;
}

function resolveSetPiece(w) {
  const sp = w.setPiece;
  const taker = nearestPlayer(w, sp.x, sp.y, sp.team);
  w.ball.x = sp.x; w.ball.y = sp.y; w.ball.z = 0;
  w.ball.owner = taker;
  if (taker) { taker.x = sp.x - 14; taker.y = sp.y; }
  w.setPiece = null;
  w.phase = 'play';
  w.events.push({ type: 'whistle', short: true });
}

function endHalf(w) {
  w.events.push({ type: 'whistle', long: true });
  if (w.half === 1) {
    w.phase = 'halftime';
    w.phaseT = MATCH.halfTimeSeconds * 60;
  } else {
    w.phase = 'fulltime';
    w.phaseT = 0;
  }
}

// The ball crossed a goal line outside the mouth. The team defending
// that line gets a goal kick if the other side put it out, or concedes
// a corner if they put it out themselves. Which line is whose swaps
// at half-time, so this is computed from the half, not assumed.
function outOverGoalLine(w, side) {
  const defending = side === 'left'
    ? (w.half === 1 ? 'home' : 'away')
    : (w.half === 1 ? 'away' : 'home');
  const attacking = defending === 'home' ? 'away' : 'home';
  if (w.lastTouch === defending) {
    const cx = side === 'left' ? PITCH.x + 60 : PITCH.x + PITCH.w - 60;
    startSetPiece(w, 'corner', attacking, cx, w.ball.y);
  } else {
    const gx = side === 'left' ? PITCH.x + 60 : PITCH.x + PITCH.w - 60;
    startSetPiece(w, 'goalkick', defending, gx, PITCH.y + PITCH.h / 2);
  }
}

function stepBall(w) {
  const b = w.ball;
  if (b.owner) {
    // The ball rides a step ahead of its owner.
    b.x = b.owner.x + b.owner.vx * 1.6;
    b.y = b.owner.y + b.owner.vy * 1.6;
    b.z = 0;
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > BALL.trail) b.trail.shift();
    return;
  }
  b.x += b.vx; b.y += b.vy;
  // Height: gravity pulls the ball back down; it bounces once, softly.
  b.vz -= BALL.gravity;
  b.z += b.vz;
  if (b.z < 0) { b.z = 0; b.vz = -b.vz * BALL.bounce; if (Math.abs(b.vz) < 0.8) b.vz = 0; }
  // Friction, and puddles kill pace and nudge the ball sideways.
  const puddle = b.z < 4 ? inPuddle(w, b.x, b.y) : null;
  const fr = puddle ? BALL.puddleFriction : BALL.friction;
  b.vx *= fr; b.vy *= fr;
  if (puddle) {
    b.vx += (w.rng.next() - 0.5) * BALL.puddleDeflect * 2;
    b.vy += (w.rng.next() - 0.5) * BALL.puddleDeflect * 2;
  }
  if (Math.hypot(b.vx, b.vy) < 0.08) { b.vx = 0; b.vy = 0; }
  b.trail.push({ x: b.x, y: b.y });
  if (b.trail.length > BALL.trail) b.trail.shift();

  // Goal or out of bounds, only once the ball is actually moving out.
  const mouth = goalMouthY();
  const inMouth = b.y > mouth.top && b.y < mouth.bot;
  if (b.x < PITCH.x - 2) {
    if (inMouth && b.z < 55) { scoreGoal(w, w.half === 1 ? 'away' : 'home'); return; }
    if (inMouth && b.z >= 55) { b.x = PITCH.x - 2; b.vx = -b.vx * 0.4; return; } // crossbar
    outOverGoalLine(w, 'left');
    return;
  }
  if (b.x > PITCH.x + PITCH.w + 2) {
    if (inMouth && b.z < 55) { scoreGoal(w, w.half === 1 ? 'home' : 'away'); return; }
    if (inMouth && b.z >= 55) { b.x = PITCH.x + PITCH.w + 2; b.vx = -b.vx * 0.4; return; }
    outOverGoalLine(w, 'right');
    return;
  }
  if (b.y < PITCH.y - 2 || b.y > PITCH.y + PITCH.h + 2) {
    const team = w.lastTouch === 'home' ? 'away' : 'home';
    startSetPiece(w, 'throwin', team, b.x, clamp(b.y, PITCH.y + 20, PITCH.y + PITCH.h - 20));
    return;
  }
  // A free ball is claimed by the first player close enough and slow enough.
  // During the first ticks after a pass, only the passing team can take it.
  if (b.passTicks > 0) b.passTicks--;
  if (b.z < 22 && Math.hypot(b.vx, b.vy) < 10) {
    const taker = nearestPlayer(w, b.x, b.y, null);
    if (taker && dist2(taker.x, taker.y, b.x, b.y) < 22 * 22 &&
        !(b.passTicks > 0 && taker.team !== b.passTeam)) {
      if (taker.role === 'keeper' && Math.hypot(b.vx, b.vy) > 6) {
        w.events.push({ type: 'save', team: taker.team });
        w.excitement = Math.min(1, w.excitement + 0.2);
      }
      b.owner = taker;
      b.vx = 0; b.vy = 0; b.vz = 0;
      w.lastTouch = taker.team;
    }
  }
}

// --- weather -----------------------------------------------------------------

export function stepWeather(w) {
  for (const d of w.drops) {
    d.y += d.speed; d.x += 2.2;
    if (d.y > 800) { d.y = -20; d.x = w.rng.range(-40, 1280); }
    if (d.x > 1300) d.x = -20;
  }
  for (let i = 0; i < WEATHER.splashesPerTick; i++) {
    w.splashes.push({
      x: w.rng.range(PITCH.x, PITCH.x + PITCH.w),
      y: w.rng.range(PITCH.y, PITCH.y + PITCH.h),
      life: WEATHER.splashLife,
    });
  }
  w.splashes = w.splashes.filter((s) => --s.life > 0);
  w.skids = w.skids.filter((s) => --s.life > 0);
  if (w.rng.chance(WEATHER.lightningChance)) w.flash = 9;
  if (w.flash > 0) w.flash--;
  w.excitement = Math.max(0.15, w.excitement - 0.0012);
}

// --- the step ------------------------------------------------------------------

export function stepWorld(w, input = {}) {
  w.tick++;
  stepWeather(w);

  if (w.phase === 'kickoff') {
    if (--w.phaseT <= 0) { w.phase = 'play'; w.events.push({ type: 'whistle', short: true }); }
    return w;
  }
  if (w.phase === 'goal') {
    if (--w.phaseT <= 0) {
      const conceder = w.lastScorer === 'home' ? 'away' : 'home';
      placeKickoff(w, conceder);
      w.phase = 'kickoff';
      w.phaseT = MATCH.kickoffCountdown * 60;
    }
    return w;
  }
  if (w.phase === 'setpiece') {
    if (--w.phaseT <= 0) resolveSetPiece(w);
    return w;
  }
  if (w.phase === 'halftime') {
    if (--w.phaseT <= 0) {
      w.half = 2;
      w.clock = w.halfSeconds * 60;
      placeKickoff(w, 'away');
      w.phase = 'kickoff';
      w.phaseT = MATCH.kickoffCountdown * 60;
    }
    return w;
  }
  if (w.phase !== 'play') return w;

  // Clock.
  w.clock--;
  if (w.clock <= 0) { endHalf(w); return w; }
  if (w.ball.owner) w.stats.possession[w.ball.owner.team]++;

  // The human's player.
  const me = w.players.find((p) => p.team === 'home' && p.idx === w.controlled);
  if (me) {
    if (input.switch) {
      // Next-nearest home outfield player to the ball.
      const mates = w.players.filter((p) => p.team === 'home' && p.role !== 'keeper')
        .sort((a, b) => dist2(a.x, a.y, w.ball.x, w.ball.y) - dist2(b.x, b.y, w.ball.x, w.ball.y));
      const next = mates.find((p) => p.idx !== w.controlled) || mates[0];
      w.controlled = next.idx;
    }
    const cur = w.players.find((p) => p.team === 'home' && p.idx === w.controlled);
    const mx = input.mx || 0, my = input.my || 0;
    const moving = Math.hypot(mx, my) > 0.05;
    const wantSprint = !!input.sprint && cur.stamina > PLAYER.tiredAt && moving;
    if (cur.sliding > 0) {
      cur.sliding--;
      cur.x += cur.slideX * 4.4;
      cur.y += cur.slideY * 4.4;
      cur.vx = cur.slideX * 4.4; cur.vy = cur.slideY * 4.4;
      w.skids.push({ x1: cur.x, y1: cur.y, x2: cur.x - cur.slideX * 14, y2: cur.y - cur.slideY * 14, life: 70 });
      // A slide through the carrier wins the ball.
      if (w.ball.owner && w.ball.owner.team !== 'home' &&
          dist2(cur.x, cur.y, w.ball.owner.x, w.ball.owner.y) < PLAYER.tackleReach * PLAYER.tackleReach) {
        w.ball.owner = null;
        w.ball.vx = cur.slideX * 4; w.ball.vy = cur.slideY * 4;
        w.stats.tackles.home++;
        w.events.push({ type: 'tackle', team: 'home' });
      }
    } else if (moving) {
      const sp = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
      const len = Math.hypot(mx, my);
      cur.vx = (mx / len) * sp; cur.vy = (my / len) * sp;
      cur.x += cur.vx; cur.y += cur.vy;
      cur.stamina = wantSprint
        ? Math.max(0, cur.stamina - PLAYER.sprintDrain)
        : Math.min(PLAYER.staminaMax, cur.stamina + PLAYER.refill);
      if (input.slide) doSlide(w, cur, mx, my);
    } else {
      cur.vx *= 0.7; cur.vy *= 0.7;
      cur.stamina = Math.min(PLAYER.staminaMax, cur.stamina + PLAYER.refill);
    }
    cur.x = clamp(cur.x, PITCH.x - 30, PITCH.x + PITCH.w + 30);
    cur.y = clamp(cur.y, PITCH.y - 30, PITCH.y + PITCH.h + 30);
    // Ball actions, only when I have it.
    if (w.ball.owner === cur) {
      if (input.pass) doPass(w, cur, input.aim || { x: cur.x + attackDir(w, 'home') * 200, y: cur.y });
      else if (input.through) doThroughBall(w, cur);
      else if (input.shoot) doShoot(w, cur, input.shootCharge || 0.5, input.aim);
    }
  }

  // Everyone else plays themselves.
  for (const p of w.players) {
    if (p.team === 'home' && p.idx === w.controlled) continue;
    aiMove(w, p, 1);
    if (p.sliding > 0) { p.sliding--; continue; }
    p.x += p.vx; p.y += p.vy;
    p.x = clamp(p.x, PITCH.x - 34, PITCH.x + PITCH.w + 34);
    p.y = clamp(p.y, PITCH.y - 34, PITCH.y + PITCH.h + 34);
    // Sprinting through a puddle makes a player skid instead of stop.
    if (inPuddle(w, p.x, p.y) && Math.hypot(p.vx, p.vy) > 3.4 && w.rng.chance(0.02)) {
      p.sliding = 10; p.slideX = p.vx / Math.hypot(p.vx, p.vy); p.slideY = p.vy / Math.hypot(p.vx, p.vy);
    }
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.refill * 0.5);
  }

  stepBall(w);
  // Auto-switch: when the ball changes hands, drive the nearest teammate.
  if (!w.ball.owner || w.ball.owner.team === 'away') {
    const mates = w.players.filter((p) => p.team === 'home' && p.role !== 'keeper')
      .sort((a, b) => dist2(a.x, a.y, w.ball.x, w.ball.y) - dist2(b.x, b.y, w.ball.x, w.ball.y));
    if (mates[0] && mates[0].idx !== w.controlled) w.controlled = mates[0].idx;
  }
  return w;
}

// Match clock as "MM:SS" counting down within the half, plus half label.
export function clockText(w) {
  const s = Math.max(0, Math.ceil(w.clock / 60));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function resultText(w) {
  const { home, away } = w.score;
  if (home === away) return 'Honours even in the rain.';
  const winner = home > away ? TEAMS.home.name : TEAMS.away.name;
  return `${winner} take the derby!`;
}
