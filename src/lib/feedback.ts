// Lightweight audio + haptic feedback helpers using the Web Audio API so we
// don't need to ship audio asset files.

let ctx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, duration: number, type: OscillatorType = 'sine', gain = 0.2) {
  const audio = getCtx();
  if (!audio) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = audio.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g);
  g.connect(audio.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

export function playSuccessBeep() {
  tone(880, 0, 0.12, 'sine', 0.25);
  tone(1320, 0.12, 0.16, 'sine', 0.25);
}

export function playAlarm() {
  // harsh alternating two-tone alarm, ~1.6s total
  for (let i = 0; i < 4; i++) {
    tone(1000, i * 0.4, 0.18, 'square', 0.3);
    tone(600, i * 0.4 + 0.2, 0.18, 'square', 0.3);
  }
}

export function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}
