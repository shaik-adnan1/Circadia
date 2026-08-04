/**
 * Audio cues, synthesised. No asset files, so nothing to fail to load offline.
 * Each tier has a recognisably different shape — you should be able to tell a
 * nudge from a breach without looking at the screen.
 */

/** @type {AudioContext|null} */
let ctx = null;

/**
 * Browsers refuse to start an AudioContext before the user has interacted, and
 * complain loudly in the console if you try. So nothing is constructed until a
 * real gesture has happened; until then every cue is silently skipped.
 */
let unlocked = false;

function context() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

/** Call from a user gesture. Safe to call repeatedly. */
export function unlockAudio() {
  unlocked = true;
  const audio = context();
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
}

/**
 * Arms the first gesture anywhere in the app to unlock audio, so reminders can
 * make a sound without every button having to remember to do this.
 * @returns {() => void} cleanup
 */
export function primeAudioOnFirstGesture() {
  if (typeof window === 'undefined') return () => {};
  const events = ['pointerdown', 'keydown', 'touchstart'];
  const onGesture = () => {
    unlockAudio();
    events.forEach((name) => window.removeEventListener(name, onGesture));
  };
  events.forEach((name) => window.addEventListener(name, onGesture, { passive: true }));
  return () => events.forEach((name) => window.removeEventListener(name, onGesture));
}

/**
 * @param {Object} note
 * @param {number} note.freq
 * @param {number} note.start seconds from now
 * @param {number} note.dur
 * @param {number} note.gain
 * @param {OscillatorType} note.type
 */
function tone(audio, { freq, start, dur, gain, type = 'sine' }) {
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  const at = audio.currentTime + start;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);

  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);

  osc.connect(amp).connect(audio.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

const CUES = {
  // Quiet two-note chime, up.
  nudge: [
    { freq: 784, start: 0, dur: 0.18, gain: 0.05 },
    { freq: 1047, start: 0.13, dur: 0.26, gain: 0.045 },
  ],
  // Louder, insistent, three beats.
  start: [
    { freq: 660, start: 0, dur: 0.14, gain: 0.11, type: 'triangle' },
    { freq: 660, start: 0.18, dur: 0.14, gain: 0.11, type: 'triangle' },
    { freq: 880, start: 0.36, dur: 0.3, gain: 0.12, type: 'triangle' },
  ],
  // Falling pair — something has slipped.
  drift: [
    { freq: 523, start: 0, dur: 0.24, gain: 0.1, type: 'square' },
    { freq: 392, start: 0.22, dur: 0.34, gain: 0.09, type: 'square' },
  ],
  // Low, flat, four beats. Unpleasant on purpose.
  breach: [
    { freq: 220, start: 0, dur: 0.2, gain: 0.14, type: 'sawtooth' },
    { freq: 220, start: 0.24, dur: 0.2, gain: 0.14, type: 'sawtooth' },
    { freq: 208, start: 0.48, dur: 0.2, gain: 0.14, type: 'sawtooth' },
    { freq: 196, start: 0.72, dur: 0.44, gain: 0.13, type: 'sawtooth' },
  ],
  // Single clear bell for fixed alarms and prayer times.
  alarm: [
    { freq: 1175, start: 0, dur: 0.5, gain: 0.09 },
    { freq: 1568, start: 0.06, dur: 0.4, gain: 0.05 },
  ],
  // Short affirmative tick when a block completes.
  complete: [{ freq: 1319, start: 0, dur: 0.12, gain: 0.06 }],
};

/**
 * @param {'nudge'|'start'|'drift'|'breach'|'alarm'|'complete'} tier
 */
export function playCue(tier) {
  if (!unlocked) return;
  const audio = context();
  if (!audio) return;
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  const notes = CUES[tier];
  if (!notes) return;
  try {
    notes.forEach((note) => tone(audio, note));
  } catch (err) {
    console.warn('[circadia] audio cue failed', err);
  }
}
