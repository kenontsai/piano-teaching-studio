import type { ChordCue, NoteEvent, SongData, TeachingSegment } from './types';
import { noteNameToMidi } from '../../utils/musicTheory';

type Finger = 1 | 2 | 3 | 4 | 5;

function n(
  noteName: string,
  startBeat: number,
  duration: number,
  hand: 'right' | 'left',
  opts?: { finger?: Finger; velocity?: number; staccato?: boolean; lyric?: string }
): NoteEvent {
  return {
    midi: noteNameToMidi(noteName),
    noteName,
    startBeat,
    duration,
    hand,
    finger: opts?.finger,
    velocity: opts?.velocity ?? (hand === 'right' ? 0.86 : 0.68),
    staccato: opts?.staccato,
    lyric: opts?.lyric,
  };
}

function chord(
  noteNames: string[],
  startBeat: number,
  duration: number,
  hand: 'right' | 'left',
  opts?: { velocity?: number; staccato?: boolean }
): NoteEvent[] {
  return noteNames.map((name) =>
    n(name, startBeat, duration, hand, {
      velocity: opts?.velocity ?? (hand === 'right' ? 0.82 : 0.62),
      staccato: opts?.staccato,
    })
  );
}

function snap(startBeat: number): NoteEvent {
  return {
    midi: 0,
    noteName: 'SNAP',
    startBeat,
    duration: 0.4,
    hand: 'snap',
    velocity: 0.92,
  };
}

/** Helper to generate the signature 4-note ascending Addams riff */
function addRiff(
  notesArr: NoteEvent[],
  startBeat: number,
  type: 'Bb' | 'C',
  withOctaveBass = false
) {
  if (type === 'Bb') {
    notesArr.push(
      n('F4', startBeat, 0.45, 'right', { finger: 1, staccato: true }),
      n('G4', startBeat + 0.5, 0.45, 'right', { finger: 2, staccato: true }),
      n('A4', startBeat + 1.0, 0.45, 'right', { finger: 3, staccato: true }),
      n('Bb4', startBeat + 1.5, 0.6, 'right', { finger: 4, velocity: 0.94, staccato: true }),
      n(withOctaveBass ? 'F2' : 'F3', startBeat, 0.45, 'left', { finger: 4, staccato: true }),
      n(withOctaveBass ? 'G2' : 'G3', startBeat + 0.5, 0.45, 'left', { finger: 3, staccato: true }),
      n(withOctaveBass ? 'A2' : 'A3', startBeat + 1.0, 0.45, 'left', { finger: 2, staccato: true }),
      ...chord(['Bb2', 'D3', 'F3'], startBeat + 1.5, 0.5, 'left', { velocity: 0.72, staccato: true })
    );
  } else {
    notesArr.push(
      n('G4', startBeat, 0.45, 'right', { finger: 1, staccato: true }),
      n('A4', startBeat + 0.5, 0.45, 'right', { finger: 2, staccato: true }),
      n('B4', startBeat + 1.0, 0.45, 'right', { finger: 3, staccato: true }),
      n('C5', startBeat + 1.5, 0.6, 'right', { finger: 4, velocity: 0.94, staccato: true }),
      n(withOctaveBass ? 'G2' : 'G3', startBeat, 0.45, 'left', { finger: 4, staccato: true }),
      n(withOctaveBass ? 'A2' : 'A3', startBeat + 0.5, 0.45, 'left', { finger: 3, staccato: true }),
      n(withOctaveBass ? 'B2' : 'B3', startBeat + 1.0, 0.45, 'left', { finger: 2, staccato: true }),
      ...chord(['C3', 'E3', 'G3'], startBeat + 1.5, 0.5, 'left', { velocity: 0.72, staccato: true })
    );
  }
}

