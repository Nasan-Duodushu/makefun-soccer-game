// Monsoon Derby — input: keyboard + mouse, turned into one small object
// per tick. One job: read the devices, remember edges (a key pressed this
// tick, not held), and charge the shot while the shoot key is held.
// The world never touches the DOM; main.js asks this module instead.

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();   // edge: went down since the last read
  const mouse = { x: 640, y: 400, down: false, clicked: false };
  let shootHeld = 0;           // ticks the shoot key has been held
  let shootReleased = null;    // charge 0..1, set on release, read once

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 800,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyK' || e.code === 'Space') {
      // Release fires the charged shot; a tap is a weak shot.
      shootReleased = Math.min(1, shootHeld / 45);
      shootHeld = 0;
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    mouse.x = p.x; mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  // Read once per tick. Returns the input object the world expects, and
  // clears every edge so a press is never delivered twice.
  function read() {
    let mx = 0, my = 0;
    for (const code of keys) {
      const dir = MOVE_KEYS[code];
      if (dir) { mx += dir[0]; my += dir[1]; }
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }

    const shooting = keys.has('KeyK') || keys.has('Space');
    if (shooting) shootHeld++;

    const out = {
      mx, my,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      pass: pressed.has('KeyJ') || mouse.clicked,
      through: pressed.has('KeyL'),
      shoot: shootReleased !== null,
      shootCharge: shootReleased === null ? 0 : shootReleased,
      slide: pressed.has('KeyE'),
      switch: pressed.has('KeyQ'),
      aim: { x: mouse.x, y: mouse.y },
    };
    pressed.clear();
    mouse.clicked = false;
    shootReleased = null;
    return out;
  }

  // Screen keys, read by main.js outside the tick: Enter, digits, Tab, P, M, R, T.
  function wasPressed(code) {
    if (pressed.has(code)) { pressed.delete(code); return true; }
    return false;
  }
  function anyKey() {
    return pressed.size > 0;
  }

  return { keys, mouse, read, wasPressed, anyKey };
}
