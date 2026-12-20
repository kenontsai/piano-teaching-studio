import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { NoteEvent, SongData, TeachingSegment } from '../data/songs/types';
import { getKeySignatureInfo, getStaffNotePlacement, type KeySigInfo } from '../utils/musicTheory';

interface SheetMusicProps {
  song: SongData;
  currentBeat: number;
  isPlaying: boolean;
  activeSegment: TeachingSegment | null;
  handFilter: 'both' | 'right' | 'left';
  showFingers: boolean;
  onSeekBeat: (beat: number) => void;
}

const BEAT_PX = 64;
const LEFT_HEADER_PX = 104;
const RIGHT_PAD_PX = 64;
const STAFF_LINE_GAP = 8; // 8px between staff lines -> 4px per diatonic step
const HALF_STEP = STAFF_LINE_GAP / 2;

// Treble staff lines (top to bottom): F5 (step 10), D5 (8), B4 (6), G4 (4), E4 (2)
const TREBLE_TOP_Y = 50; // F5
// Bass staff lines (top to bottom): A3 (step -2), F3 (-4), D3 (-6), B2 (-8), G2 (-10)
const BASS_TOP_Y = 120; // A3
const SVG_HEIGHT = 184;

function stepToTrebleY(step: number): number {
  return TREBLE_TOP_Y + (10 - step) * HALF_STEP;
}

function stepToBassY(step: number): number {
  return BASS_TOP_Y + (-2 - step) * HALF_STEP;
}

interface PrecomputedNote {
  ev: NoteEvent;
  x: number;
  y: number;
  isTreble: boolean;
  isHollow: boolean;
  isEighth: boolean;
  accidental: '' | '♯' | '♭' | '♮';
  stemUp: boolean;
  stemX: number;
  stemY2: number;
  ledgerYs: number[];
}

function precomputeNotes(notes: NoteEvent[], keySig: KeySigInfo): PrecomputedNote[] {
  return notes.map((ev) => {
    const x = LEFT_HEADER_PX + ev.startBeat * BEAT_PX;
    if (ev.hand === 'snap') {
      return {
        ev,
        x,
        y: TREBLE_TOP_Y - 7,
        isTreble: true,
        isHollow: false,
        isEighth: false,
        accidental: '',
        stemUp: true,
        stemX: x,
        stemY2: TREBLE_TOP_Y - 7,
        ledgerYs: [],
      };
    }

    const isTreble = ev.hand === 'right';
    const { diatonicStep, accidental } = getStaffNotePlacement(ev.noteName, keySig);
    const y = isTreble ? stepToTrebleY(diatonicStep) : stepToBassY(diatonicStep);
    const isHollow = ev.duration >= 1.9;
    const isEighth = ev.duration <= 0.6;
    const midStep = isTreble ? 6 : -6;
    const stemUp = diatonicStep < midStep;
    const stemX = stemUp ? x + 4.3 : x - 4.3;
    const stemLen = 22;
    const stemY2 = stemUp ? y - stemLen : y + stemLen;

    const ledgerYs: number[] = [];
    if (isTreble) {
      for (let s = 0; s >= diatonicStep; s -= 2) ledgerYs.push(stepToTrebleY(s));
      for (let s = 12; s <= diatonicStep; s += 2) ledgerYs.push(stepToTrebleY(s));
    } else {
      for (let s = 0; s <= diatonicStep; s += 2) ledgerYs.push(stepToBassY(s));
      for (let s = -12; s >= diatonicStep; s -= 2) ledgerYs.push(stepToBassY(s));
    }

    return {
      ev,
      x,
      y,
      isTreble,
      isHollow,
      isEighth,
      accidental,
      stemUp,
      stemX,
      stemY2,
      ledgerYs,
    };
  });
}

interface StaticScoreLayerProps {
  song: SongData;
  keySig: KeySigInfo;
  totalWidth: number;
  activeSegment: TeachingSegment | null;
  precomputedNotes: PrecomputedNote[];
  showFingers: boolean;
}

/**
 * Memoized static grand staff layer.
 * Never re-renders on 60fps currentBeat ticks — keeping frame cost near zero!
 */
