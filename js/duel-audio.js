/**
 * Kinboard Duel — High-Precision Orchestral & Foley Web Audio Engine.
 * Zero external assets, zero build step, cinema-grade audio pipeline:
 * - Procedural 2.4s Stereo Concert-Hall Convolution Reverb (`ConvolverNode`)
 * - Master DynamicsCompressor bus (separate BGM & SFX gain control, zero clipping)
 * - Dual Dynamic BGM Sequencer: Calm Mythic Sanctuary (`lobby`) & Epic Duel (`battle`)
 * - Layered Foley Attack SFX (blade whoosh + sub-bass impact + steel/bronze shield clang)
 * - Multi-Movement 4.5s Orchestral Victory Fanfare (timpani + brass + harp glissando + choir pad)
 * - Turn Countdown Burning-Fuse Ticks (`rope-tick` / `rope-urgent`)
 */

let ctx = null;
let masterComp = null;
let sfxGain = null;
let bgmGain = null;
let reverbNode = null;
let reverbReturn = null;
let noiseBuffer = null;

let muted = false;
let sfxVolume = 0.85;
let bgmVolume = 0.45;
let bgmEnabled = true;

let desiredScene = "lobby"; // "lobby" | "battle" | "silent"
let activeScene = null;
let bgmTimer = null;
let bgmStep = 0;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) {
    ctx = new Ctx();
    setupAudioGraph(ctx);
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

/**
 * Generates a warm 2.4-second stereo concert-hall / marble-temple impulse response.
 */
function buildStereoHallImpulse(ac, duration = 2.4, decay = 2.8) {
  const rate = ac.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ac.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      // Early temple reflections in first 70ms
      let sample = (Math.random() * 2 - 1) * env;
      if (i === Math.floor(rate * (0.018 + ch * 0.005))) sample += 0.55;
      if (i === Math.floor(rate * (0.039 + ch * 0.007))) sample += 0.35;
      if (i === Math.floor(rate * (0.064 + ch * 0.004))) sample += 0.22;
      // Gentle warm low-pass smoothing on reverb tail
      lp = lp * 0.62 + sample * 0.38;
      data[i] = lp;
    }
  }
  return impulse;
}

function buildNoiseBuffer(ac, seconds = 1.5) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function setupAudioGraph(ac) {
  masterComp = ac.createDynamicsCompressor();
  masterComp.threshold.value = -12;
  masterComp.knee.value = 18;
  masterComp.ratio.value = 6;
  masterComp.attack.value = 0.004;
  masterComp.release.value = 0.18;
  masterComp.connect(ac.destination);

  reverbNode = ac.createConvolver();
  reverbNode.buffer = buildStereoHallImpulse(ac, 2.4, 2.7);
  reverbReturn = ac.createGain();
  reverbReturn.gain.value = 0.42;
  reverbNode.connect(reverbReturn);
  reverbReturn.connect(masterComp);

  sfxGain = ac.createGain();
  sfxGain.connect(masterComp);

  bgmGain = ac.createGain();
  bgmGain.connect(masterComp);

  noiseBuffer = buildNoiseBuffer(ac, 1.5);
  applyBusVolumes();
}

function applyBusVolumes() {
  if (!ctx || !sfxGain || !bgmGain) return;
  const now = ctx.currentTime;
  const targetSfx = muted ? 0.0001 : Math.max(0.0001, sfxVolume);
  const targetBgm = muted || !bgmEnabled ? 0.0001 : Math.max(0.0001, bgmVolume * 0.52);
  sfxGain.gain.setTargetAtTime(targetSfx, now, 0.03);
  bgmGain.gain.setTargetAtTime(targetBgm, now, 0.08);
}

function routeVoice(ac, node, bus, { pan = 0, wet = 0.28 } = {}) {
  let out = node;
  if (typeof ac.createStereoPanner === "function" && pan !== 0) {
    const panner = ac.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(panner);
    out = panner;
  }
  out.connect(bus);
  if (reverbNode && wet > 0) {
    const send = ac.createGain();
    send.gain.value = wet;
    out.connect(send);
    send.connect(reverbNode);
  }
}

