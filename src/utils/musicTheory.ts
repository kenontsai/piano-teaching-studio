import type { KeySignatureId } from '../data/songs/types';

export const KEYBOARD_START_MIDI = 36; // C2
export const KEYBOARD_END_MIDI = 96; // C7 (61 keys total)

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export function isBlackKey(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(((midi % 12) + 12) % 12);
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number, preferFlats = true): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES;
  return `${names[pc]}${octave}`;
}

export function formatDisplayNote(noteName: string): string {
  if (noteName === 'SNAP') return 'SNAP';
  return noteName.replace(/b/g, '♭').replace(/#/g, '♯');
}

export function noteNameToMidi(name: string): number {
  const match = name.trim().match(/^([A-Ga-g])([#b♯♭]?)(-?\d)$/);
  if (!match) return 60;
  const letter = match[1].toUpperCase();
  const acc = match[2];
  const octave = parseInt(match[3], 10);
  const baseMap: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  let pc = baseMap[letter] ?? 0;
  if (acc === '#' || acc === '♯') pc += 1;
  if (acc === 'b' || acc === '♭') pc -= 1;
  return (octave + 1) * 12 + pc;
}

export interface PianoKeyGeometry {
  midi: number;
  isBlack: boolean;
  /** Normalized left position 0..1 relative to full keyboard width */
  x: number;
  /** Normalized width 0..1 relative to full keyboard width */
  width: number;
  noteNameFlat: string;
  noteNameSharp: string;
}

let cachedGeometry: PianoKeyGeometry[] | null = null;
let cachedGeometryMap: Map<number, PianoKeyGeometry> | null = null;

/**
 * Computes exact normalized x/width coordinates for every key in C2..C7
 * so the falling-notes canvas and interactive piano keyboard align pixel-perfectly.
 */
export function getKeyboardGeometry(): PianoKeyGeometry[] {
  if (cachedGeometry) return cachedGeometry;

  let whiteCount = 0;
  for (let m = KEYBOARD_START_MIDI; m <= KEYBOARD_END_MIDI; m++) {
    if (!isBlackKey(m)) whiteCount++;
  }

  const whiteWidth = 1 / whiteCount;
  const blackWidth = whiteWidth * 0.62;
  // Subtle realistic piano black-key offset inside each octave
  const blackOffsetRatio: Record<number, number> = {
    1: -0.06, // C# / Db slightly left
    3: 0.06, // D# / Eb slightly right
    6: -0.07, // F# / Gb slightly left
    8: 0.0, // G# / Ab centered
    10: 0.07, // A# / Bb slightly right
  };

  const keys: PianoKeyGeometry[] = [];
  let whiteIdx = 0;

  for (let m = KEYBOARD_START_MIDI; m <= KEYBOARD_END_MIDI; m++) {
    const black = isBlackKey(m);
    const pc = m % 12;
    if (!black) {
      keys.push({
        midi: m,
        isBlack: false,
        x: whiteIdx * whiteWidth,
        width: whiteWidth,
        noteNameFlat: midiToNoteName(m, true),
        noteNameSharp: midiToNoteName(m, false),
      });
      whiteIdx++;
    } else {
      const center = whiteIdx * whiteWidth + (blackOffsetRatio[pc] ?? 0) * whiteWidth;
      keys.push({
        midi: m,
        isBlack: true,
        x: center - blackWidth / 2,
        width: blackWidth,
        noteNameFlat: midiToNoteName(m, true),
        noteNameSharp: midiToNoteName(m, false),
      });
    }
  }

  cachedGeometry = keys;
  cachedGeometryMap = new Map(keys.map((k) => [k.midi, k]));
  return keys;
}

export function getKeyGeometryByMidi(midi: number): PianoKeyGeometry | undefined {
  if (!cachedGeometryMap) getKeyboardGeometry();
  return cachedGeometryMap!.get(midi);
}

/** Key signature accidental metadata for SVG sheet music rendering */
export interface KeySigInfo {
  type: 'flat' | 'sharp' | 'none';
  count: number;
  /** Letter names altered by key signature */
  alteredLetters: Record<string, 'flat' | 'sharp'>;
  /** Diatonic steps from C4 for treble clef key signature symbols */
  trebleSteps: number[];
  /** Diatonic steps from C4 for bass clef key signature symbols */
  bassSteps: number[];
  preferFlats: boolean;
}

const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
// Diatonic steps relative to C4=0 (D4=1, E4=2, F4=3, G4=4, A4=5, B4=6, C5=7...)
const TREBLE_FLAT_STEPS = [6, 9, 5, 8, 4, 7, 3]; // B4, E5, A4, D5, G4, C5, F4
const BASS_FLAT_STEPS = [-8, -5, -9, -6, -10, -7, -11]; // B2, E3, A2, D3, G2, C3, F2
const TREBLE_SHARP_STEPS = [10, 7, 11, 8, 5, 9, 6]; // F5, C5, G5, D5, A4, E5, B4
const BASS_SHARP_STEPS = [-4, -7, -3, -6, -9, -5, -8]; // F3, C3, G3, D3, A2, E3, B2

export function getKeySignatureInfo(keyId: KeySignatureId): KeySigInfo {
  const flatCounts: Partial<Record<KeySignatureId, number>> = {
    F: 1,
    Bb: 2,
    Eb: 3,
    Ab: 4,
  };
  const sharpCounts: Partial<Record<KeySignatureId, number>> = {
    G: 1,
    D: 2,
    A: 3,
  };

  if (flatCounts[keyId]) {
    const count = flatCounts[keyId]!;
    const alteredLetters: Record<string, 'flat' | 'sharp'> = {};
    for (let i = 0; i < count; i++) alteredLetters[FLAT_ORDER[i]] = 'flat';
    return {
      type: 'flat',
      count,
      alteredLetters,
      trebleSteps: TREBLE_FLAT_STEPS.slice(0, count),
      bassSteps: BASS_FLAT_STEPS.slice(0, count),
      preferFlats: true,
    };
  }
  if (sharpCounts[keyId]) {
    const count = sharpCounts[keyId]!;
    const alteredLetters: Record<string, 'flat' | 'sharp'> = {};
    for (let i = 0; i < count; i++) alteredLetters[SHARP_ORDER[i]] = 'sharp';
    return {
      type: 'sharp',
      count,
      alteredLetters,
      trebleSteps: TREBLE_SHARP_STEPS.slice(0, count),
      bassSteps: BASS_SHARP_STEPS.slice(0, count),
      preferFlats: false,
    };
  }
  return {
    type: 'none',
    count: 0,
    alteredLetters: {},
    trebleSteps: [],
    bassSteps: [],
    preferFlats: false,
  };
}

const DIATONIC_INDEX: Record<string, number> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
};

/**
 * Parses a noteName like "Bb4" or "G#4" into diatonic step relative to C4 (=0)
 * plus what explicit accidental (if any) needs to be drawn given the song's key signature.
 */
export function getStaffNotePlacement(
  noteName: string,
  keySig: KeySigInfo
): { diatonicStep: number; accidental: '' | '♯' | '♭' | '♮' } {
  const match = noteName.match(/^([A-Ga-g])([#b♯♭]?)(-?\d)$/);
  if (!match) return { diatonicStep: 0, accidental: '' };
  const letter = match[1].toUpperCase();
  const rawAcc = match[2];
  const octave = parseInt(match[3], 10);
  const diatonicStep = (octave - 4) * 7 + (DIATONIC_INDEX[letter] ?? 0);

  const noteAlter: 'sharp' | 'flat' | 'natural' =
    rawAcc === '#' || rawAcc === '♯'
      ? 'sharp'
      : rawAcc === 'b' || rawAcc === '♭'
      ? 'flat'
      : 'natural';

  const keyAlter = keySig.alteredLetters[letter] ?? 'natural';
  if (noteAlter === keyAlter) {
    return { diatonicStep, accidental: '' };
  }
  if (noteAlter === 'sharp') return { diatonicStep, accidental: '♯' };
  if (noteAlter === 'flat') return { diatonicStep, accidental: '♭' };
  return { diatonicStep, accidental: '♮' };
}

/**
 * Maps a straight musical beat to a swung beat position when swingRatio > 0.5.
 * Off-beat eighth notes (fractional part ~0.5) are subtly delayed for authentic swing groove.
 */
export function applySwingToBeat(beat: number, swingRatio = 0.5): number {
  if (Math.abs(swingRatio - 0.5) < 0.005) return beat;
  const whole = Math.floor(beat);
  const frac = beat - whole;
  if (frac <= 0.5) {
    return whole + (frac / 0.5) * swingRatio;
  }
  return whole + swingRatio + ((frac - 0.5) / 0.5) * (1 - swingRatio);
}

/** Computer QWERTY keyboard mapping centered on C4–E5 (plus lower left-hand octave) */
export const COMPUTER_KEY_TO_MIDI: Record<string, number> = {
  // Lower row (Left hand accompaniment: F3..E4)
  z: 53, // F3
  x: 55, // G3
  c: 57, // A3
  v: 58, // Bb3
  b: 60, // C4
  n: 62, // D4
  m: 64, // E4
  // Home + top row (Main piano octave C4..E5)
  a: 60, // C4
  w: 61, // C#4
  s: 62, // D4
  e: 63, // Eb4
  d: 64, // E4
  f: 65, // F4
  t: 66, // F#4
  g: 67, // G4
  y: 68, // G#4
  h: 69, // A4
  u: 70, // Bb4
  j: 71, // B4
  k: 72, // C5
  o: 73, // C#5
  l: 74, // D5
  p: 75, // Eb5
  ';': 76, // E5
  "'": 77, // F5
};

export const MIDI_TO_COMPUTER_KEY: Record<number, string> = Object.entries(
  COMPUTER_KEY_TO_MIDI
).reduce<Record<number, string>>((acc, [key, midi]) => {
  // Prefer home/top row labels for C4..F5
  if (!acc[midi] || 'awsedftgyhujkolp;\''.includes(key)) {
    acc[midi] = key.toUpperCase();
  }
  return acc;
}, {});
