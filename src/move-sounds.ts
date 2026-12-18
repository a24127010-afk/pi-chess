type ChessMoveSound = {
  piece: string;
  captured?: string;
  san?: string;
  flags?: string;
  promotion?: string;
};

export type MoveSoundKind = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";
const PIECE_KIND: Record<string, MoveSoundKind> = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king"
};

export function describeMoveSound(move: ChessMoveSound): string {
  const piece = move.piece.toLowerCase();
  if (move.san?.includes("#")) return "checkmate";
  if (move.san?.includes("+")) return "check";
  if (move.flags?.includes("k") || move.flags?.includes("q")) return "castle";
  if (move.promotion) return "promotion";
  if (move.flags?.includes("e")) return "en-passant";
  if (move.captured) return "capture";
  return PIECE_KIND[piece] || "pawn";
}

let audioContext: AudioContext | null = null;

function contextForGesture(): AudioContext | null {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  try {
    audioContext ??= new window.AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume();
    return audioContext;
  } catch { return null; }
}

function tone(context: AudioContext, frequency: number, start: number, duration: number, waveform: OscillatorType, volume: number, endFrequency = frequency) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const filter = context.createBiquadFilter();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(3600, start);
  filter.frequency.exponentialRampToValueAtTime(520, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export function playChessMoveSound(move: ChessMoveSound, enabled: boolean): void {
  if (!enabled) return;
  const context = contextForGesture();
  if (!context) return;
  const now = context.currentTime + 0.006;
  const piece = move.piece.toLowerCase();
  const captured = Boolean(move.captured);
  const sounds: Record<string, [number, OscillatorType, number, number]> = {
    p: [captured ? 255 : 390, "triangle", 0.07, captured ? 105 : 175],
    n: [captured ? 190 : 285, "square", 0.06, captured ? 85 : 145],
    b: [captured ? 500 : 690, "sine", 0.052, captured ? 220 : 410],
    r: [captured ? 110 : 150, "triangle", 0.1, captured ? 48 : 78],
    q: [captured ? 335 : 445, "sine", 0.08, captured ? 125 : 660],
    k: [captured ? 130 : 210, "sine", 0.095, captured ? 55 : 115]
  };
  const kind = describeMoveSound(move);
  if (kind === "castle") {
    tone(context, 170, now, 0.13, "triangle", 0.075, 90);
    tone(context, 310, now + 0.075, 0.13, "sine", 0.05, 210);
    return;
  }
  if (kind === "promotion") {
    tone(context, 390, now, 0.12, "triangle", 0.06, 520);
    tone(context, 590, now + 0.09, 0.16, "sine", 0.055, 880);
    tone(context, 780, now + 0.19, 0.19, "sine", 0.035, 1040);
    return;
  }
  const [frequency, waveform, volume, endFrequency] = sounds[piece] || sounds.p;
  tone(context, frequency, now, 0.105, waveform, volume, endFrequency);
  if (piece === "n") tone(context, frequency * 1.48, now + 0.075, 0.075, "triangle", 0.032, frequency * 0.9);
  if (piece === "q") tone(context, frequency * 1.5, now + 0.045, 0.11, "sine", 0.023, frequency);
  if (captured) tone(context, 92, now + 0.012, 0.13, "triangle", 0.075, 38);
  if (kind === "en-passant") tone(context, 130, now + 0.035, 0.1, "triangle", 0.045, 55);
  if (kind === "check") {
    tone(context, 620, now + 0.09, 0.15, "sine", 0.045, 780);
    tone(context, 830, now + 0.18, 0.1, "sine", 0.025, 760);
  } else if (kind === "checkmate") {
    tone(context, 660, now + 0.12, 0.22, "sine", 0.07, 880);
    tone(context, 440, now + 0.18, 0.25, "sine", 0.05, 660);
    tone(context, 330, now + 0.3, 0.3, "sine", 0.04, 220);
  }
}

export function unlockChessAudio(): void {
  contextForGesture();
}