// ==========================================================================
// ORCHESTRAL & PHYSICAL INSTRUMENT VOICES
// ==========================================================================

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Concert Harp / Lyre plucked string with warm harmonic brightness decay */
function playHarp(ac, bus, midi, startTime, { dur = 1.35, amp = 0.14, pan = 0, wet = 0.55 } = {}) {
  const freq = midiToHz(midi);
  const lpf = ac.createBiquadFilter();
  lpf.type = "lowpass";
  lpf.frequency.setValueAtTime(Math.min(5200, freq * 7), startTime);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), startTime + dur * 0.85);
  lpf.Q.value = 1.2;

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(amp, startTime + 0.009);
  env.gain.exponentialRampToValueAtTime(amp * 0.28, startTime + dur * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  const o1 = ac.createOscillator();
  o1.type = "triangle";
  o1.frequency.setValueAtTime(freq, startTime);
  const o2 = ac.createOscillator();
  o2.type = "sine";
  o2.frequency.setValueAtTime(freq * 2, startTime);
  const g2 = ac.createGain();
  g2.gain.value = 0.35;

  o1.connect(lpf);
  o2.connect(g2);
  g2.connect(lpf);
  lpf.connect(env);
  routeVoice(ac, env, bus, { pan, wet });

  o1.start(startTime);
  o2.start(startTime);
  o1.stop(startTime + dur + 0.05);
  o2.stop(startTime + dur + 0.05);
}

/** Lush Mythic String Ensemble Pad (detuned bowed pair through warm LPF) */
function playStringPad(ac, bus, midi, startTime, { dur = 2.4, amp = 0.09, pan = 0, wet = 0.52, attack = 0.35 } = {}) {
  const freq = midiToHz(midi);
  const lpf = ac.createBiquadFilter();
  lpf.type = "lowpass";
  lpf.frequency.setValueAtTime(750, startTime);
  lpf.frequency.linearRampToValueAtTime(1650, startTime + Math.min(attack * 1.5, dur * 0.5));
  lpf.frequency.linearRampToValueAtTime(920, startTime + dur);
  lpf.Q.value = 0.8;

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(amp, startTime + attack);
  env.gain.setValueAtTime(amp * 0.88, startTime + Math.max(attack + 0.05, dur * 0.7));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  [-6, 6].forEach((cents) => {
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, startTime);
    osc.detune.setValueAtTime(cents, startTime);
    osc.connect(lpf);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.06);
  });

  lpf.connect(env);
  routeVoice(ac, env, bus, { pan, wet });
}

/** Heroic Orchestral Brass / French Horn with classic filter bloom */
function playBrass(ac, bus, midi, startTime, { dur = 0.75, amp = 0.16, pan = 0, wet = 0.48, attack = 0.055 } = {}) {
  const freq = midiToHz(midi);
  const lpf = ac.createBiquadFilter();
  lpf.type = "lowpass";
  lpf.frequency.setValueAtTime(360, startTime);
  lpf.frequency.exponentialRampToValueAtTime(Math.min(3400, freq * 5.2), startTime + attack + 0.06);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(850, freq * 2.4), startTime + dur);
  lpf.Q.value = 1.6;

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(amp, startTime + attack);
  env.gain.setValueAtTime(amp * 0.86, startTime + Math.max(attack + 0.04, dur * 0.72));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  [-5, 0, 5].forEach((cents, idx) => {
    const osc = ac.createOscillator();
    osc.type = idx === 1 ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(freq, startTime);
    osc.detune.setValueAtTime(cents, startTime);
    osc.connect(lpf);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.05);
  });

  lpf.connect(env);
  routeVoice(ac, env, bus, { pan, wet });
}

/** Orchestral War Timpani (pitched drum drop + mallet thud) */
function playTimpani(ac, bus, midi, startTime, { dur = 0.55, amp = 0.24, pan = 0, wet = 0.36 } = {}) {
  const freq = midiToHz(midi);
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq * 1.48, startTime);
  osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.045);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.94, startTime + dur);

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(amp, startTime + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  osc.connect(env);
  routeVoice(ac, env, bus, { pan, wet });
  osc.start(startTime);
  osc.stop(startTime + dur + 0.04);

  // Felt mallet strike
  if (noiseBuffer) {
    const ns = ac.createBufferSource();
    ns.buffer = noiseBuffer;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(240, startTime);
    bp.Q.value = 1.4;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(amp * 0.45, startTime);
    ng.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.06);
    ns.connect(bp);
    bp.connect(ng);
    routeVoice(ac, ng, bus, { pan, wet: wet * 0.6 });
    ns.start(startTime);
    ns.stop(startTime + 0.08);
  }
}

