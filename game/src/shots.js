// Monsoon Derby — shots: deterministic staged scenes for the three
// screenshots, plus a simple autopilot that plays the match on its own
// so the play scene is a real moment of the game, not a posed picture.
// One job: put the world into a named scene; main.js drives the loop.

import { PITCH } from './config.js';

// Place the world into a staged scene. The world keeps stepping after
// staging, so the ball keeps moving and the rain keeps falling.
export function stageShot(w, name) {
  if (name === 'start') {
    // Title/tactics scene: both teams lined up for kickoff, rain falling.
    w.phase = 'kickoff';
    w.phaseT = 999999;
    w.half = 1;
    w.clock = w.halfSeconds * 60;
    w.score.home = 0; w.score.away = 0;
    return;
  }
  if (name === 'play') {
    // Mid-match: second half, 1-0, a charged shot rising toward goal.
    w.phase = 'play';
    w.half = 2;
    w.clock = 42 * 60;
    w.score.home = 1; w.score.away = 0;
    w.scorers = [{ team: 'home', number: 9, minute: 1 }];
    w.stats.shots.home = 4; w.stats.shots.away = 2;
    w.stats.passes.home = 18; w.stats.passes.away = 14;
    w.stats.possession.home = 2600; w.stats.possession.away = 2100;
    w.excitement = 0.75;
    // A plausible mid-match shape: home pressing up the right.
    const spots = [
      [0.55, 0.30], [0.52, 0.62], [0.70, 0.44], [0.68, 0.72], [0.62, 0.42],
    ];
    w.players.forEach((p) => {
      const i = p.idx;
      const fx = p.team === 'home' ? spots[i][0] : 1 - spots[i][0];
      p.x = PITCH.x + fx * PITCH.w;
      p.y = PITCH.y + spots[i][1] * PITCH.h;
      p.vx = 0; p.vy = 0; p.sliding = 0;
    });
    // The shooter has just struck it from distance: ball rising fast
    // toward the far post, keeper diving across but beaten for pace.
    // (vx 12 stays above the keeper's claim gate of 10, so the shot
    // cannot be caught on its way in — an earlier staging at 9.5 was
    // saved by the keeper before the screenshot landed.)
    const shooter = w.players.find((p) => p.team === 'home' && p.idx === 4);
    const keeper = w.players.find((p) => p.team === 'away' && p.role === 'keeper');
    w.ball.owner = null;
    w.ball.x = shooter.x + 40;
    w.ball.y = shooter.y - 10;
    w.ball.z = 26;
    w.ball.vx = 12;
    w.ball.vy = -0.6;
    w.ball.vz = 3.5;
    w.ball.trail = [];
    for (let i = 10; i >= 1; i--) {
      w.ball.trail.push({ x: w.ball.x - i * 11, y: w.ball.y + i * 1.6 });
    }
    keeper.x = PITCH.x + PITCH.w - 40;
    keeper.y = PITCH.y + PITCH.h / 2 - 40;
    keeper.vx = 3.4; keeper.vy = -2.2;
    w.lastTouch = 'home';
    w.controlled = 4;
    return;
  }
  if (name === 'end') {
    // Full-time: 2-1 to the Rovers, result screen up.
    w.phase = 'fulltime';
    w.half = 2;
    w.clock = 0;
    w.score.home = 2; w.score.away = 1;
    w.scorers = [
      { team: 'home', number: 9, minute: 1 },
      { team: 'away', number: 10, minute: 2 },
      { team: 'home', number: 7, minute: 3 },
    ];
    w.stats.shots.home = 9; w.stats.shots.away = 6;
    w.stats.passes.home = 41; w.stats.passes.away = 35;
    w.stats.possession.home = 5200; w.stats.possession.away = 4600;
    w.excitement = 0.9;
    w.ball.x = PITCH.x + PITCH.w / 2;
    w.ball.y = PITCH.y + PITCH.h / 2;
    w.ball.z = 0; w.ball.vx = 0; w.ball.vy = 0; w.ball.vz = 0;
    w.ball.owner = null;
    w.ball.trail = [];
    return;
  }
}

// Autopilot input for the play scene: the human's player dribbles toward
// goal and shoots, so the scene stays alive while the screenshot is taken.
export function autopilotInput(w) {
  const me = w.players.find((p) => p.team === 'home' && p.idx === w.controlled);
  if (!me || w.phase !== 'play') return { mx: 0, my: 0 };
  const hasBall = w.ball.owner === me;
  const goalX = PITCH.x + PITCH.w;
  const goalY = PITCH.y + PITCH.h / 2;
  let mx = 0, my = 0;
  if (hasBall) {
    const dx = goalX - me.x, dy = goalY - me.y;
    const d = Math.hypot(dx, dy) || 1;
    mx = dx / d; my = dy / d;
    const close = d < 300;
    return { mx, my, sprint: d > 200, shoot: close, shootCharge: 0.85, aim: { x: goalX, y: goalY - 30 } };
  }
  // Chase the ball.
  const dx = w.ball.x - me.x, dy = w.ball.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  return { mx: dx / d, my: dy / d, sprint: d > 120 };
}