/** Helper to add a 4-bar Verse cycle (16 beats) starting on downbeat of bar 1 of the verse */
function addVerseCycle(
  notesArr: NoteEvent[],
  baseBeat: number,
  lyrics: string[],
  harmonize = false
) {
  // Note: Pickup lyric[0] is placed at baseBeat - 0.5
  notesArr.push(n('F4', baseBeat - 0.5, 0.45, 'right', { finger: 1, lyric: lyrics[0] }));

  // Bar 1 of verse: Bb -> C7 ("creepy and they're kooky")
  notesArr.push(
    n('Bb4', baseBeat + 0.0, 0.48, 'right', { finger: 2, lyric: lyrics[1] }),
    n('D5', baseBeat + 0.5, 0.48, 'right', { finger: 4, lyric: lyrics[2] }),
    n('Bb4', baseBeat + 1.0, 0.48, 'right', { finger: 2, lyric: lyrics[3] }),
    n('G4', baseBeat + 1.5, 0.48, 'right', { finger: 1, lyric: lyrics[4] }),
    n('E4', baseBeat + 2.0, 0.48, 'right', { finger: 1, staccato: true, lyric: lyrics[5] }),
    n('C5', baseBeat + 2.5, 0.95, 'right', { finger: 5, velocity: 0.92, lyric: lyrics[6] }),
    // Pickup to Bar 2
    n('G#4', baseBeat + 3.5, 0.45, 'right', { finger: 2, lyric: lyrics[7] })
  );
  if (harmonize) {
    notesArr.push(
      n('F4', baseBeat + 0.0, 0.45, 'right', { velocity: 0.62 }),
      n('Bb4', baseBeat + 0.5, 0.45, 'right', { velocity: 0.62 }),
      n('G4', baseBeat + 2.5, 0.85, 'right', { velocity: 0.66 })
    );
  }
  // Left hand stride (Bar 1)
  notesArr.push(
    n('Bb2', baseBeat + 0.0, 0.75, 'left', { finger: 5, velocity: 0.72 }),
    ...chord(['D3', 'F3'], baseBeat + 1.0, 0.55, 'left', { staccato: true }),
    n('C3', baseBeat + 2.0, 0.75, 'left', { finger: 4, velocity: 0.72 }),
    ...chord(['E3', 'G3', 'Bb3'], baseBeat + 3.0, 0.55, 'left', { staccato: true })
  );

  // Bar 2 of verse: F7 -> Bb ("mysterious and spooky")
  notesArr.push(
    n('A4', baseBeat + 4.0, 0.48, 'right', { finger: 3, lyric: lyrics[8] }),
    n('C5', baseBeat + 4.5, 0.48, 'right', { finger: 5, lyric: lyrics[9] }),
    n('A4', baseBeat + 5.0, 0.48, 'right', { finger: 3, lyric: lyrics[10] }),
    n('F4', baseBeat + 5.5, 0.48, 'right', { finger: 2, lyric: lyrics[11] }),
    n('D4', baseBeat + 6.0, 0.48, 'right', { finger: 1, staccato: true, lyric: lyrics[12] }),
    n('Bb4', baseBeat + 6.5, 0.95, 'right', { finger: 5, velocity: 0.92, lyric: lyrics[13] }),
    // Pickup to Bar 3
    n('F4', baseBeat + 7.5, 0.45, 'right', { finger: 1, lyric: lyrics[14] })
  );
  if (harmonize) {
    notesArr.push(
      n('Eb4', baseBeat + 4.0, 0.45, 'right', { velocity: 0.6 }),
      n('F4', baseBeat + 6.5, 0.85, 'right', { velocity: 0.66 })
    );
  }
  // Left hand stride (Bar 2)
  notesArr.push(
    n('F2', baseBeat + 4.0, 0.75, 'left', { finger: 5, velocity: 0.72 }),
    ...chord(['A2', 'C3', 'Eb3'], baseBeat + 5.0, 0.55, 'left', { staccato: true }),
    n('Bb2', baseBeat + 6.0, 0.75, 'left', { finger: 4, velocity: 0.72 }),
    ...chord(['D3', 'F3'], baseBeat + 7.0, 0.55, 'left', { staccato: true })
  );

  // Bar 3 of verse: Bb -> C7 ("all together ooky")
  notesArr.push(
    n('Bb4', baseBeat + 8.0, 0.48, 'right', { finger: 2, lyric: lyrics[15] }),
    n('D5', baseBeat + 8.5, 0.48, 'right', { finger: 4, lyric: lyrics[16] }),
    n('Bb4', baseBeat + 9.0, 0.48, 'right', { finger: 2, lyric: lyrics[17] }),
    n('G4', baseBeat + 9.5, 0.48, 'right', { finger: 1, lyric: lyrics[18] }),
    n('E4', baseBeat + 10.0, 0.48, 'right', { finger: 1, staccato: true, lyric: lyrics[19] }),
    n('C5', baseBeat + 10.5, 0.95, 'right', { finger: 5, velocity: 0.92, lyric: lyrics[20] }),
    // Pickup to Bar 4 ("The")
    n('Bb4', baseBeat + 11.5, 0.45, 'right', { finger: 4, lyric: lyrics[21] })
  );
  if (harmonize) {
    notesArr.push(
      n('F4', baseBeat + 8.0, 0.45, 'right', { velocity: 0.62 }),
      n('G4', baseBeat + 10.5, 0.85, 'right', { velocity: 0.66 })
    );
  }
  // Left hand stride (Bar 3)
  notesArr.push(
    n('Bb2', baseBeat + 8.0, 0.75, 'left', { finger: 5, velocity: 0.72 }),
    ...chord(['D3', 'F3'], baseBeat + 9.0, 0.55, 'left', { staccato: true }),
    n('C3', baseBeat + 10.0, 0.75, 'left', { finger: 4, velocity: 0.72 }),
    ...chord(['E3', 'G3', 'Bb3'], baseBeat + 11.0, 0.55, 'left', { staccato: true })
  );

  // Bar 4 of verse: F7 -> Bb ("Addams Family!")
  notesArr.push(
    n('A4', baseBeat + 12.0, 0.48, 'right', { finger: 3, lyric: lyrics[22] }),
    n('F4', baseBeat + 12.5, 0.48, 'right', { finger: 1, lyric: lyrics[23] }),
    n('G4', baseBeat + 13.0, 0.48, 'right', { finger: 2, lyric: lyrics[24] }),
    n('A4', baseBeat + 13.5, 0.48, 'right', { finger: 3, lyric: lyrics[25] }),
    n('Bb4', baseBeat + 14.0, 1.2, 'right', { finger: 4, velocity: 0.95, lyric: lyrics[26] })
  );
  if (harmonize) {
    notesArr.push(...chord(['D4', 'F4'], baseBeat + 14.0, 1.1, 'right', { velocity: 0.72 }));
  }
  // Left hand cadence (Bar 4)
  notesArr.push(
    n('F2', baseBeat + 12.0, 0.75, 'left', { finger: 5, velocity: 0.74 }),
    ...chord(['A2', 'C3', 'Eb3'], baseBeat + 13.0, 0.6, 'left', { staccato: true }),
    ...chord(['Bb2', 'D3', 'F3'], baseBeat + 14.0, 1.0, 'left', { velocity: 0.78 })
  );
}