/** Formant-Filtered Angelic Choir Pad ("Ah" vowel) for Grand Victory */
function playChoirChord(ac, bus, midiList, startTime, { dur = 2.9, amp = 0.12, wet = 0.72 } = {}) {
  for (let i = 0; i < midiList.length; i += 1) {
    const freq = midiToHz(midiList[i]);
    const pan = (i / Math.max(1, midiList.length - 1) - 0.5) * 0.7;

    const src = ac.createOscillator();
    src.type = "sawtooth";
    src.frequency.setValueAtTime(freq, startTime);

    const f1 = ac.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.value = 730;
    f1.Q.value = 4.2;

    const f2 = ac.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.value = 1120;
    f2.Q.value = 5.0;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(amp, startTime + 0.45);
    env.gain.setValueAtTime(amp * 0.85, startTime + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(f1);
    src.connect(f2);
    f1.connect(env);
    f2.connect(env);
    routeVoice(ac, env, bus, { pan, wet });

    src.start(startTime);
    src.stop(startTime + dur + 0.06);
  }
}

/** Filtered Noise Burst Helper for Foley whooshes, crashes & cymbals */
function playNoiseSweep(ac, bus, startTime, {
  dur = 0.16,
  freqStart = 2400,
  freqEnd = 450,
  filterType = "bandpass",
  q = 1.6,
  amp = 0.25,
  attack = 0.006,
  pan = 0,
  wet = 0.25,
} = {}) {
  if (!noiseBuffer) return;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const flt = ac.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(freqStart, startTime);
  flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + dur);
  flt.Q.value = q;

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(amp, startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

  src.connect(flt);
  flt.connect(env);
  routeVoice(ac, env, bus, { pan, wet });
  src.start(startTime);
  src.stop(startTime + dur + 0.04);
}

// ==========================================================================
// DYNAMIC DUAL-SCENE BGM SEQUENCER
// ==========================================================================

const LOBBY_CHORDS = [
  { bass: 50, pad: [57, 62, 65, 69], arp: [62, 65, 69, 74, 72, 69, 65, 69] }, // Dm9
  { bass: 46, pad: [53, 58, 62, 65], arp: [58, 62, 65, 70, 69, 65, 62, 65] }, // Bbmaj7
  { bass: 48, pad: [55, 60, 64, 67], arp: [60, 64, 67, 72, 74, 72, 67, 64] }, // C6
  { bass: 45, pad: [52, 57, 60, 64], arp: [57, 60, 64, 69, 67, 64, 60, 64] }, // Am7
];

const BATTLE_BARS = [
  { root: 38, ost: [50, 50, 53, 50, 55, 50, 53, 52], brass: [62, null, null, 65, 69, null, 67, null] }, // Dm
  { root: 34, ost: [46, 46, 50, 46, 53, 46, 50, 48], brass: [65, null, null, 62, 70, null, 69, null] }, // Bb
  { root: 36, ost: [48, 48, 52, 48, 55, 48, 52, 50], brass: [67, null, 69, 72, 74, null, 72, null] }, // C
  { root: 33, ost: [45, 45, 48, 45, 52, 45, 50, 48], brass: [69, null, 67, 65, 64, null, 62, null] }, // A/Am
];

function tickBgm() {
  if (!ctx || !bgmGain || muted || !bgmEnabled || desiredScene === "silent") return;
  if (ctx.state !== "running") return;

  const now = ctx.currentTime + 0.04;
  if (desiredScene === "lobby") {
    const barIdx = Math.floor(bgmStep / 8) % LOBBY_CHORDS.length;
    const beatInBar = bgmStep % 8;
    const ch = LOBBY_CHORDS[barIdx];

    if (beatInBar === 0) {
      playStringPad(ctx, bgmGain, ch.bass, now, { dur: 3.3, amp: 0.085, pan: -0.2, wet: 0.58, attack: 0.55 });
      ch.pad.forEach((m, i) => {
        playStringPad(ctx, bgmGain, m, now + i * 0.04, {
          dur: 3.1,
          amp: 0.048,
          pan: (i - 1.5) * 0.25,
          wet: 0.62,
          attack: 0.5,
        });
      });
    }
    const harpMidi = ch.arp[beatInBar];
    playHarp(ctx, bgmGain, harpMidi, now, {
      dur: 1.5,
      amp: beatInBar % 4 === 0 ? 0.11 : 0.075,
      pan: ((beatInBar % 4) - 1.5) * 0.22,
      wet: 0.6,
    });
    // Occasional high temple shimmer bell
    if (beatInBar === 6 && barIdx % 2 === 0) {
      playHarp(ctx, bgmGain, harpMidi + 12, now + 0.02, { dur: 1.8, amp: 0.055, pan: 0.35, wet: 0.72 });
    }
    bgmStep += 1;
  } else if (desiredScene === "battle") {
    const barIdx = Math.floor(bgmStep / 8) % BATTLE_BARS.length;
    const stepInBar = bgmStep % 8;
    const bar = BATTLE_BARS[barIdx];

    // Driving war timpani on strong beats
    if (stepInBar === 0 || stepInBar === 4 || stepInBar === 6) {
      playTimpani(ctx, bgmGain, bar.root, now, {
        dur: stepInBar === 0 ? 0.48 : 0.32,
        amp: stepInBar === 0 ? 0.2 : 0.13,
        pan: stepInBar === 6 ? 0.25 : -0.15,
        wet: 0.35,
      });
    }
    // Pulsing rhythmic low cello/string ostinato
    playHarp(ctx, bgmGain, bar.ost[stepInBar], now, {
      dur: 0.42,
      amp: stepInBar % 2 === 0 ? 0.105 : 0.07,
      pan: -0.25,
      wet: 0.32,
    });
    // Sustained low tension pad on bar downbeat
    if (stepInBar === 0) {
      playStringPad(ctx, bgmGain, bar.root + 12, now, { dur: 1.9, amp: 0.075, pan: 0.2, wet: 0.45, attack: 0.18 });
      playStringPad(ctx, bgmGain, bar.root + 19, now, { dur: 1.9, amp: 0.055, pan: -0.2, wet: 0.45, attack: 0.22 });
    }
    // Heroic French Horn / Brass melody phrases
    const brassNote = bar.brass[stepInBar];
    if (brassNote != null) {
      playBrass(ctx, bgmGain, brassNote, now, {
        dur: 0.56,
        amp: 0.095,
        pan: 0.18,
        wet: 0.48,
        attack: 0.045,
      });
    }
    bgmStep += 1;
  }
}

function restartBgmLoop() {
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
  activeScene = desiredScene;
  if (desiredScene === "silent" || muted || !bgmEnabled) return;
  const intervalMs = desiredScene === "battle" ? 250 : 395; // 120 BPM 8ths vs 76 BPM 8ths
  bgmStep = 0;
  tickBgm();
  bgmTimer = setInterval(tickBgm, intervalMs);
}

export function setBgmScene(scene = "lobby") {
  desiredScene = scene;
  if (!ctx) return; // Will start automatically on first user gesture
  if (scene !== activeScene) {
    restartBgmLoop();
  }
}

export function unlockAudioOnGesture() {
  const ac = getAudioContext();
  if (!ac) return;
  applyBusVolumes();
  if (desiredScene !== "silent" && !bgmTimer && !muted && bgmEnabled) {
    restartBgmLoop();
  }
}

// ==========================================================================
// COMBAT FOLEY, UI & GRAND VICTORY SFX
// ==========================================================================

export function playSfx(name) {
  if (muted) return;
  const ac = getAudioContext();
  if (!ac || !sfxGain) return;
  const now = ac.currentTime;

  switch (name) {
    case "card": {
      // Crisp parchment card flick + soft crystalline chime
      playNoiseSweep(ac, sfxGain, now, {
        dur: 0.075, freqStart: 3200, freqEnd: 1100, q: 1.8, amp: 0.18, wet: 0.15,
      });
      playHarp(ac, sfxGain, 74, now + 0.01, { dur: 0.22, amp: 0.08, wet: 0.3 });
      break;
    }

    case "slam": {
      // Heavy marble unit drop onto temple board
      playTimpani(ac, sfxGain, 43, now, { dur: 0.36, amp: 0.34, wet: 0.38 });
      playNoiseSweep(ac, sfxGain, now, {
        dur: 0.09, freqStart: 620, freqEnd: 120, filterType: "lowpass", q: 1.0, amp: 0.28, wet: 0.25,
      });
      break;
    }

    case "attack-light":
    case "slash": {
      // Completely reworked physical blade strike: sharp air whoosh + solid punch + steel ring
      playNoiseSweep(ac, sfxGain, now, {
        dur: 0.11, freqStart: 3600, freqEnd: 520, q: 2.2, amp: 0.26, pan: -0.15, wet: 0.22,
      });
      // Visceral low impact punch at 0.035s
      const punch = ac.createOscillator();
      punch.type = "triangle";
      punch.frequency.setValueAtTime(145, now + 0.032);
      punch.frequency.exponentialRampToValueAtTime(38, now + 0.19);
      const pg = ac.createGain();
      pg.gain.setValueAtTime(0.0001, now + 0.03);
      pg.gain.linearRampToValueAtTime(0.42, now + 0.038);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      punch.connect(pg);
      routeVoice(ac, pg, sfxGain, { pan: 0.08, wet: 0.28 });
      punch.start(now + 0.03);
      punch.stop(now + 0.24);
      // Crisp forged-steel contact transient
      playNoiseSweep(ac, sfxGain, now + 0.034, {
        dur: 0.065, freqStart: 4800, freqEnd: 1600, filterType: "highpass", q: 0.9, amp: 0.24, pan: 0.12, wet: 0.35,
      });
      [1520, 2340].forEach((hz, i) => {
        const ring = ac.createOscillator();
        ring.type = "sine";
        ring.frequency.setValueAtTime(hz, now + 0.035);
        const rg = ac.createGain();
        rg.gain.setValueAtTime(0.09 / (i + 1), now + 0.035);
        rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        ring.connect(rg);
        routeVoice(ac, rg, sfxGain, { pan: 0.15, wet: 0.45 });
        ring.start(now + 0.035);
        ring.stop(now + 0.21);
      });
      break;
    }

    case "attack-heavy":
    case "heavy": {
      // Colossal mythic heavy slam: deep blade cleave + thunderous sub-bass + resonant bronze crash
      playNoiseSweep(ac, sfxGain, now, {
        dur: 0.15, freqStart: 2800, freqEnd: 280, q: 1.5, amp: 0.34, pan: -0.1, wet: 0.3,
      });
      playTimpani(ac, sfxGain, 36, now + 0.03, { dur: 0.52, amp: 0.48, wet: 0.42 });
      const sub = ac.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(125, now + 0.035);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.34);
      const sg = ac.createGain();
      sg.gain.setValueAtTime(0.45, now + 0.035);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      sub.connect(sg);
      routeVoice(ac, sg, sfxGain, { wet: 0.3 });
      sub.start(now + 0.035);
      sub.stop(now + 0.38);
      // Heavy metallic cleave burst
      playNoiseSweep(ac, sfxGain, now + 0.04, {
        dur: 0.16, freqStart: 3600, freqEnd: 700, filterType: "bandpass", q: 1.1, amp: 0.32, wet: 0.48,
      });
      [420, 638, 912].forEach((hz, i) => {
        const cl = ac.createOscillator();
        cl.type = "triangle";
        cl.frequency.setValueAtTime(hz, now + 0.04);
        const cg = ac.createGain();
        cg.gain.setValueAtTime(0.11 / (i + 1), now + 0.04);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
        cl.connect(cg);
        routeVoice(ac, cg, sfxGain, { pan: (i - 1) * 0.25, wet: 0.55 });
        cl.start(now + 0.04);
        cl.stop(now + 0.35);
      });
      break;
    }

    case "attack-shield": {
      // Resonant ancient bronze Taunt shield clang!
      playTimpani(ac, sfxGain, 45, now, { dur: 0.25, amp: 0.26, wet: 0.35 });
      [520, 790, 1110, 1515].forEach((hz, i) => {
        const osc = ac.createOscillator();
        osc.type = i % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(hz, now + 0.01);
        osc.frequency.exponentialRampToValueAtTime(hz * 0.98, now + 0.38);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.14 / (i * 0.5 + 1), now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
        osc.connect(g);
        routeVoice(ac, g, sfxGain, { pan: (i - 1.5) * 0.2, wet: 0.55 });
        osc.start(now + 0.01);
        osc.stop(now + 0.42);
      });
      break;
    }

    case "death-shatter":
    case "shatter": {
      // Marble / spirit shatter burst
      playTimpani(ac, sfxGain, 38, now, { dur: 0.45, amp: 0.38, wet: 0.5 });
      playNoiseSweep(ac, sfxGain, now + 0.02, {
        dur: 0.28, freqStart: 5400, freqEnd: 650, filterType: "bandpass", q: 1.2, amp: 0.3, wet: 0.6,
      });
      [880, 1175, 1480, 1975].forEach((hz, i) => {
        playHarp(ac, sfxGain, 69 + i * 3, now + 0.02 + i * 0.025, { dur: 0.28, amp: 0.07, pan: (i - 1.5) * 0.3, wet: 0.55 });
      });
      break;
    }

    case "skill": {
      // Mythic divine invocation shimmer
      [62, 69, 74, 78].forEach((m, i) => {
        playHarp(ac, sfxGain, m, now + i * 0.045, { dur: 0.65, amp: 0.13, pan: (i - 1.5) * 0.25, wet: 0.62 });
      });
      break;
    }

    case "heal": {
      [65, 69, 72, 77].forEach((m, i) => {
        playHarp(ac, sfxGain, m, now + i * 0.06, { dur: 0.85, amp: 0.12, pan: (i - 1.5) * 0.2, wet: 0.65 });
      });
      break;
    }

    case "shield": {
      playBrass(ac, sfxGain, 57, now, { dur: 0.36, amp: 0.14, wet: 0.45, attack: 0.03 });
      playHarp(ac, sfxGain, 69, now + 0.04, { dur: 0.45, amp: 0.12, wet: 0.5 });
      break;
    }

    case "break": {
      playBrass(ac, sfxGain, 45, now, { dur: 0.38, amp: 0.18, wet: 0.4, attack: 0.02 });
      playNoiseSweep(ac, sfxGain, now, {
        dur: 0.16, freqStart: 1200, freqEnd: 220, filterType: "lowpass", amp: 0.22, wet: 0.35,
      });
      break;
    }

    case "rope-tick": {
      // Crisp hourglass wood/obsidian tick
      playNoiseSweep(ac, sfxGain, now, {
        dur: 0.032, freqStart: 2200, freqEnd: 1400, q: 4.0, amp: 0.14, wet: 0.2,
      });
      break;
    }

    case "rope-urgent": {
      // Last 5 seconds heartbeat + high metallic chime
      playTimpani(ac, sfxGain, 42, now, { dur: 0.18, amp: 0.22, wet: 0.25 });
      playHarp(ac, sfxGain, 81, now, { dur: 0.2, amp: 0.11, wet: 0.4 });
      break;
    }

    case "victory-fanfare":
    case "fanfare": {
      // GRAND 4.5-SECOND ORCHESTRAL VICTORY MASTERPIECE!
      // 1. Roaring timpani roll + bright shimmer swell
      for (let i = 0; i < 5; i += 1) {
        playTimpani(ac, sfxGain, 38 + (i === 4 ? 7 : 0), now + i * 0.065, {
          dur: 0.28, amp: 0.16 + i * 0.05, pan: (i % 2 === 0 ? -0.2 : 0.2), wet: 0.45,
        });
      }
      playNoiseSweep(ac, sfxGain, now + 0.05, {
        dur: 0.85, freqStart: 1800, freqEnd: 6200, filterType: "bandpass", q: 0.9, amp: 0.16, attack: 0.38, wet: 0.7,
      });

      // 2. Heroic Brass Fanfare motif: D4 -> A4 -> B4 -> soaring D5!
      playBrass(ac, sfxGain, 62, now + 0.24, { dur: 0.3, amp: 0.22, pan: -0.25, wet: 0.55, attack: 0.03 });
      playBrass(ac, sfxGain, 69, now + 0.48, { dur: 0.3, amp: 0.23, pan: 0.2, wet: 0.55, attack: 0.03 });
      playBrass(ac, sfxGain, 71, now + 0.72, { dur: 0.32, amp: 0.24, pan: -0.15, wet: 0.55, attack: 0.03 });

      // 3. Full-orchestra triumphant D Major 9 chord resolution at 1.02s
      playTimpani(ac, sfxGain, 38, now + 1.0, { dur: 1.1, amp: 0.38, wet: 0.55 });
      [50, 62, 66, 69, 74].forEach((m, i) => {
        playBrass(ac, sfxGain, m, now + 1.02, {
          dur: 2.7, amp: 0.16, pan: (i - 2) * 0.25, wet: 0.65, attack: 0.06,
        });
      });
      [50, 57, 62, 66, 74, 78].forEach((m, i) => {
        playStringPad(ac, sfxGain, m, now + 1.05, {
          dur: 3.1, amp: 0.075, pan: (i - 2.5) * 0.22, wet: 0.7, attack: 0.25,
        });
      });

      // 4. Angelic Choir "Ah" Pad swelling over the brass
      playChoirChord(ac, sfxGain, [62, 66, 69, 74], now + 1.18, { dur: 3.0, amp: 0.11, wet: 0.78 });

      // 5. Shimmering Golden Concert Harp Glissando!
      const gliss = [62, 66, 69, 74, 76, 78, 81, 86, 90];
      gliss.forEach((m, i) => {
        playHarp(ac, sfxGain, m, now + 1.12 + i * 0.075, {
          dur: 2.2, amp: 0.125, pan: -0.5 + (i / (gliss.length - 1)), wet: 0.75,
        });
      });
      break;
    }

    case "defeat-elegy":
    case "boss-hit": {
      // Dramatic mythic defeat elegy (somber brass + minor strings + distant timpani toll)
      playTimpani(ac, sfxGain, 38, now, { dur: 0.9, amp: 0.32, wet: 0.55 });
      [50, 53, 57].forEach((m, i) => {
        playStringPad(ac, sfxGain, m, now + 0.05, { dur: 2.4, amp: 0.09, pan: (i - 1) * 0.3, wet: 0.65, attack: 0.2 });
      });
      playBrass(ac, sfxGain, 57, now + 0.15, { dur: 0.65, amp: 0.17, pan: -0.15, wet: 0.55 });
      playBrass(ac, sfxGain, 53, now + 0.75, { dur: 0.75, amp: 0.16, pan: 0.15, wet: 0.58 });
      playBrass(ac, sfxGain, 50, now + 1.35, { dur: 1.4, amp: 0.18, pan: 0, wet: 0.68 });
      break;
    }

    default:
      playHarp(ac, sfxGain, 69, now, { dur: 0.25, amp: 0.09, wet: 0.3 });
      break;
  }
}

