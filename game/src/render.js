// Monsoon Derby — render: everything the player sees, painted on one
// canvas from the world state. One job: turn state into a picture; it
// never changes the world, so a screenshot is just a frame of the game.

import { PITCH, STANDS, TEAMS, VIEW, BALL, PLAYER, STRINGS } from './config.js';
import { clockText, resultText } from './world.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, w) {
  for (const stand of ['top', 'bottom']) {
    const s = STANDS[stand];
    ctx.fillStyle = '#101c33';
    ctx.fillRect(0, s.y, VIEW.w, s.h);
    ctx.fillStyle = '#1b2c4d';
    for (let x = 0; x < VIEW.w; x += 46) {
      ctx.fillRect(x, s.y, 40, 4);
    }
    // Crowd rows: fans sit in two loose rows per stand.
    for (const fan of w.fans) {
      if (fan.stand !== stand) continue;
      const jump = w.excitement > 0.55
        ? Math.abs(Math.sin(w.tick * 0.22 + fan.bob)) * 26 * w.excitement
        : Math.sin(w.tick * 0.05 + fan.bob) * 1.5;
      const fy = fan.y - jump;
      if (fan.umbrella) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.arc(fan.x, fy - 8, 13, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fan.x, fy - 8); ctx.lineTo(fan.x, fy + 4);
        ctx.stroke();
      }
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x, fy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(fan.x, fy - 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx, w) {
  // Mowing stripes, then the wet sheen that says monsoon.
  for (let i = 0; i < PITCH.w / PITCH.stripeW; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2e7d46' : '#276b3c';
    ctx.fillRect(PITCH.x + i * PITCH.stripeW, PITCH.y, PITCH.stripeW, PITCH.h);
  }
  ctx.fillStyle = 'rgba(180, 210, 255, 0.10)';
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Puddles: dark, glossy ellipses that the ball dies in.
  for (const p of w.puddles) {
    ctx.fillStyle = 'rgba(8, 30, 48, 0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 220, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r * 0.8, p.r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Chalk: boundary, halfway line, centre circle, boxes, spots, arcs.
  ctx.strokeStyle = PITCH.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, PITCH.arcR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PITCH.line;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, PITCH.spotR, 0, Math.PI * 2);
  ctx.fill();
  for (const side of ['left', 'right']) {
    const bx = side === 'left' ? PITCH.x : PITCH.x + PITCH.w - PITCH.boxW;
    const by = PITCH.y + (PITCH.h - PITCH.boxH) / 2;
    ctx.strokeRect(bx, by, PITCH.boxW, PITCH.boxH);
    ctx.beginPath();
    ctx.arc(side === 'left' ? PITCH.x : PITCH.x + PITCH.w,
      PITCH.y + PITCH.h / 2, PITCH.arcR * 0.7,
      side === 'left' ? -Math.PI / 3 : Math.PI * 2 / 3,
      side === 'left' ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(side === 'left' ? PITCH.x + 105 : PITCH.x + PITCH.w - 105,
      PITCH.y + PITCH.h / 2, PITCH.spotR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Goals: white posts and a net that reads at a glance.
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? PITCH.x - PITCH.goalW : PITCH.x + PITCH.w;
    const gy = PITCH.y + PITCH.h / 2 - PITCH.goalH / 2;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.fillRect(gx, gy, PITCH.goalW, PITCH.goalH);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, gy + (PITCH.goalH / 4) * i);
      ctx.lineTo(gx + PITCH.goalW, gy + (PITCH.goalH / 4) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, gy, PITCH.goalW, PITCH.goalH);
  }

  // Slide skid marks fade where players went down.
  for (const s of w.skids) {
    ctx.strokeStyle = `rgba(20, 40, 24, ${0.35 * (s.life / 70)})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
}

function drawPlayers(ctx, w) {
  for (const p of w.players) {
    const team = TEAMS[p.team];
    const kit = p.role === 'keeper' ? team.keeperKit : team.kit;
    // Shadow under the player, stretched when sliding.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.r * 0.75, PLAYER.r * (p.sliding > 0 ? 1.35 : 1), 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Direction tick: where the player is heading.
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 0.4) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + (p.vx / sp) * (PLAYER.r + 6), p.y + (p.vy / sp) * (PLAYER.r + 6));
      ctx.stroke();
    }
    // Number.
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // Stamina ring when the player is gassed.
    if (p.stamina < 45) {
      ctx.strokeStyle = p.stamina < 25 ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.r + 5, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
      ctx.stroke();
    }
    // The human's player gets a white ring so the eye finds it.
    if (p.team === 'home' && p.idx === w.controlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.r + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBall(ctx, w) {
  const b = w.ball;
  // Trail: the pass that travels, the shot that rises.
  if (b.trail.length > 1) {
    for (let i = 1; i < b.trail.length; i++) {
      const t = b.trail[i];
      const a = (i / b.trail.length) * 0.45;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Shadow stays on the ground; the ball lifts with z.
  const shadowScale = Math.max(0.45, 1 - b.z / 160);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 3, BALL.r * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - b.z;
  const r = BALL.r * (1 + b.z / 260);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(b.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(b.x - r * 0.3, by - r * 0.25, 2.2, 0, Math.PI * 2);
  ctx.arc(b.x + r * 0.35, by + r * 0.3, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawRain(ctx, w) {
  ctx.strokeStyle = 'rgba(190, 215, 255, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const d of w.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 3, d.y + d.len);
  }
  ctx.stroke();
  // Splash rings where drops land on the pitch.
  for (const s of w.splashes) {
    const age = 1 - s.life / 14;
    ctx.strokeStyle = `rgba(200, 225, 255, ${(0.5 * (1 - age)).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 3 + age * 9, 1.5 + age * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Lightning: a brief wash over everything.
  if (w.flash > 0) {
    ctx.fillStyle = `rgba(220, 235, 255, ${(w.flash / 9 * 0.22).toFixed(2)})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}

function drawHud(ctx, w) {
  const cx = VIEW.w / 2;
  ctx.fillStyle = 'rgba(8, 15, 30, 0.88)';
  rr(ctx, cx - 260, 8, 520, 40, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${TEAMS.home.short} ${w.score.home} — ${w.score.away} ${TEAMS.away.short}`, cx - 40, 28);
  ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(clockText(w), cx + 185, 28);
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'left';
  ctx.fillText(w.half === 1 ? '1st half' : '2nd half', cx + 215, 28);
  // Set-piece hint.
  if (w.phase === 'setpiece' && w.setPiece) {
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    const label = { throwin: 'Throw-in', goalkick: 'Goal kick', corner: 'Corner' }[w.setPiece.kind];
    ctx.fillText(`${label} — ${w.setPiece.team === 'home' ? TEAMS.home.name : TEAMS.away.name}`, cx, 66);
  }
}

function banner(ctx, text, sub, color) {
  ctx.fillStyle = 'rgba(8, 15, 30, 0.82)';
  rr(ctx, VIEW.w / 2 - 300, 300, 600, 110, 16);
  ctx.fill();
  ctx.fillStyle = color || '#fde68a';
  ctx.font = 'bold 52px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.w / 2, 340);
  if (sub) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(sub, VIEW.w / 2, 382);
  }
}

function drawTitle(ctx, w, ui) {
  ctx.fillStyle = 'rgba(8, 15, 30, 0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 84px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(STRINGS.title, VIEW.w / 2, 250);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(STRINGS.subtitle, VIEW.w / 2, 305);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Five-a-side in heavy rain. Puddles slow the ball. The crowd is under umbrellas.', VIEW.w / 2, 345);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press Enter to pick your shape', VIEW.w / 2, 470);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '17px "Segoe UI", system-ui, sans-serif';
  const lines = [
    'WASD / arrows — move · J / click — pass · L — through ball',
    'K / Space — shoot (hold to charge) · Shift — sprint · E — slide tackle',
    'Q — switch player · P — pause · M — mute · R — restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, 540 + i * 30));
}

function drawTactics(ctx, w, ui) {
  ctx.fillStyle = 'rgba(8, 15, 30, 0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(STRINGS.tacticsTitle, VIEW.w / 2, 150);
  const forms = ['attack', 'balanced', 'defend'];
  forms.forEach((key, i) => {
    const y = 230 + i * 90;
    const selected = ui.formation === key;
    ctx.fillStyle = selected ? 'rgba(253, 230, 138, 0.92)' : 'rgba(30, 41, 59, 0.9)';
    rr(ctx, VIEW.w / 2 - 320, y - 32, 640, 64, 12);
    ctx.fill();
    ctx.fillStyle = selected ? '#0f172a' : '#e2e8f0';
    ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${key === 'attack' ? '2-2 Attack' : key === 'balanced' ? '2-1-1 Balanced' : '1-2-1 Defend'}`, VIEW.w / 2 - 290, y + 2);
    ctx.textAlign = 'right';
    ctx.font = '18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(selected ? '◀ selected' : '', VIEW.w / 2 + 290, y + 2);
  });
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '24px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Press: ${ui.press === 'high' ? 'High press' : 'Drop off'}  (Tab to change)`, VIEW.w / 2, 540);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(STRINGS.tacticsHint, VIEW.w / 2, 590);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Enter — kick off', VIEW.w / 2, 660);
}

function drawHalfTime(ctx, w) {
  banner(ctx, STRINGS.halfTime, `${TEAMS.home.short} ${w.score.home} — ${w.score.away} ${TEAMS.away.short} · ends swap · second half next`, '#fde68a');
}

function drawFullTime(ctx, w) {
  banner(ctx, STRINGS.fullTime, resultText(w), '#fde68a');
  const stats = w.stats;
  const possTotal = Math.max(1, stats.possession.home + stats.possession.away);
  const possHome = Math.round((stats.possession.home / possTotal) * 100);
  const lines = [
    `${TEAMS.home.name} ${w.score.home} — ${w.score.away} ${TEAMS.away.name}`,
    `Shots  ${stats.shots.home} — ${stats.shots.away}    Passes  ${stats.passes.home} — ${stats.passes.away}    Possession  ${possHome}% — ${100 - possHome}%`,
    w.scorers.length
      ? 'Scorers: ' + w.scorers.map((s) => `${s.team === 'home' ? TEAMS.home.short : TEAMS.away.short} #${s.number} ${s.minute}'`).join('  ')
      : 'No goals — the rain won.',
    STRINGS.restart,
  ];
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '22px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, 460 + i * 36));
}

export function drawGame(ctx, w, ui) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawStands(ctx, w);
  drawPitch(ctx, w);
  drawPlayers(ctx, w);
  drawBall(ctx, w);
  drawRain(ctx, w);
  drawHud(ctx, w);
  if (w.phase === 'kickoff' && ui.screen === 'match') {
    banner(ctx, STRINGS.kickoff, w.half === 1 ? 'Rain City Rovers kick off' : 'Harbour Lights kick off', '#f8fafc');
  } else if (w.phase === 'goal') {
    const scorer = w.lastScorer === 'home' ? TEAMS.home.name : TEAMS.away.name;
    banner(ctx, STRINGS.goal, `${scorer} — ${TEAMS.home.short} ${w.score.home} — ${w.score.away} ${TEAMS.away.short}`, '#fde68a');
  } else if (w.phase === 'halftime') {
    drawHalfTime(ctx, w);
  } else if (w.phase === 'fulltime') {
    drawFullTime(ctx, w);
  }
  if (ui.screen === 'title') drawTitle(ctx, w, ui);
  else if (ui.screen === 'tactics') drawTactics(ctx, w, ui);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(8, 15, 30, 0.6)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', VIEW.w / 2, VIEW.h / 2);
  }
}