function buildAddamsFamilyNotes(): NoteEvent[] {
  const notes: NoteEvent[] = [];

  // =========================================================================
  // SEGMENT 1: Intro & Iconic Snaps (Measures 1–4, Beats 0–16)
  // =========================================================================
  // Bar 1 (0-4): F-G-A-Bb + Snap, Snap
  addRiff(notes, 0.0, 'Bb', false);
  notes.push(snap(2.5), snap(3.0));

  // Bar 2 (4-8): G-A-B-C + Snap, Snap
  addRiff(notes, 4.0, 'C', false);
  notes.push(snap(6.5), snap(7.0));

  // Bar 3 (8-12): Double consecutive C riff!
  addRiff(notes, 8.0, 'C', false);
  addRiff(notes, 10.0, 'C', false);

  // Bar 4 (12-16): F-G-A-Bb + Snap, Snap (pickup F4 for Verse A placed at 15.5)
  addRiff(notes, 12.0, 'Bb', false);
  notes.push(snap(14.5), snap(15.0));

  // =========================================================================
  // SEGMENT 2: Verse A1 & A2 (Measures 5–12, Beats 16–48)
  // =========================================================================
  addVerseCycle(
    notes,
    16,
    [
      "They're",
      'cree-',
      '-py',
      'and',
      "they're",
      'koo-',
      '-ky',
      'Mys-',
      '-te-',
      '-ri-',
      '-ous',
      'and',
      'spoo-',
      '-ky',
      "They're",
      'all-',
      'to-',
      '-ge-',
      '-ther',
      'oo-',
      '-ky',
      'The',
      'Ad-',
      '-dams',
      'Fam-',
      '-i-',
      '-ly!',
    ],
    false
  );

  // Verse A2 (Measures 9–12, Beats 32–48) with rich piano harmony
  addVerseCycle(
    notes,
    32,
    [
      'Their',
      'house',
      'is',
      'a',
      'mu-',
      '-se-',
      '-um',
      'When',
      'peo-',
      '-ple',
      'come',
      'to',
      'see',
      "'em",
      'They',
      'real-',
      '-ly',
      'are',
      'a',
      'scree-',
      '-am',
      'The',
      'Ad-',
      '-dams',
      'Fam-',
      '-i-',
      '-ly!',
    ],
    true
  );
  // Crisp snaps closing Verse A2
  notes.push(snap(46.5), snap(47.0));

  // =========================================================================
  // SEGMENT 3: Interlude — "Neat. Sweet. Petite." (Measures 13–16, Beats 48–64)
  // =========================================================================
  // Bar 13 (48-52): Bb riff + "Neat!" chord accent
  addRiff(notes, 48.0, 'Bb', true);
  notes.push(
    ...chord(['D4', 'F4', 'Bb4'], 50.5, 0.55, 'right', { velocity: 0.94, staccato: true }),
    n('Bb4', 50.5, 0.55, 'right', { finger: 5, lyric: 'Neat!', velocity: 0.01 }), // lyric anchor
    n('Bb2', 50.5, 0.55, 'left', { finger: 5, velocity: 0.8, staccato: true }),
    snap(51.25)
  );

  // Bar 14 (52-56): C riff + "Sweet!" chord accent
  addRiff(notes, 52.0, 'C', true);
  notes.push(
    ...chord(['E4', 'G4', 'Bb4', 'C5'], 54.5, 0.55, 'right', { velocity: 0.94, staccato: true }),
    n('C5', 54.5, 0.55, 'right', { finger: 5, lyric: 'Sweet!', velocity: 0.01 }),
    n('C3', 54.5, 0.55, 'left', { finger: 4, velocity: 0.8, staccato: true }),
    snap(55.25)
  );

  // Bar 15 (56-60): Playful ascending chromatic tension build
  addRiff(notes, 56.0, 'C', true);
  notes.push(
    n('A4', 58.0, 0.45, 'right', { finger: 1, staccato: true }),
    n('Bb4', 58.5, 0.45, 'right', { finger: 2, staccato: true }),
    n('B4', 59.0, 0.45, 'right', { finger: 3, staccato: true }),
    n('C5', 59.5, 0.45, 'right', { finger: 4, staccato: true }),
    n('C3', 58.0, 0.45, 'left', { finger: 4, staccato: true }),
    n('D3', 58.5, 0.45, 'left', { finger: 3, staccato: true }),
    n('Eb3', 59.0, 0.45, 'left', { finger: 2, staccato: true }),
    n('E3', 59.5, 0.45, 'left', { finger: 1, staccato: true })
  );

  // Bar 16 (60-64): "Pe-tite!" dominant 7th dramatic flourish + double snap
  notes.push(
    n('F4', 60.0, 0.45, 'right', { finger: 1, staccato: true, lyric: 'Pe-' }),
    ...chord(['A4', 'C5', 'Eb5', 'F5'], 60.5, 0.9, 'right', { velocity: 0.96, staccato: true }),
    n('F5', 60.5, 0.9, 'right', { finger: 5, lyric: '-tite!', velocity: 0.01 }),
    n('F2', 60.0, 0.45, 'left', { finger: 5, staccato: true }),
    ...chord(['F2', 'C3', 'Eb3'], 60.5, 0.9, 'left', { velocity: 0.82, staccato: true }),
    snap(62.0),
    snap(62.5)
  );

  // =========================================================================
  // SEGMENT 4: Verse B & Grand Finale (Measures 17–24, Beats 64–96)
  // =========================================================================
  addVerseCycle(
    notes,
    64,
    [
      'So',
      'put',
      'a',
      "witch's",
      'shawl',
      'on,',
      'a',
      'broom-',
      '-stick',
      'you',
      'can',
      'crawl',
      'on,',
      "we're",
      'gon-',
      '-na',
      'pay',
      'a',
      'call',
      'on,',
      'the',
      'The',
      'Ad-',
      '-dams',
      'Fam-',
      '-i-',
      '-ly!',
    ],
    true
  );

  // Measures 21–24 (Beats 80–96): Grand Outro Riff & Jazz Finale
  // Bar 21 (80-84)
  addRiff(notes, 80.0, 'Bb', true);
  notes.push(snap(82.5), snap(83.0));

  // Bar 22 (84-88)
  addRiff(notes, 84.0, 'C', true);
  notes.push(snap(86.5), snap(87.0));

  // Bar 23 (88-92): Exciting double riff build
  addRiff(notes, 88.0, 'C', true);
  addRiff(notes, 90.0, 'C', true);

  // Bar 24 (92-96): Final ascending riff -> Grand Bb6/9 Jazz Finale + Double Snap!
  notes.push(
    n('F4', 92.0, 0.45, 'right', { finger: 1, staccato: true }),
    n('G4', 92.5, 0.45, 'right', { finger: 2, staccato: true }),
    n('A4', 93.0, 0.45, 'right', { finger: 3, staccato: true }),
    n('F2', 92.0, 0.45, 'left', { finger: 4, staccato: true }),
    n('G2', 92.5, 0.45, 'left', { finger: 3, staccato: true }),
    n('A2', 93.0, 0.45, 'left', { finger: 2, staccato: true }),
    // Grand Bb6 finale chord on beat 93.5!
    ...chord(['D4', 'F4', 'G4', 'Bb4', 'D5'], 93.5, 1.35, 'right', { velocity: 0.98 }),
    ...chord(['Bb2', 'F3', 'Bb3'], 93.5, 1.35, 'left', { velocity: 0.88 }),
    snap(95.0),
    snap(95.5)
  );

  // Deduplicate accidental zero-velocity lyric anchors by merging lyric onto matching real note
  const cleaned: NoteEvent[] = [];
  for (const ev of notes) {
    if (ev.velocity === 0.01 && ev.lyric) {
      const target = cleaned.find(
        (c) => c.midi === ev.midi && Math.abs(c.startBeat - ev.startBeat) < 0.01 && c.hand === ev.hand
      );
      if (target) {
        target.lyric = ev.lyric;
        continue;
      }
    }
    cleaned.push(ev);
  }

  // Sort chronologically and assign stable IDs
  cleaned.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
  return cleaned.map((ev, idx) => ({
    ...ev,
    id: `addams-${idx}`,
  }));
}

