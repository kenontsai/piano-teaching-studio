import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Play,
  Repeat,
  Sparkles,
  Target,
  Hand,
  Music2,
} from 'lucide-react';
import type { SongData, TeachingSegment } from '../data/songs/types';
import { formatDisplayNote, midiToNoteName } from '../utils/musicTheory';

interface TeachingSegmentPanelProps {
  song: SongData;
  activeSegment: TeachingSegment;
  currentBeat: number;
  isPlaying: boolean;
  loopSegment: boolean;
  waitMode: boolean;
  onSelectSegment: (segment: TeachingSegment) => void;
  onDemoSegment: (segment: TeachingSegment, slowMode?: boolean) => void;
  onToggleLoop: () => void;
  onStartWaitPractice: (segment: TeachingSegment) => void;
}

export const TeachingSegmentPanel: React.FC<TeachingSegmentPanelProps> = ({
  song,
  activeSegment,
  currentBeat,
  isPlaying,
  loopSegment,
  waitMode,
  onSelectSegment,
  onDemoSegment,
  onToggleLoop,
  onStartWaitPractice,
}) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  // Determine which eighth-note slot (0..7) is currently active inside a 4/4 measure for live rhythm highlight
  const activeRhythmSlot = useMemo(() => {
    if (!isPlaying) return -1;
    if (currentBeat < activeSegment.startBeat || currentBeat >= activeSegment.endBeat) return -1;
    const beatInMeasure = ((currentBeat % 4) + 4) % 4;
    const totalCells = activeSegment.rhythmPattern.beats.length;
    if (totalCells === 8) return Math.floor(beatInMeasure * 2) % 8;
    if (totalCells === 4) return Math.floor(beatInMeasure) % 4;
    return -1;
  }, [isPlaying, currentBeat, activeSegment]);

  // Mini schematic range percentages across C2 (36) .. C7 (96)
  const miniRange = useMemo(() => {
    const span = 96 - 36;
    const { leftMin, leftMax, rightMin, rightMax } = activeSegment.keyRangeHint;
    return {
      lhLeft: ((leftMin - 36) / span) * 100,
      lhWidth: Math.max(6, ((leftMax - leftMin) / span) * 100),
      rhLeft: ((rightMin - 36) / span) * 100,
      rhWidth: Math.max(6, ((rightMax - rightMin) / span) * 100),
      lhLabel: `${formatDisplayNote(midiToNoteName(leftMin))} – ${formatDisplayNote(midiToNoteName(leftMax))}`,
      rhLabel: `${formatDisplayNote(midiToNoteName(rightMin))} – ${formatDisplayNote(midiToNoteName(rightMax))}`,
    };
  }, [activeSegment]);

  const toggleStep = (stepKey: string) => {
    setCheckedSteps((prev) => ({ ...prev, [stepKey]: !prev[stepKey] }));
  };

  return (
    <aside className="teaching-panel" aria-label="教學片段導覽與示意面板">
      <div className="panel-section-header">
        <div className="panel-title-row">
          <Sparkles size={16} className="accent-icon" />
          <h2>教學片段示意</h2>
        </div>
        <span className="segment-count-pill">共 {song.segments.length} 個分段</span>
      </div>

      {/* Segment Selector List */}
      <div className="segment-list" role="tablist" aria-label="教學分段清單">
        {song.segments.map((seg) => {
          const isSelected = seg.id === activeSegment.id;
          const isCurrentlyInside =
            currentBeat >= seg.startBeat && currentBeat < seg.endBeat;
          return (
            <div
              key={seg.id}
              role="tab"
              aria-selected={isSelected}
              tabIndex={0}
              className={`segment-card ${isSelected ? 'is-selected' : ''} ${
                isCurrentlyInside && isPlaying ? 'is-playing-here' : ''
              }`}
              onClick={() => onSelectSegment(seg)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSegment(seg);
                }
              }}
            >
              <div className="segment-card-top">
                <div className="segment-order-badge">{seg.order}</div>
                <div className="segment-card-meta">
                  <div className="segment-card-title">{seg.title}</div>
                  <div className="segment-card-sub">
                    第 {seg.startMeasure}–{seg.endMeasure} 小節 · {seg.difficulty}
                  </div>
                </div>
                <button
                  type="button"
                  className="segment-quick-demo-btn"
                  title={`立即示範：${seg.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDemoSegment(seg, false);
                  }}
                >
                  <Play size={12} fill="currentColor" />
                  <span>示範</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Segment Detailed Visual Breakdown */}
      <div className="segment-detail-card">
        <div className="detail-header">
          <div>
            <div className="detail-eyebrow">
              片段 {activeSegment.order} · 第 {activeSegment.startMeasure}–{activeSegment.endMeasure} 小節
            </div>
            <h3 className="detail-title">{activeSegment.title}</h3>
            <p className="detail-subtitle">{activeSegment.subtitle}</p>
          </div>
          <span className="difficulty-chip">{activeSegment.difficulty}</span>
        </div>

        <p className="detail-summary">{activeSegment.summary}</p>

        {/* Quick Segment Demo & Practice Actions */}
        <div className="detail-actions">
          <button
            type="button"
            className="btn-demo-primary"
            onClick={() => onDemoSegment(activeSegment, true)}
          >
            <Play size={14} fill="currentColor" />
            慢速示範 ({activeSegment.tempoSuggestion} BPM)
          </button>
          <button
            type="button"
            className={`btn-demo-secondary ${waitMode ? 'is-active' : ''}`}
            onClick={() => onStartWaitPractice(activeSegment)}
          >
            <Target size={14} />
            跟彈練習
          </button>
          <button
            type="button"
            className={`btn-demo-icon ${loopSegment ? 'is-active' : ''}`}
            onClick={onToggleLoop}
            title="開關單段 A-B 循環練習"
            aria-label="開關單段 A-B 循環練習"
          >
            <Repeat size={14} />
          </button>
        </div>

        {/* Visual Rhythm & Snap Pattern Diagram */}
        <div className="diagram-block">
          <div className="diagram-label">
            <Music2 size={13} />
            <span>{activeSegment.rhythmPattern.label}</span>
          </div>
          <div
            className="rhythm-grid"
            style={{
              gridTemplateColumns: `repeat(${activeSegment.rhythmPattern.beats.length}, minmax(0, 1fr))`,
            }}
          >
            {activeSegment.rhythmPattern.beats.map((cell, idx) => (
              <div
                key={idx}
                className={`rhythm-cell rhythm-${cell.action} ${
                  activeRhythmSlot === idx ? 'is-beat-now' : ''
                }`}
              >
                <span className="rhythm-count">{cell.count}</span>
                <span className="rhythm-dot" />
                <span className="rhythm-note">{cell.noteLabel ?? '·'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Mini Hand Position Zone Schematic */}
        <div className="diagram-block">
          <div className="diagram-label">
            <Hand size={13} />
            <span>雙手把位音域示意（C2 – C7）</span>
          </div>
          <div className="mini-keyboard-schematic">
            <div className="mini-kb-track">
              <div
                className="mini-kb-zone mini-kb-lh"
                style={{ left: `${miniRange.lhLeft}%`, width: `${miniRange.lhWidth}%` }}
              />
              <div
                className="mini-kb-zone mini-kb-rh"
                style={{ left: `${miniRange.rhLeft}%`, width: `${miniRange.rhWidth}%` }}
              />
              <span className="mini-kb-c4" title="中央 C (C4)">
                C4
              </span>
            </div>
            <div className="mini-kb-legend">
              <span className="zone-tag zone-lh">左手 {miniRange.lhLabel}</span>
              <span className="zone-tag zone-rh">右手 {miniRange.rhLabel}</span>
            </div>
          </div>
        </div>

        {/* Hand & Coordination Technique Cards */}
        <div className="tips-stack">
          <div className="tip-row tip-rh">
            <span className="tip-badge">右手</span>
            <p>{activeSegment.handTips.right}</p>
          </div>
          <div className="tip-row tip-lh">
            <span className="tip-badge">左手</span>
            <p>{activeSegment.handTips.left}</p>
          </div>
          <div className="tip-row tip-both">
            <span className="tip-badge">合手</span>
            <p>{activeSegment.handTips.coordination}</p>
          </div>
        </div>

        {/* Key Technique Focus Points */}
        <div className="focus-points-box">
          <div className="sub-heading">本段核心要點</div>
          <ul className="focus-list">
            {activeSegment.focusPoints.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </div>

        {/* Interactive Step-by-step Practice Checklist */}
        <div className="practice-steps-box">
          <div className="sub-heading">建議練琴步驟</div>
          <div className="steps-checklist">
            {activeSegment.practiceSteps.map((step, i) => {
              const key = `${activeSegment.id}-step-${i}`;
              const checked = Boolean(checkedSteps[key]);
              return (
                <button
                  key={key}
                  type="button"
                  className={`step-check-item ${checked ? 'is-checked' : ''}`}
                  onClick={() => toggleStep(key)}
                >
                  {checked ? (
                    <CheckCircle2 size={15} className="step-icon-done" />
                  ) : (
                    <Circle size={15} className="step-icon-todo" />
                  )}
                  <span>{step}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
