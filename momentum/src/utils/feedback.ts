/**
 * Haptics and sound. Both are strictly optional: nothing in the app depends on
 * them, they are off-by-default where the platform is unreliable, and they can
 * be disabled in Settings.
 */

import { store } from '../state/store.js';

type Pattern = 'tap' | 'success' | 'celebrate' | 'warn';

const VIBRATION: Record<Pattern, number | number[]> = {
  tap: 12,
  success: 22,
  celebrate: [18, 40, 26],
  warn: [10, 30, 10],
};

export function haptic(pattern: Pattern = 'tap'): void {
  if (!store.getState().data.settings.haptics) return;
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  if (typeof nav.vibrate !== 'function') return;
  try {
    nav.vibrate(VIBRATION[pattern]);
  } catch {
    /* Vibration is a nice-to-have; failures are ignored on purpose. */
  }
}

/* ------------------------------------------------------------------ */
/* Sound — short synthesised blips, no audio files to download.        */
/* ------------------------------------------------------------------ */

type AudioContextCtor = new () => AudioContext;

let audioContext: AudioContext | null = null;

function context(): AudioContext | null {
  if (audioContext) return audioContext;
  const globalWithAudio = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = globalWithAudio.AudioContext ?? globalWithAudio.webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioContext = new Ctor();
    return audioContext;
  } catch {
    return null;
  }
}

interface Tone {
  frequency: number;
  duration: number;
  delay: number;
  gain: number;
}

const TONES: Record<Pattern, Tone[]> = {
  tap: [{ frequency: 660, duration: 0.05, delay: 0, gain: 0.05 }],
  success: [
    { frequency: 720, duration: 0.07, delay: 0, gain: 0.06 },
    { frequency: 960, duration: 0.09, delay: 0.06, gain: 0.05 },
  ],
  celebrate: [
    { frequency: 660, duration: 0.08, delay: 0, gain: 0.06 },
    { frequency: 880, duration: 0.08, delay: 0.08, gain: 0.06 },
    { frequency: 1180, duration: 0.14, delay: 0.16, gain: 0.05 },
  ],
  warn: [{ frequency: 320, duration: 0.1, delay: 0, gain: 0.05 }],
};

export function playSound(pattern: Pattern = 'tap'): void {
  if (!store.getState().data.settings.sound) return;
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

  const now = ctx.currentTime;
  for (const tone of TONES[pattern]) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = tone.frequency;
    gain.gain.setValueAtTime(0, now + tone.delay);
    gain.gain.linearRampToValueAtTime(tone.gain, now + tone.delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.delay + tone.duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now + tone.delay);
    oscillator.stop(now + tone.delay + tone.duration + 0.02);
  }
}

/** Convenience: fire both channels for one interaction. */
export function feedback(pattern: Pattern = 'tap'): void {
  haptic(pattern);
  playSound(pattern);
}

/** True when animations should be suppressed. */
export function prefersReducedMotion(): boolean {
  const mode = store.getState().data.settings.motion;
  if (mode === 'reduced') return true;
  if (mode === 'full') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