// ==========================================================================
// PUBLIC CONTROLS (Mute, SFX Volume, BGM Volume, BGM Toggle)
// ==========================================================================

export function isMuted() {
  return muted;
}

export function setMuted(val) {
  muted = Boolean(val);
  applyBusVolumes();
  if (muted) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  } else if (ctx && bgmEnabled && desiredScene !== "silent" && !bgmTimer) {
    restartBgmLoop();
  }
  return muted;
}

export function toggleMute() {
  return setMuted(!muted);
}

export function setVolume(v) {
  const n = Number(v);
  if (!Number.isNaN(n)) {
    sfxVolume = Math.max(0, Math.min(1, n));
    applyBusVolumes();
  }
  return sfxVolume;
}

export function setBgmVolume(v) {
  const n = Number(v);
  if (!Number.isNaN(n)) {
    bgmVolume = Math.max(0, Math.min(1, n));
    applyBusVolumes();
  }
  return bgmVolume;
}

export function setBgmEnabled(val) {
  bgmEnabled = Boolean(val);
  applyBusVolumes();
  if (!bgmEnabled) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  } else if (ctx && !muted && desiredScene !== "silent" && !bgmTimer) {
    restartBgmLoop();
  }
  return bgmEnabled;
}

export function isBgmEnabled() {
  return bgmEnabled;
}
