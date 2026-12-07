// Monsoon Derby — main: the game loop, the screens, and the wiring.
// One job: own the frame, step the world at a fixed 1/60 s, drain its
// events into sound and banners, and hand the canvas to render.js.
// `?seed=N` fixes the match; `?shot=start|play|end` stages a screenshot
// scene and sets window.__shotReady once it has been drawn.

import { createWorld, stepWorld, stepWeather } from './world.js';
import { drawGame } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot, autopilotInput } from './shots.js';
import { FORMATION_ORDER, PRESS_ORDER, MATCH } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

const input = createInput(canvas);
const audio = createAudio();

let formation = 'balanced';
let press = 'high';
let halfSeconds = MATCH.halfSeconds;
let screen = 'title';      // title | tactics | match
let paused = false;
let world = createWorld(seed, { formation, press, halfSeconds });
window.__world = world;

if (shot) {
  // Screenshot mode: skip the menus, stage the scene, play it live.
  // The start shot shows the title screen over the lined-up teams.
  screen = shot === 'start' ? 'title' : 'match';
  stageShot(world, shot);
}

// Drain the world's event queue into sound + crowd + status text.
function drainEvents() {
  for (const ev of world.events) {
    if (ev.type === 'kick') audio.kick(ev.power || 0.5);
    else if (ev.type === 'whistle') audio.whistle(ev.long);
    else if (ev.type === 'save') audio.save();
    else if (ev.type === 'tackle') audio.tackle();
    else if (ev.type === 'goal') audio.roar(3);
  }
  world.events.length = 0;
  const score = `${world.score.home} — ${world.score.away}`;
  statusEl.textContent = `Monsoon Derby: Rain City Rovers ${score} Harbour Lights, ` +
    `${world.half === 1 ? 'first' : 'second'} half. ${world.phase}.`;
}

function restartMatch() {
  world = createWorld(seed, { formation, press, halfSeconds });
  window.__world = world;
  if (shot) stageShot(world, shot);
  screen = 'match';
  paused = false;
}

function handleScreenKeys() {
  if (input.wasPressed('Enter')) {
    audio.unlock();
    if (screen === 'title') screen = 'tactics';
    else if (screen === 'tactics') restartMatch();
  }
  if (screen === 'tactics') {
    if (input.wasPressed('Digit1')) formation = FORMATION_ORDER[0];
    if (input.wasPressed('Digit2')) formation = FORMATION_ORDER[1];
    if (input.wasPressed('Digit3')) formation = FORMATION_ORDER[2];
    if (input.wasPressed('Tab')) {
      press = press === PRESS_ORDER[0] ? PRESS_ORDER[1] : PRESS_ORDER[0];
    }
    if (input.wasPressed('KeyT')) {
      halfSeconds = halfSeconds === 90 ? 45 : 90;
    }
  }
  if (screen === 'match') {
    if (input.wasPressed('KeyP')) paused = !paused;
    if (input.wasPressed('KeyM')) audio.setMuted(!audio.isMuted());
    if (input.wasPressed('KeyR')) restartMatch();
  }
}

// Fixed timestep: the world always steps at 60 Hz, however fast or slow
// the display refreshes, so a match plays the same on any screen.
const STEP = 1000 / 60;
let last = performance.now();
let acc = 0;
let shotReady = false;

function frame(now) {
  requestAnimationFrame(frame);
  handleScreenKeys();
  const dt = Math.min(250, now - last);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    acc -= STEP;
    steps++;
    if (screen === 'match' && !paused) {
      const inp = shot && shot !== 'start' ? autopilotInput(world) : input.read();
      stepWorld(world, inp);
      drainEvents();
    } else {
      // Menus still rain: step the weather without the match.
      stepWeather(world);
      world.tick++;
    }
  }
  drawGame(ctx, world, { screen, formation, press, paused });
  if (shot && !shotReady) {
    shotReady = true;
    window.__shotReady = true;
  }
}

requestAnimationFrame(frame);