const StaticScoreLayer: React.FC<StaticScoreLayerProps> = React.memo(
  ({ song, keySig, totalWidth, activeSegment, precomputedNotes, showFingers }) => {
    const measures = useMemo(() => {
      const arr: number[] = [];
      for (let m = 0; m <= song.totalMeasures; m++) arr.push(m);
      return arr;
    }, [song.totalMeasures]);

    return (
      <g className="sheet-static-layer">
        {/* Active Segment Highlight Background */}
        {activeSegment && (
          <rect
            x={LEFT_HEADER_PX + activeSegment.startBeat * BEAT_PX}
            y={6}
            width={(activeSegment.endBeat - activeSegment.startBeat) * BEAT_PX}
            height={SVG_HEIGHT - 12}
            rx={8}
            fill="rgba(56, 189, 248, 0.065)"
            stroke="rgba(56, 189, 248, 0.24)"
            strokeWidth={1}
          />
        )}

        {/* Segment Header Labels */}
        {song.segments.map((seg) => {
          const sx = LEFT_HEADER_PX + seg.startBeat * BEAT_PX;
          const isSelected = activeSegment?.id === seg.id;
          return (
            <g key={seg.id}>
              <rect
                x={sx + 2}
                y={4}
                width={Math.min(118, (seg.endBeat - seg.startBeat) * BEAT_PX - 6)}
                height={15}
                rx={4}
                fill={isSelected ? 'rgba(56, 189, 248, 0.25)' : 'rgba(148, 163, 184, 0.14)'}
              />
              <text
                x={sx + 7}
                y={14.5}
                fontSize="9"
                fontWeight="600"
                fill={isSelected ? '#7dd3fc' : '#94a3b8'}
              >
                片段 {seg.order}：{seg.title.slice(0, 7)}
              </text>
            </g>
          );
        })}

        {/* Treble & Bass 5 Staff Lines */}
        {[0, 1, 2, 3, 4].map((i) => (
          <React.Fragment key={i}>
            <line
              x1={18}
              y1={TREBLE_TOP_Y + i * STAFF_LINE_GAP}
              x2={totalWidth - 20}
              y2={TREBLE_TOP_Y + i * STAFF_LINE_GAP}
              stroke="rgba(148, 163, 184, 0.34)"
              strokeWidth={1}
            />
            <line
              x1={18}
              y1={BASS_TOP_Y + i * STAFF_LINE_GAP}
              x2={totalWidth - 20}
              y2={BASS_TOP_Y + i * STAFF_LINE_GAP}
              stroke="rgba(148, 163, 184, 0.34)"
              strokeWidth={1}
            />
          </React.Fragment>
        ))}

        {/* Left Grand Staff Brace & Clefs */}
        <line
          x1={18}
          y1={TREBLE_TOP_Y}
          x2={18}
          y2={BASS_TOP_Y + 4 * STAFF_LINE_GAP}
          stroke="rgba(226, 232, 240, 0.7)"
          strokeWidth={2}
        />
        <text x={24} y={TREBLE_TOP_Y + 29} fontSize="40" fill="#e2e8f0" fontFamily="serif">
          𝄞
        </text>
        <text x={25} y={BASS_TOP_Y + 27} fontSize="31" fill="#e2e8f0" fontFamily="serif">
          𝄢
        </text>

        {/* Key Signature Accidentals */}
        {keySig.trebleSteps.map((step, i) => (
          <text
            key={`ts-${i}`}
            x={55 + i * 8}
            y={stepToTrebleY(step) + 4}
            fontSize="14"
            fill="#cbd5e1"
            fontWeight="600"
          >
            {keySig.type === 'flat' ? '♭' : '♯'}
          </text>
        ))}
        {keySig.bassSteps.map((step, i) => (
          <text
            key={`bs-${i}`}
            x={55 + i * 8}
            y={stepToBassY(step) + 4}
            fontSize="14"
            fill="#cbd5e1"
            fontWeight="600"
          >
            {keySig.type === 'flat' ? '♭' : '♯'}
          </text>
        ))}

        {/* Time Signature */}
        <g fill="#cbd5e1" fontWeight="700" fontSize="14" textAnchor="middle">
          <text x={82} y={TREBLE_TOP_Y + 14}>
            {song.timeSignature[0]}
          </text>
          <text x={82} y={TREBLE_TOP_Y + 30}>
            {song.timeSignature[1]}
          </text>
          <text x={82} y={BASS_TOP_Y + 14}>
            {song.timeSignature[0]}
          </text>
          <text x={82} y={BASS_TOP_Y + 30}>
            {song.timeSignature[1]}
          </text>
        </g>

        {/* Measure Barlines & Numbers */}
        {measures.map((m) => {
          const bx = LEFT_HEADER_PX + m * 4 * BEAT_PX - 12;
          const isFinal = m === song.totalMeasures;
          return (
            <g key={m}>
              <line
                x1={bx}
                y1={TREBLE_TOP_Y}
                x2={bx}
                y2={BASS_TOP_Y + 4 * STAFF_LINE_GAP}
                stroke={isFinal ? 'rgba(226, 232, 240, 0.72)' : 'rgba(148, 163, 184, 0.28)'}
                strokeWidth={isFinal ? 2.5 : 1}
              />
              {!isFinal && (
                <text
                  x={bx + 3}
                  y={BASS_TOP_Y + 4 * STAFF_LINE_GAP + 26}
                  fontSize="9"
                  fill="rgba(148, 163, 184, 0.65)"
                  fontFamily="JetBrains Mono, monospace"
                >
                  M{m + 1}
                </text>
              )}
            </g>
          );
        })}

        {/* Chord Symbols */}
        {song.chords.map((c, i) => (
          <text
            key={`ch-${i}`}
            x={LEFT_HEADER_PX + c.startBeat * BEAT_PX}
            y={33}
            fontSize="11"
            fontWeight="700"
            fill="#c4b5fd"
            textAnchor="middle"
          >
            {c.symbol}
          </text>
        ))}

        {/* Base Static Notes & Snaps */}
        {precomputedNotes.map((item) => {
          const { ev, x, y, isTreble, isHollow, isEighth, accidental, stemUp, stemX, stemY2, ledgerYs } =
            item;

          if (ev.hand === 'snap') {
            return (
              <g key={ev.id}>
                <line
                  x1={x}
                  y1={TREBLE_TOP_Y - 2}
                  x2={x}
                  y2={BASS_TOP_Y + 4 * STAFF_LINE_GAP}
                  stroke="rgba(251, 191, 36, 0.14)"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#d97706"
                >
                  ✕
                </text>
                <text
                  x={x}
                  y={y - 10}
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="600"
                  fill="rgba(251, 191, 36, 0.78)"
                >
                  SNAP
                </text>
              </g>
            );
          }

          const baseColor = isTreble ? '#e2e8f0' : '#cbd5e1';

          return (
            <g key={ev.id}>
              {ledgerYs.map((ly, idx) => (
                <line
                  key={idx}
                  x1={x - 8}
                  y1={ly}
                  x2={x + 8}
                  y2={ly}
                  stroke="rgba(203, 213, 225, 0.55)"
                  strokeWidth={1}
                />
              ))}

              {accidental && (
                <text
                  x={x - 10.5}
                  y={y + 3.5}
                  fontSize="12"
                  fontWeight="600"
                  fill="#f8fafc"
                  textAnchor="middle"
                >
                  {accidental}
                </text>
              )}

              <ellipse
                cx={x}
                cy={y}
                rx={4.8}
                ry={3.5}
                transform={`rotate(-18 ${x} ${y})`}
                fill={isHollow ? '#0f172a' : baseColor}
                stroke={baseColor}
                strokeWidth={isHollow ? 1.7 : 0.8}
              />

              {ev.duration < 3.5 && (
                <line
                  x1={stemX}
                  y1={y}
                  x2={stemX}
                  y2={stemY2}
                  stroke={baseColor}
                  strokeWidth={1.35}
                />
              )}

              {isEighth && (
                <path
                  d={
                    stemUp
                      ? `M ${stemX} ${stemY2} C ${stemX + 6} ${stemY2 + 3}, ${stemX + 7} ${stemY2 + 10}, ${stemX + 3} ${stemY2 + 13}`
                      : `M ${stemX} ${stemY2} C ${stemX + 6} ${stemY2 - 3}, ${stemX + 7} ${stemY2 - 10}, ${stemX + 3} ${stemY2 - 13}`
                  }
                  fill="none"
                  stroke={baseColor}
                  strokeWidth={1.5}
                  strokeLinecap="round"
                />
              )}

              {ev.staccato && (
                <circle
                  cx={x}
                  cy={stemUp ? y + 7.5 : y - 7.5}
                  r={1.6}
                  fill="#94a3b8"
                />
              )}

              {showFingers && ev.finger && (
                <text
                  x={x}
                  y={isTreble ? TREBLE_TOP_Y - 6 : BASS_TOP_Y + 4 * STAFF_LINE_GAP + 13}
                  fontSize="9"
                  fontWeight="600"
                  textAnchor="middle"
                  fill={isTreble ? 'rgba(56, 189, 248, 0.88)' : 'rgba(52, 211, 153, 0.88)'}
                >
                  {ev.finger}
                </text>
              )}

              {ev.lyric && (
                <text
                  x={x}
                  y={101}
                  fontSize="9.5"
                  fontWeight="500"
                  textAnchor="middle"
                  fill="rgba(226, 232, 240, 0.82)"
                >
                  {ev.lyric}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }
);

StaticScoreLayer.displayName = 'StaticScoreLayer';

export const SheetMusic: React.FC<SheetMusicProps> = ({
  song,
  currentBeat,
  isPlaying,
  activeSegment,
  handFilter,
  showFingers,
  onSeekBeat,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Refs for buttery-smooth sub-pixel camera tracking, wheel inertia & drag panning
  const playheadXRef = useRef<number>(LEFT_HEADER_PX);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const smoothScrollRef = useRef<number>(0);
  const wheelTargetRef = useRef<number | null>(null);
  const manualOverrideUntilRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const didDragRef = useRef<boolean>(false);
  const dragStartXRef = useRef<number>(0);
  const dragStartScrollRef = useRef<number>(0);
  const [isDraggingUI, setIsDraggingUI] = useState(false);

  const keySig = useMemo(() => getKeySignatureInfo(song.keySignature), [song.keySignature]);
  const totalWidth = LEFT_HEADER_PX + song.totalBeats * BEAT_PX + RIGHT_PAD_PX;
  const playheadX = LEFT_HEADER_PX + Math.max(0, Math.min(song.totalBeats, currentBeat)) * BEAT_PX;

  playheadXRef.current = playheadX;
  isPlayingRef.current = isPlaying;

  // Reset scroll cleanly on song change
  useEffect(() => {
    const el = scrollRef.current;
    smoothScrollRef.current = 0;
    wheelTargetRef.current = null;
    manualOverrideUntilRef.current = 0;
    if (el) el.scrollLeft = 0;
    if (svgRef.current) svgRef.current.style.transform = 'translate3d(0px, 0, 0)';
  }, [song.id]);

  // Continuous 60/120fps exponential smoothing + sub-pixel GPU translate3d camera loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const applySubpixelScroll = (el: HTMLDivElement, val: number) => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clamped = Math.max(0, Math.min(maxScroll, val));
      const intScroll = Math.floor(clamped);
      const frac = clamped - intScroll;

      if (el.scrollLeft !== intScroll) {
        el.scrollLeft = intScroll;
      }
      if (svgRef.current) {
        // Sub-pixel GPU compositing eliminates 1px integer staircase jitter!
        svgRef.current.style.transform = `translate3d(${-frac.toFixed(3)}px, 0, 0)`;
      }
      smoothScrollRef.current = clamped;
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const el = scrollRef.current;
      if (el && !isDraggingRef.current) {
        const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);

        if (wheelTargetRef.current !== null) {
          // Smooth inertial horizontal wheel scroll
          const target = Math.max(0, Math.min(maxScroll, wheelTargetRef.current));
          const diff = target - smoothScrollRef.current;
          if (Math.abs(diff) < 0.15) {
            applySubpixelScroll(el, target);
            wheelTargetRef.current = null;
          } else {
            const next = smoothScrollRef.current + diff * (1 - Math.exp(-dt * 15));
            applySubpixelScroll(el, next);
          }
        } else if (now > manualOverrideUntilRef.current) {
          // Silky auto-follow playhead camera (smooth continuous tracking while playing, smooth glide on jump)
          const viewW = el.clientWidth;
          const target = Math.max(0, Math.min(maxScroll, playheadXRef.current - viewW * 0.32));
          const diff = target - smoothScrollRef.current;

          if (Math.abs(diff) > 0.08) {
            const damping = isPlayingRef.current ? 14 : 11;
            const next = smoothScrollRef.current + diff * (1 - Math.exp(-dt * damping));
            applySubpixelScroll(el, next);
          } else if (Math.abs(diff) > 0.001) {
            applySubpixelScroll(el, target);
          }
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [song.id]);

  // Native smooth wheel horizontal scrolling (vertical mouse wheel & trackpad horizontal swipe)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll <= 0) return;

      e.preventDefault();
      manualOverrideUntilRef.current = performance.now() + 2400;
      const base = wheelTargetRef.current ?? smoothScrollRef.current;
      wheelTargetRef.current = Math.max(0, Math.min(maxScroll, base + delta * 1.15));
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Precompute all note positions only when song/handFilter changes
  const precomputedNotes = useMemo(() => {
    const filtered = song.notes.filter((n) => {
      if (n.hand === 'snap') return true;
      if (handFilter === 'both') return true;
      return n.hand === handFilter;
    });
    return precomputeNotes(filtered, keySig);
  }, [song.notes, handFilter, keySig]);

  // Only render a tiny dynamic overlay for the handful of currently active notes (2-6 nodes instead of 400+)
  const activeNoteItems = useMemo(() => {
    return precomputedNotes.filter(
      ({ ev }) =>
        currentBeat >= ev.startBeat - 0.04 &&
        currentBeat < ev.startBeat + Math.max(0.32, ev.duration)
    );
  }, [precomputedNotes, currentBeat]);

  // Drag-to-pan + click-to-seek handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scrollRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    didDragRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollRef.current = el.scrollLeft;
    wheelTargetRef.current = null;
    setIsDraggingUI(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > 5) {
      didDragRef.current = true;
    }
    if (didDragRef.current) {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const nextScroll = Math.max(0, Math.min(maxScroll, dragStartScrollRef.current - dx));
      el.scrollLeft = nextScroll;
      smoothScrollRef.current = nextScroll;
      if (svgRef.current) svgRef.current.style.transform = 'translate3d(0px, 0, 0)';
      manualOverrideUntilRef.current = performance.now() + 2400;
    }
  };

  const endDrag = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingUI(false);
  };

  const handleNativeScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    // Sync when user drags the native scrollbar thumb directly
    if (Math.abs(el.scrollLeft - Math.floor(smoothScrollRef.current)) > 3) {
      smoothScrollRef.current = el.scrollLeft;
      wheelTargetRef.current = null;
      manualOverrideUntilRef.current = performance.now() + 2200;
      if (svgRef.current) svgRef.current.style.transform = 'translate3d(0px, 0, 0)';
    }
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const beat = Math.max(0, Math.min(song.totalBeats - 0.5, (clickX - LEFT_HEADER_PX) / BEAT_PX));
    manualOverrideUntilRef.current = 0; // Resume smooth auto-follow immediately on seek
    wheelTargetRef.current = null;
    onSeekBeat(Math.round(beat * 2) / 2);
  };

  return (
    <div className="sheet-wrapper" aria-label="同步五線譜檢視">
      <div className="sheet-header-bar">
        <div className="sheet-header-left">
          <span className="sheet-badge">同步五線譜 Sheet Music</span>
          <span className="sheet-meta-item">{song.keyDisplay}</span>
          <span className="sheet-meta-sep">•</span>
          <span className="sheet-meta-item">
            {song.timeSignature[0]}/{song.timeSignature[1]} 拍
          </span>
          {song.swingRatio && song.swingRatio > 0.52 && (
            <>
              <span className="sheet-meta-sep">•</span>
              <span className="sheet-meta-item sheet-swing-pill">Swing 搖擺節奏</span>
            </>
          )}
        </div>
        <div className="sheet-header-hint">滾輪 / 拖曳可平滑滑動五線譜 · 點擊可跳轉小節</div>
      </div>

      <div
        className={`sheet-scroll-area ${isDraggingUI ? 'is-dragging' : ''}`}
        ref={scrollRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onScroll={handleNativeScroll}
      >
        <svg
          ref={svgRef}
          width={totalWidth}
          height={SVG_HEIGHT}
          className="sheet-svg"
          onClick={handleSvgClick}
          role="img"
          aria-label={`${song.title} 同步五線譜`}
        >
          {/* Memoized Static Staff & Notes (Zero React re-work per frame) */}
          <StaticScoreLayer
            song={song}
            keySig={keySig}
            totalWidth={totalWidth}
            activeSegment={activeSegment}
            precomputedNotes={precomputedNotes}
            showFingers={showFingers}
          />

          {/* Lightweight Active Note Highlights Overlay */}
          <g className="sheet-active-overlay" pointerEvents="none">
            {activeNoteItems.map((item) => {
              const { ev, x, y, isTreble, isHollow, isEighth, accidental, stemUp, stemX, stemY2 } =
                item;

              if (ev.hand === 'snap') {
                return (
                  <g key={`act-${ev.id}`}>
                    <line
                      x1={x}
                      y1={TREBLE_TOP_Y - 2}
                      x2={x}
                      y2={BASS_TOP_Y + 4 * STAFF_LINE_GAP}
                      stroke="rgba(251, 191, 36, 0.72)"
                      strokeWidth={2}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={x}
                      y={y}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="#fbbf24"
                    >
                      ✕
                    </text>
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="700"
                      fill="#fef08a"
                    >
                      SNAP
                    </text>
                  </g>
                );
              }

              const glowColor = isTreble ? '#38bdf8' : '#34d399';
              return (
                <g key={`act-${ev.id}`}>
                  <circle cx={x} cy={y} r={9.5} fill={glowColor} opacity={0.32} />
                  {accidental && (
                    <text
                      x={x - 10.5}
                      y={y + 3.5}
                      fontSize="12"
                      fontWeight="700"
                      fill={glowColor}
                      textAnchor="middle"
                    >
                      {accidental}
                    </text>
                  )}
                  <ellipse
                    cx={x}
                    cy={y}
                    rx={5}
                    ry={3.7}
                    transform={`rotate(-18 ${x} ${y})`}
                    fill={isHollow ? '#0f172a' : glowColor}
                    stroke={glowColor}
                    strokeWidth={isHollow ? 1.9 : 1}
                  />
                  {ev.duration < 3.5 && (
                    <line
                      x1={stemX}
                      y1={y}
                      x2={stemX}
                      y2={stemY2}
                      stroke={glowColor}
                      strokeWidth={1.6}
                    />
                  )}
                  {isEighth && (
                    <path
                      d={
                        stemUp
                          ? `M ${stemX} ${stemY2} C ${stemX + 6} ${stemY2 + 3}, ${stemX + 7} ${stemY2 + 10}, ${stemX + 3} ${stemY2 + 13}`
                          : `M ${stemX} ${stemY2} C ${stemX + 6} ${stemY2 - 3}, ${stemX + 7} ${stemY2 - 10}, ${stemX + 3} ${stemY2 - 13}`
                      }
                      fill="none"
                      stroke={glowColor}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  )}
                  {ev.lyric && (
                    <text
                      x={x}
                      y={101}
                      fontSize="9.5"
                      fontWeight="700"
                      textAnchor="middle"
                      fill="#fef08a"
                    >
                      {ev.lyric}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* GPU-Accelerated Live Playhead Cursor */}
          <g
            className="sheet-playhead"
            style={{ transform: `translate3d(${playheadX}px, 0, 0)` }}
            pointerEvents="none"
          >
            <line x1={0} y1={18} x2={0} y2={SVG_HEIGHT - 10} stroke="#38bdf8" strokeWidth={2} />
            <polygon points="-5,16 5,16 0,23" fill="#38bdf8" />
          </g>
        </svg>
      </div>
    </div>
  );
};
