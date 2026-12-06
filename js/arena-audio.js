/**
 * Zero-dependency Web Audio synth SFX for Kinboard Arena.
 * Gives every card cast, hit, shield block, Boss break, and victory tactile punch.
 */
let ctx = null;
let muted = false;
let masterVolume = 0.85;

function audioCtx() {
  if (muted || masterVolume <= 0 || typeof window === "undefined") return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function isMuted() {
  return muted;
}

export function setMuted(val) {
  muted = Boolean(val);
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function getVolume() {
  return masterVolume;
}

export function setVolume(val) {
  const n = Number(val);
  masterVolume = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.85;
  return masterVolume;
}

function tone(freq, duration, { type = "triangle", gain = 0.14, slide = null, delay = 0 } = {}) {
  const c = audioCtx();
  if (!c) return;
  const peak = Math.max(0.0002, gain * masterVolume);
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const vol = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), now + duration);
  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(peak, now + 0.015);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(vol);
  vol.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(kind) {
  if (kind === "card") {
    tone(420, 0.09, { type: "sine", gain: 0.08, slide: 680 });
  } else if (kind === "slash") {
    tone(260, 0.14, { type: "sawtooth", gain: 0.12, slide: 75 });
    tone(620, 0.08, { type: "triangle", gain: 0.08, slide: 180, delay: 0.02 });
  } else if (kind === "heavy") {
    tone(140, 0.24, { type: "sawtooth", gain: 0.18, slide: 42 });
    tone(320, 0.16, { type: "square", gain: 0.09, slide: 90, delay: 0.03 });
  } else if (kind === "shield") {
    tone(520, 0.14, { type: "triangle", gain: 0.12, slide: 780 });
    tone(780, 0.18, { type: "sine", gain: 0.1, delay: 0.06 });
  } else if (kind === "break") {
    tone(190, 0.28, { type: "sawtooth", gain: 0.18, slide: 55 });
    tone(880, 0.22, { type: "triangle", gain: 0.12, slide: 440, delay: 0.04 });
    tone(1180, 0.24, { type: "sine", gain: 0.1, delay: 0.1 });
  } else if (kind === "boss-hit") {
    tone(110, 0.26, { type: "sawtooth", gain: 0.16, slide: 45 });
    tone(75, 0.3, { type: "triangle", gain: 0.18, slide: 36, delay: 0.04 });
  } else if (kind === "heal") {
    tone(440, 0.14, { type: "sine", gain: 0.1 });
    tone(554, 0.14, { type: "sine", gain: 0.1, delay: 0.08 });
    tone(659, 0.22, { type: "sine", gain: 0.12, delay: 0.16 });
  } else if (kind === "victory") {
    [523, 659, 784, 1046].forEach((f, i) => {
      tone(f, 0.26, { type: "triangle", gain: 0.12, delay: i * 0.1 });
    });
  } else if (kind === "slam") {
    tone(128, 0.18, { type: "triangle", gain: 0.2, slide: 46 });
    tone(220, 0.09, { type: "sawtooth", gain: 0.07, slide: 80, delay: 0.01 });
  } else if (kind === "skill") {
    tone(520, 0.12, { type: "sine", gain: 0.11, slide: 840 });
    tone(780, 0.18, { type: "triangle", gain: 0.1, slide: 1120, delay: 0.06 });
  } else if (kind === "shatter") {
    tone(95, 0.45, { type: "sawtooth", gain: 0.22, slide: 32 });
    [940, 720, 1280, 610, 1050].forEach((f, i) => {
      tone(f, 0.14, { type: "square", gain: 0.06, slide: f * 0.45, delay: 0.03 + i * 0.045 });
    });
  } else if (kind === "fanfare") {
    [392, 523, 659, 784, 1046].forEach((f, i) => {
      tone(f, 0.42, { type: "triangle", gain: 0.14, delay: i * 0.11 });
      tone(f * 0.5, 0.42, { type: "sine", gain: 0.09, delay: i * 0.11 });
    });
  }
}
