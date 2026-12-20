export type HandType = 'right' | 'left' | 'snap';

export type InstrumentPreset = 'piano' | 'harpsichord';

export type KeySignatureId = 'C' | 'G' | 'D' | 'A' | 'F' | 'Bb' | 'Eb' | 'Ab';

export type DifficultyLevel = '入門' | '初階' | '中階' | '進階';

export interface NoteEvent {
  id?: string;
  /** MIDI note number (36=C2 .. 96=C7). Use 0 for finger snap percussion cues. */
  midi: number;
  /** Display name like "Bb4", "F#3", "B4", or "SNAP" */
  noteName: string;
  /** 0-indexed beat position from start of song (4 beats = 1 measure in 4/4) */
  startBeat: number;
  /** Duration in beats (0.5 = eighth, 1 = quarter, 2 = half, etc.) */
  duration: number;
  hand: HandType;
  /** Suggested piano fingering (1=Thumb .. 5=Pinky) */
  finger?: 1 | 2 | 3 | 4 | 5;
  /** Velocity 0.1 - 1.0 */
  velocity?: number;
  /** Short detached articulation */
  staccato?: boolean;
  /** Optional lyric syllable aligned to this note */
  lyric?: string;
}

export interface ChordCue {
  startBeat: number;
  symbol: string;
}

export interface RhythmCueCell {
  count: string;
  action: 'note' | 'accent' | 'snap' | 'rest';
  noteLabel?: string;
}

export interface TeachingSegment {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  /** 1-indexed measure numbers */
  startMeasure: number;
  endMeasure: number;
  /** Beat boundaries (0-indexed) */
  startBeat: number;
  endBeat: number;
  difficulty: DifficultyLevel;
  tempoSuggestion: number;
  summary: string;
  focusPoints: string[];
  handTips: {
    right: string;
    left: string;
    coordination: string;
  };
  rhythmPattern: {
    label: string;
    beats: RhythmCueCell[];
  };
  practiceSteps: string[];
  keyRangeHint: {
    rightMin: number;
    rightMax: number;
    leftMin: number;
    leftMax: number;
  };
}

export interface SongData {
  id: string;
  title: string;
  subtitle?: string;
  composer: string;
  arranger?: string;
  referenceUrl?: string;
  referenceChannel?: string;
  difficulty: DifficultyLevel;
  keySignature: KeySignatureId;
  keyDisplay: string;
  bpm: number;
  /** 0.5 = straight eighths; ~0.58-0.62 = lively swing feel */
  swingRatio?: number;
  timeSignature: [number, number];
  totalMeasures: number;
  totalBeats: number;
  tags: string[];
  description: string;
  defaultInstrument: InstrumentPreset;
  notes: NoteEvent[];
  chords: ChordCue[];
  segments: TeachingSegment[];
  isCustom?: boolean;
}