const CHORDS: ChordCue[] = [
  { startBeat: 0, symbol: 'B♭' },
  { startBeat: 4, symbol: 'C7' },
  { startBeat: 8, symbol: 'C7' },
  { startBeat: 12, symbol: 'B♭' },
  { startBeat: 16, symbol: 'B♭' },
  { startBeat: 18, symbol: 'C7' },
  { startBeat: 20, symbol: 'F7' },
  { startBeat: 22, symbol: 'B♭' },
  { startBeat: 24, symbol: 'B♭' },
  { startBeat: 26, symbol: 'C7' },
  { startBeat: 28, symbol: 'F7' },
  { startBeat: 30, symbol: 'B♭' },
  { startBeat: 32, symbol: 'B♭' },
  { startBeat: 34, symbol: 'C7' },
  { startBeat: 36, symbol: 'F7' },
  { startBeat: 38, symbol: 'B♭' },
  { startBeat: 40, symbol: 'B♭' },
  { startBeat: 42, symbol: 'C7' },
  { startBeat: 44, symbol: 'F7' },
  { startBeat: 46, symbol: 'B♭' },
  { startBeat: 48, symbol: 'B♭' },
  { startBeat: 52, symbol: 'C7' },
  { startBeat: 56, symbol: 'C7' },
  { startBeat: 60, symbol: 'F7' },
  { startBeat: 64, symbol: 'B♭' },
  { startBeat: 66, symbol: 'C7' },
  { startBeat: 68, symbol: 'F7' },
  { startBeat: 70, symbol: 'B♭' },
  { startBeat: 72, symbol: 'B♭' },
  { startBeat: 74, symbol: 'C7' },
  { startBeat: 76, symbol: 'F7' },
  { startBeat: 78, symbol: 'B♭' },
  { startBeat: 80, symbol: 'B♭' },
  { startBeat: 84, symbol: 'C7' },
  { startBeat: 88, symbol: 'C7' },
  { startBeat: 92, symbol: 'B♭6' },
];

