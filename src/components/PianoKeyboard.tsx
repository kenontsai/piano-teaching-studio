import React, { useMemo, useRef } from 'react';
import type { TeachingSegment } from '../data/songs/types';
import {
  formatDisplayNote,
  getKeyboardGeometry,
  MIDI_TO_COMPUTER_KEY,
} from '../utils/musicTheory';

interface PianoKeyboardProps {
  activeRightMidis: Set<number>;
  activeLeftMidis: Set<number>;
  userPressedMidis: Set<number>;
  waitingMidis: number[];
  activeSegment: TeachingSegment | null;
  showNoteLabels: boolean;
  showQwertyHints: boolean;
  preferFlats: boolean;
  onKeyDown: (midi: number) => void;
  onKeyUp: (midi: number) => void;
}

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  activeRightMidis,
  activeLeftMidis,
  userPressedMidis,
  waitingMidis,
  activeSegment,
  showNoteLabels,
  showQwertyHints,
  preferFlats,
  onKeyDown,
  onKeyUp,
}) => {
  const keys = useMemo(() => getKeyboardGeometry(), []);
  const whiteKeys = useMemo(() => keys.filter((k) => !k.isBlack), [keys]);
  const blackKeys = useMemo(() => keys.filter((k) => k.isBlack), [keys]);
  const waitingSet = useMemo(() => new Set(waitingMidis), [waitingMidis]);
  const isMouseDownRef = useRef(false);

  const getKeyStateClass = (midi: number) => {
    const classes: string[] = [];
    if (userPressedMidis.has(midi)) classes.push('key-user-active');
    if (activeRightMidis.has(midi)) classes.push('key-rh-active');
    if (activeLeftMidis.has(midi)) classes.push('key-lh-active');
    if (waitingSet.has(midi)) classes.push('key-wait-target');
    return classes.join(' ');
  };

  // Segment hand zone rail markers
  const rangeMarkers = useMemo(() => {
    if (!activeSegment) return null;
    const { rightMin, rightMax, leftMin, leftMax } = activeSegment.keyRangeHint;
    const findKey = (m: number) => keys.find((k) => k.midi === m);
    const lStart = findKey(leftMin);
    const lEnd = findKey(leftMax);
    const rStart = findKey(rightMin);
    const rEnd = findKey(rightMax);
    return {
      left: lStart && lEnd ? { x: lStart.x * 100, w: (lEnd.x + lEnd.width - lStart.x) * 100 } : null,
      right: rStart && rEnd ? { x: rStart.x * 100, w: (rEnd.x + rEnd.width - rStart.x) * 100 } : null,
    };
  }, [activeSegment, keys]);

  return (
    <div
      className="piano-shell"
      onMouseLeave={() => {
        isMouseDownRef.current = false;
      }}
      onMouseUp={() => {
        isMouseDownRef.current = false;
      }}
    >
      {/* Top Crimson Felt Rail + Segment Hand Range Indicators */}
      <div className="piano-felt-rail">
        {rangeMarkers?.left && (
          <div
            className="range-bar range-bar-lh"
            style={{ left: `${rangeMarkers.left.x}%`, width: `${rangeMarkers.left.w}%` }}
            title="本片段左手把位區"
          />
        )}
        {rangeMarkers?.right && (
          <div
            className="range-bar range-bar-rh"
            style={{ left: `${rangeMarkers.right.x}%`, width: `${rangeMarkers.right.w}%` }}
            title="本片段右手把位區"
          />
        )}
      </div>

      {/* 61-Key Interactive Keybed */}
      <div className="piano-keybed" role="group" aria-label="61 鍵互動鋼琴鍵盤">
        {/* White Keys Layer */}
        {whiteKeys.map((key) => {
          const displayName = formatDisplayNote(
            preferFlats ? key.noteNameFlat : key.noteNameSharp
          );
          const isC = key.midi % 12 === 0;
          const qwerty = MIDI_TO_COMPUTER_KEY[key.midi];
          return (
            <button
              key={key.midi}
              type="button"
              className={`piano-key piano-key-white ${getKeyStateClass(key.midi)}`}
              style={{
                left: `${key.x * 100}%`,
                width: `${key.width * 100}%`,
              }}
              aria-label={`鋼琴鍵 ${displayName}`}
              onMouseDown={(e) => {
                e.preventDefault();
                isMouseDownRef.current = true;
                onKeyDown(key.midi);
              }}
              onMouseEnter={() => {
                if (isMouseDownRef.current) onKeyDown(key.midi);
              }}
              onMouseUp={() => onKeyUp(key.midi)}
              onMouseLeave={() => onKeyUp(key.midi)}
              onTouchStart={(e) => {
                e.preventDefault();
                onKeyDown(key.midi);
              }}
              onTouchEnd={() => onKeyUp(key.midi)}
            >
              {waitingSet.has(key.midi) && <span className="wait-key-dot" />}
              <div className="key-labels">
                {showQwertyHints && qwerty && (
                  <span className="key-qwerty">{qwerty}</span>
                )}
                {(showNoteLabels || isC) && (
                  <span className={`key-note-label ${isC ? 'is-c-note' : ''}`}>
                    {isC ? displayName : displayName.replace(/\d$/, '')}
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {/* Black Keys Layer */}
        {blackKeys.map((key) => {
          const displayName = formatDisplayNote(
            preferFlats ? key.noteNameFlat : key.noteNameSharp
          );
          const qwerty = MIDI_TO_COMPUTER_KEY[key.midi];
          return (
            <button
              key={key.midi}
              type="button"
              className={`piano-key piano-key-black ${getKeyStateClass(key.midi)}`}
              style={{
                left: `${key.x * 100}%`,
                width: `${key.width * 100}%`,
              }}
              aria-label={`鋼琴黑鍵 ${displayName}`}
              onMouseDown={(e) => {
                e.preventDefault();
                isMouseDownRef.current = true;
                onKeyDown(key.midi);
              }}
              onMouseEnter={() => {
                if (isMouseDownRef.current) onKeyDown(key.midi);
              }}
              onMouseUp={() => onKeyUp(key.midi)}
              onMouseLeave={() => onKeyUp(key.midi)}
              onTouchStart={(e) => {
                e.preventDefault();
                onKeyDown(key.midi);
              }}
              onTouchEnd={() => onKeyUp(key.midi)}
            >
              {waitingSet.has(key.midi) && <span className="wait-key-dot" />}
              {showQwertyHints && qwerty && (
                <span className="key-qwerty-black">{qwerty}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
