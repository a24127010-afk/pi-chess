type ChessMoveSound = {
  piece: string;
  captured?: string;
  san?: string;
};

let audioContext: AudioContext | null = null;

function contextForGesture(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) return null;
  try {
    audioContext ??= new AudioContextClass();
    if (audioContext.state === "suspended") void audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

function tone(
  context: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  waveform: OscillatorType,
  volume: number,
  endFrequency = frequency
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const filter = context.createBiquadFilter();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(3200, start);
  filter.frequency.exponentialRampToValueAtTime(650, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.015);
}

export function playChessMoveSound(move: ChessMoveSound, enabled: boolean): void {
  if (!enabled) return;
  const context = contextForGesture();
  if (!context) return;

  const now = context.currentTime + 0.006;
  const piece = move.piece.toLowerCase();
  const captured = Boolean(move.captured);
  const sounds: Record<string, [number, OscillatorType, number, number]> = {
    p: [captured ? 250 : 390, "triangle", 0.075, captured ? 95 : 175],
    n: [captured ? 185 : 285, "square", 0.065, captured ? 80 : 145],
    b: [captured ? 510 : 690, "sine", 0.055, captured ? 210 : 410],
    r: [captured ? 105 : 145, "triangle", 0.11, captured ? 48 : 78],
    q: [captured ? 330 : 440, "sine", 0.085, captured ? 120 : 660],
    k: [captured ? 125 : 205, "sine", 0.1, captured ? 55 : 110]
  };
  const [frequency, waveform, volume, endFrequency] = sounds[piece] || sounds.p;
  tone(context, frequency, now, 0.105, waveform, volume, endFrequency);

  if (piece === "n") tone(context, frequency * 1.48, now + 0.075, 0.075, "triangle", 0.035, frequency * 0.9);
  if (piece === "q") tone(context, frequency * 1.5, now + 0.045, 0.11, "sine", 0.025, frequency);
  if (captured) tone(context, 92, now + 0.012, 0.13, "triangle", 0.08, 38);

  if (move.san?.includes("#")) {
    tone(context, 660, now + 0.12, 0.22, "sine", 0.075, 880);
    tone(context, 440, now + 0.18, 0.25, "sine", 0.055, 660);
  } else if (move.san?.includes("+")) {
    tone(context, 620, now + 0.09, 0.15, "sine", 0.045, 780);
  }
}

export function unlockChessAudio(): void {
  contextForGesture();
}