const SEGMENTS: TeachingSegment[] = [
  {
    id: 'seg-1-intro',
    order: 1,
    title: '前奏與經典彈指',
    subtitle: 'Intro Riff & Iconic Double Snaps',
    startMeasure: 1,
    endMeasure: 4,
    startBeat: 0,
    endBeat: 16,
    difficulty: '入門',
    tempoSuggestion: 92,
    summary:
      '本曲最具代表性的四音上行大鍵琴動機！透過斷奏（Staccato）彈出輕快詭譎的氣息，並在休止空拍精準加入兩下清脆彈指。',
    focusPoints: [
      '第 1 小節上行音型為 F – G – A – B♭（注意降 B 位於黑鍵），第 2 小節轉移為 G – A – B♮ – C（B 還原為白鍵！）。',
      '第 3 小節連續兩次快速接續 G–A–B♮–C，切記不要多停拍，直接銜接第 4 小節回到 B♭。',
      '所有四音上行皆採「輕巧跳音（Staccato）」，手腕保持彈性，切忌黏連。',
    ],
    handTips: {
      right: '使用固定把位指法 1-2-3-4（F-G-A-B♭ 與 G-A-B♮-C），手掌微向右移一格即可流暢切換。',
      left: '前三個音用 4-3-2 與右手齊奏，第四個重音落下三和弦（B♭ 或 C）增加低音厚度。',
      coordination: '雙手同方向平行上行最容易上手，先不看彈指將四音對齊，再把第 3、4 拍空檔的雙彈指加進來。',
    },
    rhythmPattern: {
      label: '經典第 1 小節拍點示意（4/4 拍搖擺感）',
      beats: [
        { count: '1', action: 'note', noteLabel: 'F4' },
        { count: '&', action: 'note', noteLabel: 'G4' },
        { count: '2', action: 'note', noteLabel: 'A4' },
        { count: '&', action: 'accent', noteLabel: 'B♭4' },
        { count: '3', action: 'rest', noteLabel: '休止' },
        { count: '&', action: 'snap', noteLabel: '彈指 1' },
        { count: '4', action: 'snap', noteLabel: '彈指 2' },
        { count: '&', action: 'rest', noteLabel: '換氣' },
      ],
    },
    practiceSteps: [
      '先開啟「僅右手」並調降速度至 0.75x，反覆循環第 1–4 小節熟悉 B♭ 與 B♮ 的黑鍵/白鍵切換。',
      '切換「僅左手」練習齊奏上行接三和弦的跳躍落點。',
      '雙手合奏並開啟「跟彈等待模式」，確認每個音準確無誤後，再回到 1.0x 原速享受彈指節奏！',
    ],
    keyRangeHint: {
      rightMin: 65, // F4
      rightMax: 72, // C5
      leftMin: 46, // Bb2
      leftMax: 60, // C4
    },
  },
  {
    id: 'seg-2-verse-a',
    order: 2,
    title: '主歌 A 段：怪誕家族',
    subtitle: "Verse A — They're Creepy and They're Kooky",
    startMeasure: 5,
    endMeasure: 12,
    startBeat: 16,
    endBeat: 48,
    difficulty: '初階',
    tempoSuggestion: 96,
    summary:
      '進入耳熟能詳的主歌旋律，結合爵士「跨步低音（Stride Bass）」左手伴奏，營造幽默俏皮的搖擺（Swing）律動。',
    focusPoints: [
      '留意弱起拍（Pickup）：每一句都在上一小節的「4 &」提早進場（如 F4「They\'re」、G♯4「Mys-」）。',
      '重點大跳音程：「koo-ky」是 E4 → C5（小六度上跳），「spoo-ky」則是 D4 → B♭4，呈現完美的下行模進對稱！',
      '第 9–12 小節進入第二段主歌，右手加入和聲雙音增添飽滿度。',
    ],
    handTips: {
      right: '遇到 E4 → C5 與 D4 → B♭4 的大跳時，大拇指（1指）穩定定位低音，小指（5指）提前張開預備高音。',
      left: '採用「低音單音（第 1、3 拍）→ 中音和弦（第 2、4 拍）」的 Stride 彈法，和弦拍要彈得短促有彈性。',
      coordination: '左手像節拍器般穩定在正拍（1-2-3-4），右手旋律則帶有輕微 Swing 搖擺感，兩手一穩一活最有韻味。',
    },
    rhythmPattern: {
      label: '主歌核心句型拍點（B♭ → C7 進行）',
      beats: [
        { count: '1', action: 'accent', noteLabel: 'B♭4' },
        { count: '&', action: 'note', noteLabel: 'D5' },
        { count: '2', action: 'note', noteLabel: 'B♭4' },
        { count: '&', action: 'note', noteLabel: 'G4' },
        { count: '3', action: 'note', noteLabel: 'E4' },
        { count: '&', action: 'accent', noteLabel: 'C5' },
        { count: '4', action: 'rest', noteLabel: '延音' },
        { count: '&', action: 'note', noteLabel: 'G♯4↗' },
      ],
    },
    practiceSteps: [
      '先單獨練習左手 4 小節循環和弦進行：B♭ → C7 → F7 → B♭，記住低音根音位置。',
      '單獨練熟右手「E4 → C5」與「G♯4 → A4 → C5」兩個容易按錯的黑鍵轉折點。',
      '用 0.75x 速度開啟 A-B 循環將第 5–8 小節合手，流暢後再挑戰第 9–12 小節的雙音版本。',
    ],
    keyRangeHint: {
      rightMin: 62, // D4
      rightMax: 74, // D5
      leftMin: 41, // F2
      leftMax: 58, // Bb3
    },
  },
  {
    id: 'seg-3-interlude',
    order: 3,
    title: '間奏與戲劇過門',
    subtitle: 'Interlude — Neat. Sweet. Petite.',
    startMeasure: 13,
    endMeasure: 16,
    startBeat: 48,
    endBeat: 64,
    difficulty: '中階',
    tempoSuggestion: 100,
    summary:
      '原曲最具喜劇張力的過門段落！利用重音和弦呼應經典台詞「Neat! Sweet! Petite!」，並以半音階上行推升情緒。',
    focusPoints: [
      '第 13、14 小節在上行動機後立刻接一個果斷的高音和弦重音，表現「Neat!」「Sweet!」的戲劇停頓。',
      '第 15 小節後半段出現雙手反向/半音爬升（右手 A–B♭–B♮–C，左手 C–D–E♭–E♮），製造懸疑堆疊感。',
      '第 16 小節以 F7 屬七和弦強力爆發「Pe-tite!」，接著雙彈指帥氣引導回最終主歌。',
    ],
    handTips: {
      right: '第 15 小節半音階請用 1-2-3-4 連續推進，第 16 小節和弦（A4-C5-E♭5-F5）手掌打開一次落鍵。',
      left: '低音下移一個八度（F2、G2、A2）讓大鍵琴低鳴更有氣勢，第 15 小節 C–D–E♭–E♮ 用 4-3-2-1 順暢接回 F2。',
      coordination: '重音和弦務必雙手「同時精準落下並立即離鍵」，留出乾淨的靜音空間凸顯幽默感。',
    },
    rhythmPattern: {
      label: '戲劇過門「動機 + 重音 + 彈指」結構',
      beats: [
        { count: '1', action: 'note', noteLabel: 'F4' },
        { count: '&', action: 'note', noteLabel: 'G4' },
        { count: '2', action: 'note', noteLabel: 'A4' },
        { count: '&', action: 'note', noteLabel: 'B♭4' },
        { count: '3', action: 'rest', noteLabel: '蓄力' },
        { count: '&', action: 'accent', noteLabel: 'Neat!' },
        { count: '4', action: 'snap', noteLabel: '彈指' },
        { count: '&', action: 'rest', noteLabel: '收尾' },
      ],
    },
    practiceSteps: [
      '將音色切換為「大鍵琴 (Harpsichord)」聽一次示範，體會復古哥德喜劇的張力。',
      '重點循環練習第 15–16 小節的半音階爬升銜接 F7 屬七和弦。',
      '確認強弱對比（漸強 crescendo 到 Petite! 強奏），再與前後段落串聯。',
    ],
    keyRangeHint: {
      rightMin: 65, // F4
      rightMax: 77, // F5
      leftMin: 41, // F2
      leftMax: 52, // E3
    },
  },
  {
    id: 'seg-4-finale',
    order: 4,
    title: '主歌 B 段與華麗尾奏',
    subtitle: 'Verse B & Grand B♭6 Jazz Finale',
    startMeasure: 17,
    endMeasure: 24,
    startBeat: 64,
    endBeat: 96,
    difficulty: '中階',
    tempoSuggestion: 108,
    summary:
      '回歸熱鬧的「So put a witch\'s shawl on」主題並銜接低八度強化版經典尾奏，最後以華麗的 B♭6 爵士和弦與雙彈指完美謝幕！',
    focusPoints: [
      '第 17–20 小節與第 9–12 小節架構一致，可以更自信地展現搖擺彈性與雙音旋律厚度。',
      '第 21–24 小節左手低音改用深沉的 F2/G2 音域齊奏，使尾奏能量比前奏更加澎湃。',
      '第 24 小節最後一擊為五音 B♭6 爵士結束和弦（D4–F4–G4–B♭4–D5），拉長餘韻後以兩下彈指畫下句點！',
    ],
    handTips: {
      right: '第 24 小節最後的 B♭6 和弦可微做琶音滾奏（Arpeggio）或整齊落鍵，音色會非常亮眼。',
      left: '第 24 小節落地於 B♭2–F3–B♭3 強力和弦，穩穩托住高音爵士和聲。',
      coordination: '第 23 小節雙重動機保持穩定不趕拍，到了第 24 小節和弦後留心最後兩下彈指的精準收尾。',
    },
    rhythmPattern: {
      label: '第 24 小節華麗尾奏收尾拍點',
      beats: [
        { count: '1', action: 'note', noteLabel: 'F4' },
        { count: '&', action: 'note', noteLabel: 'G4' },
        { count: '2', action: 'note', noteLabel: 'A4' },
        { count: '&', action: 'accent', noteLabel: 'B♭6!' },
        { count: '3', action: 'accent', noteLabel: '延音' },
        { count: '&', action: 'rest', noteLabel: '收手' },
        { count: '4', action: 'snap', noteLabel: '彈指 1' },
        { count: '&', action: 'snap', noteLabel: '彈指 2!' },
      ],
    },
    practiceSteps: [
      '先單獨把第 21–24 小節尾奏與前奏做對照練習，適應左手移低一個八度的手位。',
      '反覆練習第 24 小節由 A4 跳接 B♭6 結束和弦的瞬間手型展開。',
      '關閉循環，從第 1 小節完整彈奏至第 24 小節，挑戰 1.0x 原速（120 BPM）完整演出！',
    ],
    keyRangeHint: {
      rightMin: 62, // D4
      rightMax: 74, // D5
      leftMin: 41, // F2
      leftMax: 58, // Bb3
    },
  },
];

