// Monsoon Derby — audio: everything heard is synthesized live with
// WebAudio. One job: short sounds for game events plus a low rain hiss.
// No audio files, no network, and every call is safe when the browser
// has not unlocked audio yet (or when there is no AudioContext at all).

export function createAudio() {
  let ctx = null;
  let master = null;
  let rainGain = null;
  let rainSrc = null;
  let muted = false;
  let unlocked = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  // Call from the first user gesture; browsers block audio before it.
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
    unlocked = true;
    startRain();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!unlocked || muted) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!unlocked || muted) return;
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = filterFreq || 1200;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start();
  }

  function startRain() {
    if (!unlocked || rainSrc) return;
    const c = ensure();
    if (!c) return;
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Brown-ish noise: cheap low-pass by averaging, sounds like rain.
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    rainSrc = c.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 900;
    filt.Q.value = 0.4;
    rainGain = c.createGain();
    rainGain.gain.value = muted ? 0 : 0.05;
    rainSrc.connect(filt); filt.connect(rainGain); rainGain.connect(master);
    rainSrc.start();
  }

  return {
    unlock,
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
      if (rainGain) rainGain.gain.value = m ? 0 : 0.05;
    },
    isMuted() { return muted; },
    whistle(long) {
      // A pea whistle: two sharp blasts, or one long one.
      tone(2350, long ? 0.7 : 0.16, 'square', 0.12);
      if (!long) setTimeout(() => tone(2350, 0.16, 'square', 0.12), 190);
      else setTimeout(() => tone(2350, 0.5, 'square', 0.12), 750);
    },
    kick(power) {
      // A thump: low sine dropping fast, plus a little noise.
      tone(150, 0.12, 'sine', 0.25 + power * 0.3, 55);
      noiseBurst(0.05, 0.1 + power * 0.12, 900);
    },
    save() {
      tone(520, 0.1, 'triangle', 0.16, 780);
      noiseBurst(0.12, 0.12, 2500);
    },
    tackle() {
      noiseBurst(0.09, 0.14, 700);
    },
    roar(seconds) {
      // The crowd: filtered noise swelling, then fading.
      if (!unlocked || muted) return;
      const c = ensure();
      if (!c) return;
      const dur = seconds || 2.5;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.min(1, i / (c.sampleRate * 0.25)) * (1 - i / len);
        data[i] = (Math.random() * 2 - 1) * env * 0.5;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filt = c.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 650;
      filt.Q.value = 0.6;
      const g = c.createGain();
      g.gain.value = 0.5;
      src.connect(filt); filt.connect(g); g.connect(master);
      src.start();
    },
  };
}
