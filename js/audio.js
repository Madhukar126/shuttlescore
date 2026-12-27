/**
 * Audio chimes (Web Audio API), on-device umpire voice (Web Speech API),
 * haptics (Vibration API), and screen Wake Lock.
 */

let audioCtx = null;
let wakeLockSentinel = null;

function ensureAudioCtx() {
  if (audioCtx) return audioCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    audioCtx = new AC();
  } catch {
    return null;
  }
  return audioCtx;
}

export function playChime(type = 'point', enabled = true) {
  if (!enabled) return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'point') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(698, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'fault') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.setValueAtTime(240, now + 0.08);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (type === 'let') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(440, now + 0.09);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === 'win') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  } catch {
    // Ignore audio failures
  }
}

export function speakAnnouncement(text, enabled = false, speechLang = 'en-GB') {
  if (!enabled || !text) return;
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = speechLang;
    utter.rate = 0.98;
    utter.pitch = 1;
    // Prefer an on-device/local voice matching selected language when available
    const voices = window.speechSynthesis.getVoices();
    const prefix = speechLang.split('-')[0];
    const localVoice =
      voices.find((v) => v.localService && v.lang === speechLang) ||
      voices.find((v) => v.localService && v.lang.startsWith(prefix)) ||
      voices.find((v) => v.localService && v.lang.startsWith('en'));
    if (localVoice) utter.voice = localVoice;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech failures
  }
}

export function vibrate(pattern = 20, enabled = true) {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore
    }
  }
}

export async function setWakeLock(active) {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
  try {
    if (active) {
      if (wakeLockSentinel) return true;
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
      return true;
    }
    if (wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
    return false;
  } catch {
    return false;
  }
}