export const ADDAMS_FAMILY_SONG: SongData = {
  id: 'the-addams-family-theme',
  title: 'The Addams Family (Opening Theme)',
  subtitle: '阿達一族經典主題曲 — 鋼琴與大鍵琴雙手教學版',
  composer: 'Vic Mizzy',
  arranger: '改編自 TutorialsByHugo 教學風格',
  referenceUrl: 'https://youtu.be/bAzo9EKkHEQ?si=tIs2GJt3WSrMDrL_',
  referenceChannel: 'TutorialsByHugo',
  difficulty: '初階',
  keySignature: 'Bb',
  keyDisplay: 'B♭ 大調（2 個降記號）',
  bpm: 120,
  swingRatio: 0.58,
  timeSignature: [4, 4],
  totalMeasures: 24,
  totalBeats: 96,
  tags: ['影劇主題曲', '搖擺爵士 Swing', '經典彈指', 'B♭ 大調'],
  description:
    '參考 TutorialsByHugo 的經典鋼琴教學編曲，忠實呈現 B♭ 大調上行跳音動機、雙下彈指節奏與爵士跨步低音伴奏，並劃分為 4 個漸進式教學片段供分段示範與循環精練。',
  defaultInstrument: 'piano',
  notes: buildAddamsFamilyNotes(),
  chords: CHORDS,
  segments: SEGMENTS,
};
