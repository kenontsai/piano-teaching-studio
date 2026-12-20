import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  Keyboard,
  Library,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Target,
  Volume2,
  VolumeX,
  Gauge,
  Sparkles,
} from 'lucide-react';
import { pianoEngine } from './audio/pianoEngine';
import { FallingNotesCanvas } from './components/FallingNotesCanvas';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SheetMusic } from './components/SheetMusic';
import { SongLibraryModal } from './components/SongLibraryModal';
import { TeachingSegmentPanel } from './components/TeachingSegmentPanel';
import { getAllSongs, loadCustomSongs, saveCustomSongs } from './data/songs';
import type { InstrumentPreset, SongData, TeachingSegment } from './data/songs/types';
import {
  applySwingToBeat,
  COMPUTER_KEY_TO_MIDI,
  getKeySignatureInfo,
} from './utils/musicTheory';

const SPEED_PRESETS = [0.5, 0.75, 0.85, 1.0, 1.15];

export function App() {
  const [songs, setSongs] = useState<SongData[]>(() => getAllSongs());
  const [currentSongId, setCurrentSongId] = useState<string>(() => getAllSongs()[0].id);
  const currentSong = useMemo(
    () => songs.find((s) => s.id === currentSongId) ?? songs[0],
    [songs, currentSongId]
  );

  const [selectedSegmentId, setSelectedSegmentId] = useState<string>(
    () => currentSong.segments[0]?.id ?? ''
  );
  const activeSegment: TeachingSegment = useMemo(
    () =>
      currentSong.segments.find((s) => s.id === selectedSegmentId) ??
      currentSong.segments[0],
    [currentSong, selectedSegmentId]
  );

  // Playback & Practice States
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [loopSegment, setLoopSegment] = useState(false);
  const [waitMode, setWaitMode] = useState(false);
  const [handFilter, setHandFilter] = useState<'both' | 'right' | 'left'>('both');
  const [instrument, setInstrument] = useState<InstrumentPreset>(
    currentSong.defaultInstrument
  );
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [showSheetMusic, setShowSheetMusic] = useState(true);
  const [showNoteLabels, setShowNoteLabels] = useState(true);
  const [showFingers, setShowFingers] = useState(true);
  const [showQwertyHints, setShowQwertyHints] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [midiStatus, setMidiStatus] = useState<'unavailable' | 'ready' | 'connected'>(
    'unavailable'
  );

  // Interactive Keyboard & Wait-Mode State
  const [userPressedMidis, setUserPressedMidis] = useState<Set<number>>(() => new Set());
  const [waitingMidis, setWaitingMidis] = useState<number[]>([]);
  const [snapFlash, setSnapFlash] = useState(false);

  // Refs for smooth 60fps audio/visual sync without stale closures
  const currentBeatRef = useRef(0);
  const isPlayingRef = useRef(false);
  const playedNoteIdsRef = useRef<Set<string>>(new Set());
  const satisfiedWaitBeatsRef = useRef<Set<number>>(new Set());
  const waitingMidisRef = useRef<number[]>([]);
  const waitingBeatRef = useRef<number | null>(null);
  const lastMetronomeBeatRef = useRef<number>(-1);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  // Sync refs
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    pianoEngine.setPreset(instrument);
  }, [instrument]);

  useEffect(() => {
    pianoEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    pianoEngine.setVolume(volume);
  }, [volume]);

  // Reset state cleanly when switching songs
  const handleSelectSong = useCallback((song: SongData) => {
    setIsPlaying(false);
    isPlayingRef.current = false;
    pianoEngine.stopAll();
    setCurrentSongId(song.id);
    setSelectedSegmentId(song.segments[0]?.id ?? '');
    setCurrentBeat(0);
    currentBeatRef.current = 0;
    setSpeedMultiplier(1.0);
    setLoopSegment(false);
    setWaitMode(false);
    setWaitingMidis([]);
    waitingMidisRef.current = [];
    waitingBeatRef.current = null;
    setInstrument(song.defaultInstrument);
    playedNoteIdsRef.current.clear();
    satisfiedWaitBeatsRef.current.clear();
    lastMetronomeBeatRef.current = -1;
  }, []);

  const seekToBeat = useCallback((beat: number) => {
    const clamped = Math.max(0, Math.min(currentSong.totalBeats, beat));
    currentBeatRef.current = clamped;
    setCurrentBeat(clamped);
    playedNoteIdsRef.current.clear();
    satisfiedWaitBeatsRef.current.clear();
    setWaitingMidis([]);
    waitingMidisRef.current = [];
    waitingBeatRef.current = null;
    lastMetronomeBeatRef.current = Math.floor(clamped) - 1;
    // Mark notes strictly before clamped beat as already played so they don't burst
    for (const ev of currentSong.notes) {
      if (ev.id && ev.startBeat < clamped - 0.02) {
        playedNoteIdsRef.current.add(ev.id);
      }
    }
  }, [currentSong]);

  // Select a teaching segment & jump playhead to its start
  const handleSelectSegment = useCallback(
    (seg: TeachingSegment) => {
      setSelectedSegmentId(seg.id);
      seekToBeat(seg.startBeat);
    },
    [seekToBeat]
  );

  // One-click "Segment Demo" (教學片段示範)
  const handleDemoSegment = useCallback(
    (seg: TeachingSegment, slowMode = false) => {
      pianoEngine.unlock();
      setSelectedSegmentId(seg.id);
      setWaitMode(false);
      setLoopSegment(true);
      if (slowMode) {
        const targetMult = Math.max(0.5, Math.min(1.0, seg.tempoSuggestion / currentSong.bpm));
        setSpeedMultiplier(Math.round(targetMult * 20) / 20);
      }
      seekToBeat(seg.startBeat);
      setIsPlaying(true);
      isPlayingRef.current = true;
      lastFrameTimeRef.current = performance.now();
    },
    [currentSong.bpm, seekToBeat]
  );

  // One-click "Wait-for-Note Practice" for a segment
  const handleStartWaitPractice = useCallback(
    (seg: TeachingSegment) => {
      pianoEngine.unlock();
      setSelectedSegmentId(seg.id);
      setWaitMode(true);
      setLoopSegment(true);
      seekToBeat(seg.startBeat);
      setIsPlaying(true);
      isPlayingRef.current = true;
      lastFrameTimeRef.current = performance.now();
    },
    [seekToBeat]
  );

  const togglePlay = useCallback(() => {
    pianoEngine.unlock();
    if (isPlayingRef.current) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      pianoEngine.stopAll();
    } else {
      if (currentBeatRef.current >= currentSong.totalBeats - 0.1) {
        seekToBeat(loopSegment ? activeSegment.startBeat : 0);
      }
      setIsPlaying(true);
      isPlayingRef.current = true;
      lastFrameTimeRef.current = performance.now();
    }
  }, [activeSegment.startBeat, currentSong.totalBeats, loopSegment, seekToBeat]);

  const handleRestart = useCallback(() => {
    seekToBeat(loopSegment ? activeSegment.startBeat : 0);
  }, [activeSegment.startBeat, loopSegment, seekToBeat]);

  // Handle user pressing a key (Mouse, Touch, QWERTY, or MIDI)
  const handleUserKeyDown = useCallback(
    (midi: number) => {
      pianoEngine.unlock();
      pianoEngine.playNote(midi, {
        durationSec: 1.0,
        velocity: 0.88,
        voiceId: `user-${midi}`,
      });
      setUserPressedMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });

      // Check Wait-for-Note Mode satisfaction!
      if (waitingMidisRef.current.length > 0 && waitingMidisRef.current.includes(midi)) {
        const remaining = waitingMidisRef.current.filter((m) => m !== midi);
        waitingMidisRef.current = remaining;
        setWaitingMidis(remaining);
        if (remaining.length === 0 && waitingBeatRef.current !== null) {
          satisfiedWaitBeatsRef.current.add(waitingBeatRef.current);
          waitingBeatRef.current = null;
          lastFrameTimeRef.current = performance.now();
        }
      }
    },
    []
  );

  const handleUserKeyUp = useCallback((midi: number) => {
    pianoEngine.stopVoice(`user-${midi}`);
    setUserPressedMidis((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  // Main 60fps Playback & Audio Scheduling Loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastFrameTimeRef.current = performance.now();
    const swingRatio = currentSong.swingRatio ?? 0.5;
    const effectiveBpm = currentSong.bpm * speedMultiplier;
    const beatsPerSec = effectiveBpm / 60;

    const tick = (now: number) => {
      if (!isPlayingRef.current) return;

      const dtSec = Math.min(0.08, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      // If currently paused in Wait Mode waiting for user key press, stay at currentBeat
      if (waitMode && waitingMidisRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const prevBeat = currentBeatRef.current;
      let nextBeat = prevBeat + dtSec * beatsPerSec;

      // Check Wait-for-Note Mode: pause at upcoming target chord/note until learner plays it
      if (waitMode) {
        const upcomingTargets = currentSong.notes.filter((ev) => {
          if (ev.hand === 'snap') return false;
          if (handFilter !== 'both' && ev.hand !== handFilter) return false;
          const bKey = Math.round(ev.startBeat * 100);
          if (satisfiedWaitBeatsRef.current.has(bKey)) return false;
          return ev.startBeat >= prevBeat - 0.02 && ev.startBeat <= nextBeat + 0.02;
        });

        if (upcomingTargets.length > 0) {
          const earliestBeat = Math.min(...upcomingTargets.map((n) => n.startBeat));
          const bKey = Math.round(earliestBeat * 100);
          const chordMidis = Array.from(
            new Set(
              upcomingTargets
                .filter((n) => Math.abs(n.startBeat - earliestBeat) < 0.04)
                .map((n) => n.midi)
            )
          );
          currentBeatRef.current = earliestBeat;
          setCurrentBeat(earliestBeat);
          waitingMidisRef.current = chordMidis;
          waitingBeatRef.current = bKey;
          setWaitingMidis(chordMidis);
          rafRef.current = requestAnimationFrame(tick);
          return;
        }
      }

      // Segment Loop or Song End Handling
      if (loopSegment && activeSegment) {
        if (nextBeat >= activeSegment.endBeat) {
          nextBeat = activeSegment.startBeat;
          playedNoteIdsRef.current.clear();
          satisfiedWaitBeatsRef.current.clear();
          for (const ev of currentSong.notes) {
            if (ev.id && ev.startBeat < activeSegment.startBeat - 0.02) {
              playedNoteIdsRef.current.add(ev.id);
            }
          }
          lastMetronomeBeatRef.current = Math.floor(nextBeat) - 1;
        }
      } else if (nextBeat >= currentSong.totalBeats) {
        currentBeatRef.current = currentSong.totalBeats;
        setCurrentBeat(currentSong.totalBeats);
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }

      // Metronome Beat Tick
      if (metronomeOn) {
        const beatFloor = Math.floor(nextBeat);
        if (beatFloor > lastMetronomeBeatRef.current && beatFloor >= 0) {
          lastMetronomeBeatRef.current = beatFloor;
          pianoEngine.playMetronome(beatFloor % 4 === 0);
        }
      }

      // Trigger Notes & Snaps crossing swung playhead
      const swungNext = applySwingToBeat(nextBeat, swingRatio);
      for (const ev of currentSong.notes) {
        if (!ev.id || playedNoteIdsRef.current.has(ev.id)) continue;
        const swungNoteStart = applySwingToBeat(ev.startBeat, swingRatio);
        if (swungNoteStart <= swungNext && ev.startBeat >= prevBeat - 0.25) {
          playedNoteIdsRef.current.add(ev.id);

          if (ev.hand === 'snap') {
            pianoEngine.playSnap(ev.velocity ?? 0.9);
            setSnapFlash(true);
            window.setTimeout(() => setSnapFlash(false), 180);
            continue;
          }

          // Respect Hand Isolation filter (only play selected hand; in wait mode, accompaniment still plays)
          const isMutedByHandFilter = handFilter !== 'both' && ev.hand !== handFilter;
          if (!isMutedByHandFilter && !waitMode) {
            pianoEngine.playNote(ev.midi, {
              durationSec: (ev.duration / beatsPerSec) * (ev.staccato ? 0.55 : 0.96),
              velocity: ev.velocity ?? 0.82,
              staccato: ev.staccato,
            });
          } else if (waitMode && isMutedByHandFilter) {
            // In single-hand Wait Mode, gently play the other hand as live accompaniment!
            pianoEngine.playNote(ev.midi, {
              durationSec: (ev.duration / beatsPerSec) * 0.85,
              velocity: (ev.velocity ?? 0.7) * 0.72,
              staccato: ev.staccato,
            });
          }
        }
      }

      currentBeatRef.current = nextBeat;
      setCurrentBeat(nextBeat);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [
    isPlaying,
    currentSong,
    speedMultiplier,
    loopSegment,
    activeSegment,
    waitMode,
    handFilter,
    metronomeOn,
  ]);

  // Computer QWERTY Keyboard & Spacebar Shortcuts
  useEffect(() => {
    const pressedKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower in COMPUTER_KEY_TO_MIDI && !pressedKeys.has(lower)) {
        pressedKeys.add(lower);
        handleUserKeyDown(COMPUTER_KEY_TO_MIDI[lower]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      if (lower in COMPUTER_KEY_TO_MIDI) {
        pressedKeys.delete(lower);
        handleUserKeyUp(COMPUTER_KEY_TO_MIDI[lower]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleUserKeyDown, handleUserKeyUp, togglePlay]);

  // Optional Web MIDI API Support for Physical Digital Pianos!
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) return;
    let active = true;
    (navigator as Navigator & { requestMIDIAccess: () => Promise<MIDIAccess> })
      .requestMIDIAccess()
      .then((midiAccess) => {
        if (!active) return;
        const bindInputs = () => {
          let count = 0;
          midiAccess.inputs.forEach((input) => {
            count++;
            input.onmidimessage = (msg: MIDIMessageEvent) => {
              const data = msg.data;
              if (!data || data.length < 3) return;
              const [status, note, vel] = data;
              const cmd = status & 0xf0;
              if (cmd === 0x90 && vel > 0) {
                handleUserKeyDown(note);
              } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
                handleUserKeyUp(note);
              }
            };
          });
          setMidiStatus(count > 0 ? 'connected' : 'ready');
        };
        bindInputs();
        midiAccess.onstatechange = bindInputs;
      })
      .catch(() => {
        if (active) setMidiStatus('unavailable');
      });
    return () => {
      active = false;
    };
  }, [handleUserKeyDown, handleUserKeyUp]);

  // Compute currently lit keys on the piano from playback
  const { activeRightMidis, activeLeftMidis } = useMemo(() => {
    const rh = new Set<number>();
    const lh = new Set<number>();
    for (const ev of currentSong.notes) {
      if (ev.hand === 'snap') continue;
      if (handFilter !== 'both' && ev.hand !== handFilter) continue;
      if (currentBeat >= ev.startBeat && currentBeat < ev.startBeat + ev.duration) {
        if (ev.hand === 'right') rh.add(ev.midi);
        else lh.add(ev.midi);
      }
    }
    return { activeRightMidis: rh, activeLeftMidis: lh };
  }, [currentSong.notes, currentBeat, handFilter]);

  const currentMeasure = Math.min(
    currentSong.totalMeasures,
    Math.floor(currentBeat / 4) + 1
  );
  const currentChord = useMemo(() => {
    let found = currentSong.chords[0]?.symbol ?? '—';
    for (const c of currentSong.chords) {
      if (c.startBeat <= currentBeat + 0.05) found = c.symbol;
      else break;
    }
    return found;
  }, [currentSong.chords, currentBeat]);

  const preferFlats = useMemo(
    () => getKeySignatureInfo(currentSong.keySignature).preferFlats,
    [currentSong.keySignature]
  );

  // Custom song library management
  const handleAddCustomSong = (newSong: SongData) => {
    const existingCustom = loadCustomSongs().filter((s) => s.id !== newSong.id);
    const updatedCustom = [...existingCustom, newSong];
    saveCustomSongs(updatedCustom);
    setSongs(getAllSongs());
  };

  const handleDeleteCustomSong = (songId: string) => {
    const updatedCustom = loadCustomSongs().filter((s) => s.id !== songId);
    saveCustomSongs(updatedCustom);
    const nextAll = getAllSongs();
    setSongs(nextAll);
    if (currentSongId === songId) {
      handleSelectSong(nextAll[0]);
    }
  };

  const effectiveBpm = Math.round(currentSong.bpm * speedMultiplier);

  return (
    <div className="studio-app">
      {/* Top Studio Navigation Bar */}
      <header className="studio-header">
        <div className="brand-block">
          <div className="brand-logo" aria-hidden="true">
            <Music size={18} />
          </div>
          <div>
            <div className="brand-name">
              KeyFlow Studio <span className="brand-tag">互動鋼琴視覺教學</span>
            </div>
            <div className="song-headline">
              <span className="song-title-text">{currentSong.title}</span>
              <span className="song-divider">·</span>
              <span className="song-key-badge">{currentSong.keyDisplay}</span>
              {currentSong.referenceUrl && (
                <a
                  href={currentSong.referenceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="yt-ref-pill"
                  title="前往 YouTube 參考原教學影片"
                >
                  <ExternalLink size={11} />
                  參考影片 ({currentSong.referenceChannel ?? 'YouTube'})
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="header-right-actions">
          {midiStatus === 'connected' && (
            <span className="midi-pill is-connected" title="已偵測到外接 MIDI 鍵盤">
              ● MIDI 已連線
            </span>
          )}
          <button
            type="button"
            className="btn-library"
            onClick={() => setLibraryOpen(true)}
          >
            <Library size={15} />
            <span>曲目庫 ({songs.length}) / 擴充歌曲</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Workspace: Left Studio Stage + Right Segment Teaching Panel */}
      <div className="studio-workspace">
        <main className="stage-column">
          {/* Transport & Practice Control Toolbar */}
          <section className="control-dock" aria-label="播放與練習控制列">
            <div className="control-group transport-group">
              <button
                type="button"
                className="btn-play-main"
                onClick={togglePlay}
                aria-label={isPlaying ? '暫停播放' : '開始播放'}
              >
                {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                <span>{isPlaying ? '暫停' : '播放示範'}</span>
              </button>

              <button
                type="button"
                className="btn-control-icon"
                onClick={handleRestart}
                title="回到起點重播"
                aria-label="回到起點重播"
              >
                <RotateCcw size={15} />
              </button>

              <button
                type="button"
                className={`btn-control-pill ${loopSegment ? 'is-active' : ''}`}
                onClick={() => setLoopSegment((v) => !v)}
                title="循環播放目前選取的教學片段"
              >
                <Repeat size={14} />
                <span>循環片段 {activeSegment.order}</span>
              </button>

              <button
                type="button"
                className={`btn-control-pill ${waitMode ? 'is-active-amber' : ''}`}
                onClick={() => {
                  setWaitMode((v) => !v);
                  setWaitingMidis([]);
                  waitingMidisRef.current = [];
                }}
                title="跟彈等待模式：播放會停在每個音等待您彈對琴鍵"
              >
                <Target size={14} />
                <span>跟彈等待</span>
              </button>
            </div>

            {/* Live Measure / Chord / Snap Readout */}
            <div className="live-telemetry">
              <div className="telemetry-item">
                <span className="telemetry-label">小節</span>
                <span className="telemetry-value">
                  {currentMeasure} <small>/ {currentSong.totalMeasures}</small>
                </span>
              </div>
              <div className="telemetry-item">
                <span className="telemetry-label">和弦</span>
                <span className="telemetry-value chord-val">{currentChord}</span>
              </div>
              <div className={`telemetry-snap ${snapFlash ? 'is-flashing' : ''}`}>
                <Sparkles size={13} />
                <span>SNAP</span>
              </div>
            </div>

            {/* Practice Modifiers: Tempo, Hand Isolation, Timbre, Display */}
            <div className="control-group modifiers-group">
              {/* Hand Isolation */}
              <div className="segmented-control" role="group" aria-label="單雙手選擇">
                {(
                  [
                    { id: 'both', label: '雙手' },
                    { id: 'right', label: '僅右手' },
                    { id: 'left', label: '僅左手' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`seg-btn ${handFilter === item.id ? 'is-active' : ''}`}
                    onClick={() => setHandFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Tempo Selector */}
              <div className="speed-control" title="調整練習速度">
                <Gauge size={14} className="muted-icon" />
                <select
                  aria-label="播放速度"
                  value={speedMultiplier}
                  onChange={(e) => setSpeedMultiplier(parseFloat(e.target.value))}
                  className="studio-select"
                >
                  {SPEED_PRESETS.map((sp) => (
                    <option key={sp} value={sp}>
                      {Math.round(sp * 100)}% ({Math.round(currentSong.bpm * sp)} BPM)
                    </option>
                  ))}
                  {!SPEED_PRESETS.includes(speedMultiplier) && (
                    <option value={speedMultiplier}>
                      {Math.round(speedMultiplier * 100)}% ({effectiveBpm} BPM)
                    </option>
                  )}
                </select>
              </div>

              {/* Instrument Timbre (Grand Piano vs Harpsichord!) */}
              <div className="segmented-control" role="group" aria-label="樂器音色">
                <button
                  type="button"
                  className={`seg-btn ${instrument === 'piano' ? 'is-active' : ''}`}
                  onClick={() => setInstrument('piano')}
                >
                  鋼琴
                </button>
                <button
                  type="button"
                  className={`seg-btn ${instrument === 'harpsichord' ? 'is-active' : ''}`}
                  onClick={() => setInstrument('harpsichord')}
                  title="阿達一族原曲經典大鍵琴音色"
                >
                  大鍵琴
                </button>
              </div>

              {/* Display & Utility Toggles */}
              <button
                type="button"
                className={`btn-control-icon ${metronomeOn ? 'is-active' : ''}`}
                onClick={() => setMetronomeOn((v) => !v)}
                title="節拍器開關"
                aria-label="節拍器開關"
              >
                <span className="metro-text">拍</span>
              </button>

              <button
                type="button"
                className={`btn-control-icon ${showSheetMusic ? 'is-active' : ''}`}
                onClick={() => setShowSheetMusic((v) => !v)}
                title="顯示或隱藏同步五線譜"
                aria-label="顯示或隱藏同步五線譜"
              >
                {showSheetMusic ? <Eye size={15} /> : <EyeOff size={15} />}
              </button>

              <button
                type="button"
                className={`btn-control-icon ${showQwertyHints ? 'is-active' : ''}`}
                onClick={() => setShowQwertyHints((v) => !v)}
                title="顯示電腦鍵盤對應按鍵（A-L 彈奏 C4-D5）"
                aria-label="顯示電腦鍵盤按鍵提示"
              >
                <Keyboard size={15} />
              </button>

              <button
                type="button"
                className="btn-control-icon"
                onClick={() => setMuted((v) => !v)}
                title={muted ? '取消靜音' : '靜音'}
                aria-label={muted ? '取消靜音' : '靜音'}
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          </section>

          {/* Interactive Timeline Scrubber with Segment Markers */}
          <div className="timeline-bar">
            <div className="timeline-segments-track">
              {currentSong.segments.map((seg) => {
                const leftPct = (seg.startBeat / currentSong.totalBeats) * 100;
                const widthPct = ((seg.endBeat - seg.startBeat) / currentSong.totalBeats) * 100;
                const isActive = seg.id === activeSegment.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    className={`timeline-seg-pill ${isActive ? 'is-active' : ''}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    onClick={() => handleSelectSegment(seg)}
                    title={`跳至片段 ${seg.order}：${seg.title}`}
                  >
                    <span>
                      {seg.order}. {seg.title}
                    </span>
                  </button>
                );
              })}
            </div>
            <input
              type="range"
              min={0}
              max={currentSong.totalBeats}
              step={0.25}
              value={currentBeat}
              onChange={(e) => seekToBeat(parseFloat(e.target.value))}
              className="timeline-slider"
              aria-label="樂曲播放進度軸"
            />
          </div>

          {/* Synchronized Grand Staff Sheet Music */}
          {showSheetMusic && (
            <SheetMusic
              song={currentSong}
              currentBeat={currentBeat}
              isPlaying={isPlaying}
              activeSegment={activeSegment}
              handFilter={handFilter}
              showFingers={showFingers}
              onSeekBeat={seekToBeat}
            />
          )}

          {/* Synthesia / TutorialsByHugo Waterfall + Interactive 61-Key Piano */}
          <section className="piano-stage-card" aria-label="落鍵瀑布流與虛擬鋼琴">
            <FallingNotesCanvas
              song={currentSong}
              currentBeat={currentBeat}
              activeSegment={activeSegment}
              loopSegment={loopSegment}
              handFilter={handFilter}
              showNoteLabels={showNoteLabels}
              showFingers={showFingers}
              waitingMidis={waitingMidis}
            />
            <PianoKeyboard
              activeRightMidis={activeRightMidis}
              activeLeftMidis={activeLeftMidis}
              userPressedMidis={userPressedMidis}
              waitingMidis={waitingMidis}
              activeSegment={activeSegment}
              showNoteLabels={showNoteLabels}
              showQwertyHints={showQwertyHints}
              preferFlats={preferFlats}
              onKeyDown={handleUserKeyDown}
              onKeyUp={handleUserKeyUp}
            />

            {/* Bottom Micro-Status Strip */}
            <div className="stage-footer-bar">
              <div className="stage-footer-left">
                <label className="micro-toggle">
                  <input
                    type="checkbox"
                    checked={showNoteLabels}
                    onChange={(e) => setShowNoteLabels(e.target.checked)}
                  />
                  <span>顯示音名</span>
                </label>
                <label className="micro-toggle">
                  <input
                    type="checkbox"
                    checked={showFingers}
                    onChange={(e) => setShowFingers(e.target.checked)}
                  />
                  <span>顯示指法</span>
                </label>
                <label className="micro-toggle">
                  <span>音量</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(parseFloat(e.target.value))}
                    className="mini-volume-slider"
                    aria-label="主音量"
                  />
                </label>
              </div>
              <div className="stage-footer-right">
                <span>快捷鍵：Space 播放/暫停 · 鍵盤 A–L / Z–M 直接彈琴 · 支援外接 MIDI</span>
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => setLibraryOpen(true)}
                >
                  <BookOpen size={12} /> 管理 / 擴充曲目
                </button>
              </div>
            </div>
          </section>
        </main>

        {/* Right Teaching Segment Breakdown & Demo Panel */}
        <TeachingSegmentPanel
          song={currentSong}
          activeSegment={activeSegment}
          currentBeat={currentBeat}
          isPlaying={isPlaying}
          loopSegment={loopSegment}
          waitMode={waitMode}
          onSelectSegment={handleSelectSegment}
          onDemoSegment={handleDemoSegment}
          onToggleLoop={() => setLoopSegment((v) => !v)}
          onStartWaitPractice={handleStartWaitPractice}
        />
      </div>

      {/* Extensible Song Library & JSON Importer Modal */}
      <SongLibraryModal
        isOpen={libraryOpen}
        songs={songs}
        currentSongId={currentSong.id}
        onClose={() => setLibraryOpen(false)}
        onSelectSong={handleSelectSong}
        onAddCustomSong={handleAddCustomSong}
        onDeleteCustomSong={handleDeleteCustomSong}
      />
    </div>
  );
}

export default App;
