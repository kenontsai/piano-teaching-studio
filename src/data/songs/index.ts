import type { SongData, TeachingSegment } from './types';
import { ADDAMS_FAMILY_SONG } from './addamsFamily';

/**
 * Built-in song registry.
 * To add new built-in songs in code, create a new file in `src/data/songs/<songName>.ts`
 * implementing `SongData` and append it to `BUILTIN_SONGS`.
 */
export const BUILTIN_SONGS: SongData[] = [ADDAMS_FAMILY_SONG];

const CUSTOM_SONGS_STORAGE_KEY = 'keyflow_studio_custom_songs_v1';

export function loadCustomSongs(): SongData[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_SONGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s.id === 'string' && Array.isArray(s.notes));
  } catch {
    return [];
  }
}

export function saveCustomSongs(songs: SongData[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_SONGS_STORAGE_KEY, JSON.stringify(songs));
  } catch {
    // ignore storage quota errors
  }
}

export function getAllSongs(): SongData[] {
  return [...BUILTIN_SONGS, ...loadCustomSongs()];
}

export function validateSongJson(input: unknown): { ok: true; song: SongData } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'JSON 格式必須為物件（SongData）。' };
  }
  const obj = input as Record<string, unknown>;
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    return { ok: false, error: '缺少必要欄位：title（曲名）。' };
  }
  if (!Array.isArray(obj.notes) || obj.notes.length === 0) {
    return { ok: false, error: '缺少必要欄位：notes（至少需包含 1 個音符事件）。' };
  }
  const bpm = typeof obj.bpm === 'number' && obj.bpm >= 30 && obj.bpm <= 260 ? obj.bpm : 100;
  const maxBeat = Math.max(
    ...obj.notes.map((n: unknown) => {
      const ev = n as { startBeat?: number; duration?: number };
      return (typeof ev.startBeat === 'number' ? ev.startBeat : 0) + (typeof ev.duration === 'number' ? ev.duration : 1);
    }),
    4
  );
  const totalMeasures =
    typeof obj.totalMeasures === 'number' && obj.totalMeasures >= 1
      ? obj.totalMeasures
      : Math.ceil(maxBeat / 4);
  const totalBeats = typeof obj.totalBeats === 'number' ? obj.totalBeats : totalMeasures * 4;

  const songId =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : `custom-${Date.now().toString(36)}`;

  const normalizedNotes = obj.notes.map((rawNote: unknown, idx: number) => {
    const ev = rawNote as Record<string, unknown>;
    return {
      id: typeof ev.id === 'string' ? ev.id : `${songId}-n-${idx}`,
      midi: typeof ev.midi === 'number' ? ev.midi : 60,
      noteName: typeof ev.noteName === 'string' ? ev.noteName : 'C4',
      startBeat: typeof ev.startBeat === 'number' ? ev.startBeat : 0,
      duration: typeof ev.duration === 'number' ? ev.duration : 1,
      hand: (ev.hand === 'left' || ev.hand === 'snap' ? ev.hand : 'right') as 'right' | 'left' | 'snap',
      finger: typeof ev.finger === 'number' ? (ev.finger as 1 | 2 | 3 | 4 | 5) : undefined,
      velocity: typeof ev.velocity === 'number' ? ev.velocity : 0.8,
      staccato: Boolean(ev.staccato),
      lyric: typeof ev.lyric === 'string' ? ev.lyric : undefined,
    };
  });

  const segments: TeachingSegment[] =
    Array.isArray(obj.segments) && obj.segments.length > 0
      ? (obj.segments as TeachingSegment[])
      : [
          {
            id: `${songId}-seg-1`,
            order: 1,
            title: '完整段落練習',
            subtitle: 'Full Piece Practice',
            startMeasure: 1,
            endMeasure: totalMeasures,
            startBeat: 0,
            endBeat: totalBeats,
            difficulty: '初階',
            tempoSuggestion: Math.max(60, Math.round(bpm * 0.8)),
            summary: '自訂匯入樂曲的預設練習段落，可搭配慢速播放與跟彈等待模式反覆熟練。',
            focusPoints: ['先用 0.75x 速度熟悉旋律線與雙手節奏對齊。'],
            handTips: {
              right: '保持手腕放鬆，跟著瀑布流藍色音條演奏主旋律。',
              left: '跟著綠色音條穩定低音伴奏拍點。',
              coordination: '建議先單手分段練熟再雙手合奏。',
            },
            rhythmPattern: {
              label: '基礎 4/4 拍節奏網格',
              beats: [
                { count: '1', action: 'accent', noteLabel: '重拍' },
                { count: '&', action: 'note' },
                { count: '2', action: 'note' },
                { count: '&', action: 'note' },
                { count: '3', action: 'accent', noteLabel: '次強拍' },
                { count: '&', action: 'note' },
                { count: '4', action: 'note' },
                { count: '&', action: 'note' },
              ],
            },
            practiceSteps: ['單手練習右手主旋律', '單手練習左手伴奏', '慢速合手後逐步加速至原速'],
            keyRangeHint: { rightMin: 60, rightMax: 76, leftMin: 48, leftMax: 60 },
          },
        ];

  const song: SongData = {
    id: songId,
    title: obj.title.trim(),
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '自訂擴充曲目',
    composer: typeof obj.composer === 'string' ? obj.composer : '自訂作者',
    arranger: typeof obj.arranger === 'string' ? obj.arranger : '使用者匯入',
    referenceUrl: typeof obj.referenceUrl === 'string' ? obj.referenceUrl : undefined,
    referenceChannel: typeof obj.referenceChannel === 'string' ? obj.referenceChannel : undefined,
    difficulty: (['入門', '初階', '中階', '進階'].includes(String(obj.difficulty))
      ? obj.difficulty
      : '初階') as SongData['difficulty'],
    keySignature: (['C', 'G', 'D', 'A', 'F', 'Bb', 'Eb', 'Ab'].includes(String(obj.keySignature))
      ? obj.keySignature
      : 'C') as SongData['keySignature'],
    keyDisplay: typeof obj.keyDisplay === 'string' ? obj.keyDisplay : 'C 大調',
    bpm,
    swingRatio: typeof obj.swingRatio === 'number' ? obj.swingRatio : 0.5,
    timeSignature: [4, 4],
    totalMeasures,
    totalBeats,
    tags: Array.isArray(obj.tags) ? obj.tags.map(String) : ['自訂擴充'],
    description:
      typeof obj.description === 'string'
        ? obj.description
        : '透過 JSON 擴充介面匯入的自訂鋼琴教學曲目。',
    defaultInstrument: obj.defaultInstrument === 'harpsichord' ? 'harpsichord' : 'piano',
    notes: normalizedNotes,
    chords: Array.isArray(obj.chords) ? (obj.chords as SongData['chords']) : [],
    segments,
    isCustom: true,
  };

  return { ok: true, song };
}

