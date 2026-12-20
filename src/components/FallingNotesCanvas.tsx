import React, { useEffect, useRef } from 'react';
import type { SongData, TeachingSegment } from '../data/songs/types';
import {
  formatDisplayNote,
  getKeyGeometryByMidi,
  getKeyboardGeometry,
} from '../utils/musicTheory';

interface FallingNotesCanvasProps {
  song: SongData;
  currentBeat: number;
  activeSegment: TeachingSegment | null;
  loopSegment: boolean;
  handFilter: 'both' | 'right' | 'left';
  showNoteLabels: boolean;
  showFingers: boolean;
  waitingMidis: number[];
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const LOOKAHEAD_BEATS = 6.5;

export const FallingNotesCanvas: React.FC<FallingNotesCanvasProps> = ({
  song,
  currentBeat,
  activeSegment,
  loopSegment,
  handFilter,
  showNoteLabels,
  showFingers,
  waitingMidis,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<SparkParticle[]>([]);
  const lastTriggeredSetRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Background Concert Hall Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#070b14');
    bgGrad.addColorStop(0.75, '#0c1324');
    bgGrad.addColorStop(1, '#111b33');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const keys = getKeyboardGeometry();
    const pxPerBeat = height / LOOKAHEAD_BEATS;

    // 2. Subtle Vertical Key Lanes & C-octave guide lines
    for (const key of keys) {
      const kx = key.x * width;
      const kw = key.width * width;
      if (key.isBlack) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
        ctx.fillRect(kx, 0, kw, height);
      } else if (key.midi % 12 === 0) {
        // Octave C guide line
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(kx, 0);
        ctx.lineTo(kx, height);
        ctx.stroke();
      }
    }

    // 3. Active Segment Range Subtle Vertical Highlight
    if (activeSegment) {
      const { rightMin, rightMax, leftMin, leftMax } = activeSegment.keyRangeHint;
      const rStart = getKeyGeometryByMidi(rightMin);
      const rEnd = getKeyGeometryByMidi(rightMax);
      const lStart = getKeyGeometryByMidi(leftMin);
      const lEnd = getKeyGeometryByMidi(leftMax);
      if (lStart && lEnd) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.032)';
        ctx.fillRect(lStart.x * width, 0, (lEnd.x + lEnd.width - lStart.x) * width, height);
      }
      if (rStart && rEnd) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.036)';
        ctx.fillRect(rStart.x * width, 0, (rEnd.x + rEnd.width - rStart.x) * width, height);
      }
    }

    // 4. Horizontal Beat & Measure Grid Lines
    const startBeatInt = Math.floor(currentBeat);
    const endBeatInt = Math.ceil(currentBeat + LOOKAHEAD_BEATS);
    for (let b = startBeatInt; b <= endBeatInt; b++) {
      if (b < 0 || b > song.totalBeats) continue;
      const y = height - (b - currentBeat) * pxPerBeat;
      const isMeasureLine = b % 4 === 0;
      ctx.strokeStyle = isMeasureLine
        ? 'rgba(148, 163, 184, 0.24)'
        : 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = isMeasureLine ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      if (isMeasureLine && b < song.totalBeats) {
        const measureNum = Math.floor(b / 4) + 1;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`M${measureNum}`, 8, y - 5);
      }
    }

    // 5. Loop Boundary Markers if Loop is active
    if (loopSegment && activeSegment) {
      [activeSegment.startBeat, activeSegment.endBeat].forEach((lb, idx) => {
        const y = height - (lb - currentBeat) * pxPerBeat;
        if (y >= 0 && y <= height) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fde047';
          ctx.font = '600 10px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(idx === 0 ? '↺ 循環起點' : '↺ 循環終點', width - 10, y - 4);
        }
      });
    }

    // 6. Render Falling Note Bars & Snap Cues
    const currentActiveIds = new Set<string>();
    const drawRoundedRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    };

    for (const ev of song.notes) {
      const endBeat = ev.startBeat + ev.duration;
      if (endBeat < currentBeat - 0.1 || ev.startBeat > currentBeat + LOOKAHEAD_BEATS + 0.5) {
        continue;
      }

      const isActive = currentBeat >= ev.startBeat && currentBeat < endBeat;
      const isDimmed =
        ev.hand !== 'snap' && handFilter !== 'both' && ev.hand !== handFilter;

      // Special Finger Snap Cue Banner
      if (ev.hand === 'snap') {
        const yBottom = height - (ev.startBeat - currentBeat) * pxPerBeat;
        const bannerH = 22;
        const yTop = yBottom - bannerH;
        const alpha = isActive ? 0.95 : 0.72;

        ctx.save();
        ctx.globalAlpha = alpha;
        // Subtle dashed amber line across stage
        ctx.strokeStyle = isActive ? '#fbbf24' : 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = isActive ? 2.5 : 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(0, yBottom);
        ctx.lineTo(width, yBottom);
        ctx.stroke();
        ctx.setLineDash([]);

        // Center glowing Snap badge
        const badgeW = 128;
        const bx = width / 2 - badgeW / 2;
        const grad = ctx.createLinearGradient(bx, yTop, bx + badgeW, yBottom);
        grad.addColorStop(0, isActive ? '#f59e0b' : '#b45309');
        grad.addColorStop(1, isActive ? '#fbbf24' : '#d97706');
        ctx.fillStyle = grad;
        drawRoundedRect(bx, yTop, badgeW, bannerH, 11);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 11px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✦ 彈指 SNAP! ✦', width / 2, yBottom - 7);
        ctx.restore();
        continue;
      }

      const geom = getKeyGeometryByMidi(ev.midi);
      if (!geom) continue;

      const pad = geom.isBlack ? 1 : 1.5;
      const x = geom.x * width + pad;
      const w = Math.max(4, geom.width * width - pad * 2);
      const yBottom = height - (ev.startBeat - currentBeat) * pxPerBeat;
      const rawH = Math.max(10, ev.duration * pxPerBeat - 2);
      const yTop = yBottom - rawH;

      const isRight = ev.hand === 'right';
      const isBlack = geom.isBlack;

      // TutorialsByHugo inspired vivid sapphire (RH) & emerald (LH) palettes
      const mainTop = isRight
        ? isBlack
          ? '#0284c7'
          : '#38bdf8'
        : isBlack
        ? '#059669'
        : '#34d399';
      const mainBot = isRight
        ? isBlack
          ? '#0369a1'
          : '#0ea5e9'
        : isBlack
        ? '#047857'
        : '#10b981';

      ctx.save();
      if (isDimmed) ctx.globalAlpha = 0.22;

      if (isActive && !isDimmed) {
        ctx.shadowColor = isRight ? '#38bdf8' : '#34d399';
        ctx.shadowBlur = 16;
      }

      const barGrad = ctx.createLinearGradient(x, yTop, x + w, yBottom);
      barGrad.addColorStop(0, isActive ? '#ffffff' : mainTop);
      barGrad.addColorStop(0.25, mainTop);
      barGrad.addColorStop(1, mainBot);

      ctx.fillStyle = barGrad;
      drawRoundedRect(x, yTop, w, rawH, 5);
      ctx.fill();

      // Glossy top-edge rim
      ctx.strokeStyle = isActive
        ? 'rgba(255,255,255,0.95)'
        : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = isActive ? 1.5 : 0.8;
      ctx.stroke();

      // Spawn hit sparks when note first crosses the keybed line
      if (isActive && !isDimmed && ev.id) {
        currentActiveIds.add(ev.id);
        if (!lastTriggeredSetRef.current.has(ev.id)) {
          for (let s = 0; s < 5; s++) {
            particlesRef.current.push({
              x: x + w / 2 + (Math.random() - 0.5) * w,
              y: height - 2,
              vx: (Math.random() - 0.5) * 2.2,
              vy: -1.4 - Math.random() * 2.8,
              life: 1,
              color: isRight ? '#7dd3fc' : '#6ee7b7',
            });
          }
        }
      }

      // Note name & fingering inside falling bar
      if (!isDimmed && (showNoteLabels || showFingers) && rawH >= 18 && w >= 12) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#06101f';
        ctx.textAlign = 'center';
        const label = showNoteLabels ? formatDisplayNote(ev.noteName).replace(/\d$/, '') : '';
        if (showFingers && ev.finger && rawH >= 32) {
          ctx.font = '700 9.5px "Inter", sans-serif';
          ctx.fillText(label, x + w / 2, yBottom - 16);
          ctx.font = '700 9px "JetBrains Mono", monospace';
          ctx.fillText(`(${ev.finger})`, x + w / 2, yBottom - 5);
        } else {
          ctx.font = '700 9.5px "Inter", sans-serif';
          ctx.fillText(
            label || (ev.finger ? `${ev.finger}` : ''),
            x + w / 2,
            yBottom - Math.min(6, rawH * 0.25)
          );
        }
      }

      ctx.restore();
    }

    lastTriggeredSetRef.current = currentActiveIds;

    // 7. Update & Render Glowing Key-Strike Sparks
    const nextParticles: SparkParticle[] = [];
    for (const p of particlesRef.current) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.life -= 0.045;
      if (p.life > 0) {
        nextParticles.push(p);
        ctx.save();
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2 * p.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    particlesRef.current = nextParticles;

    // 8. Bottom Hit-Line Crimson/Velvet Felt Rail Glow
    const railGrad = ctx.createLinearGradient(0, height - 8, 0, height);
    railGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    railGrad.addColorStop(1, 'rgba(56, 189, 248, 0.24)');
    ctx.fillStyle = railGrad;
    ctx.fillRect(0, height - 8, width, 8);

    ctx.restore();
  }, [song, currentBeat, activeSegment, loopSegment, handFilter, showNoteLabels, showFingers]);

  return (
    <div className="waterfall-container" ref={containerRef}>
      <canvas ref={canvasRef} className="waterfall-canvas" />

      {/* Hand Color Legend Overlay */}
      <div className="waterfall-legend">
        <span className="legend-pill legend-rh">
          <span className="legend-dot" /> 右手旋律 (RH)
        </span>
        <span className="legend-pill legend-lh">
          <span className="legend-dot" /> 左手伴奏 (LH)
        </span>
        <span className="legend-pill legend-snap">
          <span className="legend-dot" /> 經典彈指 (SNAP)
        </span>
      </div>

      {/* Wait-for-note interactive banner */}
      {waitingMidis.length > 0 && (
        <div className="wait-mode-banner" role="status">
          <span className="wait-pulse-dot" />
          <span>
            跟彈等待中 — 請按下高亮琴鍵（點擊琴鍵、鍵盤或 MIDI）：
            <strong>
              {waitingMidis
                .map((m) => {
                  const g = getKeyGeometryByMidi(m);
                  return g ? formatDisplayNote(g.noteNameFlat) : m;
                })
                .join(' + ')}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
};
