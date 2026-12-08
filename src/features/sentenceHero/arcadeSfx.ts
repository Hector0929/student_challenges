/** 輕量 Web Audio API 街機音效（無外部音檔相依，於不支援環境自動略過） */

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function tone(freq: number, endFreq: number, duration: number, type: OscillatorType = 'square', gainVal = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function playArcadeSfx(
  kind:
    | 'hit'
    | 'crit'
    | 'shield'
    | 'miss'
    | 'heal'
    | 'ko'
    | 'ultimate'
    | 'enemy_hit'
    | 'enemy_heavy'
    | 'block'
    | 'wave_clear'
    | 'advance',
  muted = false,
) {
  if (muted) return;
  try {
    if (kind === 'hit') {
      tone(320, 110, 0.14, 'square', 0.07);
    } else if (kind === 'crit') {
      tone(440, 880, 0.12, 'sawtooth', 0.09);
      tone(660, 220, 0.18, 'square', 0.08, 0.08);
    } else if (kind === 'ultimate') {
      tone(330, 880, 0.14, 'sawtooth', 0.09);
      tone(523, 1046, 0.16, 'square', 0.09, 0.08);
      tone(880, 220, 0.28, 'sawtooth', 0.1, 0.18);
    } else if (kind === 'shield' || kind === 'block') {
      tone(580, 920, 0.16, 'triangle', 0.09);
      if (kind === 'block') tone(420, 620, 0.12, 'sine', 0.07, 0.06);
    } else if (kind === 'enemy_hit') {
      tone(220, 95, 0.18, 'sawtooth', 0.08);
    } else if (kind === 'enemy_heavy') {
      tone(170, 55, 0.28, 'sawtooth', 0.11);
      tone(120, 45, 0.26, 'square', 0.08, 0.08);
    } else if (kind === 'miss') {
      tone(190, 75, 0.22, 'sawtooth', 0.08);
    } else if (kind === 'heal') {
      tone(440, 660, 0.12, 'sine', 0.08);
      tone(660, 880, 0.16, 'sine', 0.08, 0.1);
    } else if (kind === 'wave_clear') {
      tone(523, 659, 0.12, 'triangle', 0.09);
      tone(659, 784, 0.14, 'triangle', 0.09, 0.1);
      tone(784, 1046, 0.2, 'triangle', 0.1, 0.2);
    } else if (kind === 'advance') {
      tone(260, 390, 0.1, 'square', 0.06);
      tone(330, 490, 0.1, 'square', 0.06, 0.12);
      tone(390, 580, 0.14, 'triangle', 0.08, 0.24);
    } else if (kind === 'ko') {
      tone(523, 130, 0.35, 'sawtooth', 0.1);
      tone(784, 260, 0.35, 'square', 0.07, 0.12);
    }
  } catch {
    /* 忽略瀏覽器音效限制 */
  }
}