/** Ready-to-edit starter JSON template demonstrating how easy it is to expand the library */
export const NEW_SONG_JSON_TEMPLATE = JSON.stringify(
  {
    id: 'ode-to-joy-demo',
    title: 'Ode to Joy (快樂頌示範擴充曲)',
    subtitle: '貝多芬第九號交響曲主題 — 擴充曲目範例',
    composer: 'Ludwig van Beethoven',
    difficulty: '入門',
    keySignature: 'C',
    keyDisplay: 'C 大調',
    bpm: 112,
    swingRatio: 0.5,
    timeSignature: [4, 4],
    totalMeasures: 4,
    totalBeats: 16,
    tags: ['古典入門', '擴充範本', 'C 大調'],
    description: '示範如何以標準 JSON 結構擴充新曲目，一鍵匯入即可自動產生同步五線譜、瀑布流與教學片段！',
    defaultInstrument: 'piano',
    chords: [
      { startBeat: 0, symbol: 'C' },
      { startBeat: 4, symbol: 'G' },
      { startBeat: 8, symbol: 'C' },
      { startBeat: 12, symbol: 'G7 → C' },
    ],
    notes: [
      { midi: 64, noteName: 'E4', startBeat: 0, duration: 1, hand: 'right', finger: 3 },
      { midi: 48, noteName: 'C3', startBeat: 0, duration: 2, hand: 'left', finger: 5 },
      { midi: 55, noteName: 'G3', startBeat: 0, duration: 2, hand: 'left', finger: 1 },
      { midi: 64, noteName: 'E4', startBeat: 1, duration: 1, hand: 'right', finger: 3 },
      { midi: 65, noteName: 'F4', startBeat: 2, duration: 1, hand: 'right', finger: 4 },
      { midi: 67, noteName: 'G4', startBeat: 3, duration: 1, hand: 'right', finger: 5 },
      { midi: 67, noteName: 'G4', startBeat: 4, duration: 1, hand: 'right', finger: 5 },
      { midi: 43, noteName: 'G2', startBeat: 4, duration: 2, hand: 'left', finger: 5 },
      { midi: 55, noteName: 'G3', startBeat: 4, duration: 2, hand: 'left', finger: 1 },
      { midi: 65, noteName: 'F4', startBeat: 5, duration: 1, hand: 'right', finger: 4 },
      { midi: 64, noteName: 'E4', startBeat: 6, duration: 1, hand: 'right', finger: 3 },
      { midi: 62, noteName: 'D4', startBeat: 7, duration: 1, hand: 'right', finger: 2 },
      { midi: 60, noteName: 'C4', startBeat: 8, duration: 1, hand: 'right', finger: 1 },
      { midi: 48, noteName: 'C3', startBeat: 8, duration: 2, hand: 'left', finger: 5 },
      { midi: 55, noteName: 'G3', startBeat: 8, duration: 2, hand: 'left', finger: 1 },
      { midi: 60, noteName: 'C4', startBeat: 9, duration: 1, hand: 'right', finger: 1 },
      { midi: 62, noteName: 'D4', startBeat: 10, duration: 1, hand: 'right', finger: 2 },
      { midi: 64, noteName: 'E4', startBeat: 11, duration: 1, hand: 'right', finger: 3 },
      { midi: 64, noteName: 'E4', startBeat: 12, duration: 1.5, hand: 'right', finger: 3 },
      { midi: 43, noteName: 'G2', startBeat: 12, duration: 2, hand: 'left', finger: 5 },
      { midi: 62, noteName: 'D4', startBeat: 13.5, duration: 0.5, hand: 'right', finger: 2 },
      { midi: 62, noteName: 'D4', startBeat: 14, duration: 2, hand: 'right', finger: 2 },
      { midi: 48, noteName: 'C3', startBeat: 14, duration: 2, hand: 'left', finger: 5 },
    ],
    segments: [
      {
        id: 'ode-seg-1',
        order: 1,
        title: '核心主題四小節',
        subtitle: 'Main Theme (Measures 1–4)',
        startMeasure: 1,
        endMeasure: 4,
        startBeat: 0,
        endBeat: 16,
        difficulty: '入門',
        tempoSuggestion: 96,
        summary: '右手僅使用 C4–G4 五指固定把位即可輕鬆完成的主題旋律。',
        focusPoints: ['五指自然平放於 C-D-E-F-G，不需轉指即可流暢彈奏。'],
        handTips: {
          right: '3-3-4-5-5-4-3-2-1-1-2-3-3-2-2 連奏（Legato）。',
          left: '每兩拍彈奏一次五度伴奏音程，保持穩定支撐。',
          coordination: '雙手皆落於正拍，非常適合初學者建立合手自信！',
        },
        rhythmPattern: {
          label: '均勻四分音符步進',
          beats: [
            { count: '1', action: 'accent', noteLabel: 'E4' },
            { count: '2', action: 'note', noteLabel: 'E4' },
            { count: '3', action: 'note', noteLabel: 'F4' },
            { count: '4', action: 'note', noteLabel: 'G4' },
          ],
        },
        practiceSteps: ['先練右手五指位置', '加上左手五度和聲', '維持穩定四分音符速度'],
        keyRangeHint: { rightMin: 60, rightMax: 67, leftMin: 43, leftMax: 55 },
      },
    ],
  },
  null,
  2
);
