'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { CapturedFrame, PhaseEvent, SKELETON_CONNECTIONS } from '@/lib/types';

interface ReplayViewProps {
  frames: CapturedFrame[];
  phases: PhaseEvent[];
  problematicJoints: number[];
  onClose: () => void;
}

export default function ReplayView({ frames, phases, problematicJoints, onClose }: ReplayViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef<number>(0);
  const lastDrawRef = useRef<number>(0);

  const totalFrames = frames.length;
  const currentPhase = getCurrentPhase(currentIdx, phases);

  const drawFrame = useCallback((idx: number) => {
    const canvas = canvasRef.current;
    if (!canvas || idx >= totalFrames) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frame = frames[idx];
    const w = canvas.width;
    const h = canvas.height;

    // Clear with dark background
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, w, h);

    // Draw skeleton
    const lm = frame.smoothedLandmarks;
    const toScreen = (l: { x: number; y: number }) => ({
      x: (1 - l.x) * w,
      y: l.y * h,
    });

    // Connections
    ctx.lineWidth = 2;
    for (const [i, j] of SKELETON_CONNECTIONS) {
      const a = lm[i];
      const b = lm[j];
      if ((a.visibility ?? 0) < 0.3 || (b.visibility ?? 0) < 0.3) continue;
      const pa = toScreen(a);
      const pb = toScreen(b);
      const isProb = problematicJoints.includes(i) || problematicJoints.includes(j);
      ctx.strokeStyle = isProb ? 'rgba(255,60,60,0.9)' : 'rgba(0,255,128,0.8)';
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    // Joints
    for (let i = 0; i < lm.length; i++) {
      if ((lm[i].visibility ?? 0) < 0.3) continue;
      const p = toScreen(lm[i]);
      const isProb = problematicJoints.includes(i);
      ctx.fillStyle = isProb ? 'rgba(255,40,40,0.9)' : 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, isProb ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // COM dot
    ctx.fillStyle = 'rgba(255,255,0,0.8)';
    ctx.beginPath();
    ctx.arc((1 - frame.com.x) * w, frame.com.y * h, 5, 0, Math.PI * 2);
    ctx.fill();

    // Phase label
    const phase = getCurrentPhase(idx, phases);
    ctx.fillStyle = '#fff';
    ctx.font = '14px sans-serif';
    ctx.fillText(phase.toUpperCase(), 10, 24);

    // Frame counter
    ctx.fillStyle = '#888';
    ctx.font = '11px sans-serif';
    ctx.fillText(`${idx + 1}/${totalFrames}`, w - 60, 20);
  }, [frames, totalFrames, phases, problematicJoints]);

  // Playback loop
  useEffect(() => {
    if (!playing) return;

    const playLoop = (now: number) => {
      if (now - lastDrawRef.current > 50) { // ~20fps playback
        lastDrawRef.current = now;
        setCurrentIdx(prev => {
          const next = prev + 1;
          if (next >= totalFrames) {
            setPlaying(false);
            return 0;
          }
          return next;
        });
      }
      rafRef.current = requestAnimationFrame(playLoop);
    };

    rafRef.current = requestAnimationFrame(playLoop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, totalFrames]);

  // Draw on index change
  useEffect(() => {
    drawFrame(currentIdx);
  }, [currentIdx, drawFrame]);

  // Initialize canvas size
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = 480;
      canvas.height = 360;
      drawFrame(0);
    }
  }, [drawFrame]);

  return (
    <div style={{
      background: '#0d0d1a',
      borderRadius: 8,
      padding: 12,
      border: '1px solid #333',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
      }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#4af' }}>
          Replay — {currentPhase}
        </span>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            color: '#888',
            fontSize: 18,
            cursor: 'pointer',
          }}
        >
          ×
        </button>
      </div>

      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: 'auto', borderRadius: 6, background: '#111' }}
      />

      {/* Timeline scrubber */}
      <div style={{ marginTop: 8 }}>
        <input
          type="range"
          min={0}
          max={totalFrames - 1}
          value={currentIdx}
          onChange={e => {
            setPlaying(false);
            setCurrentIdx(parseInt(e.target.value));
          }}
          style={{ width: '100%', accentColor: '#4af' }}
        />

        {/* Phase markers */}
        <div style={{ position: 'relative', height: 16, marginTop: 2 }}>
          {phases.map((p, i) => {
            const pct = totalFrames > 1 ? (p.frameIdx / (totalFrames - 1)) * 100 : 0;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: `${pct}%`,
                  transform: 'translateX(-50%)',
                  fontSize: 8,
                  color: '#888',
                  whiteSpace: 'nowrap',
                }}
                title={`${p.phase} @ frame ${p.frameIdx}`}
              >
                |
                <br />
                {p.phase.slice(0, 4)}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{
        display: 'flex',
        gap: 8,
        marginTop: 12,
        justifyContent: 'center',
      }}>
        <button
          onClick={() => setCurrentIdx(Math.max(0, currentIdx - 1))}
          style={btnStyle}
        >
          ◀ Prev
        </button>
        <button
          onClick={() => {
            if (playing) {
              setPlaying(false);
            } else {
              if (currentIdx >= totalFrames - 1) setCurrentIdx(0);
              setPlaying(true);
            }
          }}
          style={{ ...btnStyle, minWidth: 60 }}
        >
          {playing ? '⏸' : '▶'}
        </button>
        <button
          onClick={() => setCurrentIdx(Math.min(totalFrames - 1, currentIdx + 1))}
          style={btnStyle}
        >
          Next ▶
        </button>
      </div>
    </div>
  );
}

function getCurrentPhase(frameIdx: number, phases: PhaseEvent[]): string {
  let current = 'idle';
  for (const p of phases) {
    if (p.frameIdx <= frameIdx) {
      current = p.phase;
    } else {
      break;
    }
  }
  return current;
}

const btnStyle: React.CSSProperties = {
  background: '#222',
  border: '1px solid #444',
  color: '#ddd',
  padding: '6px 12px',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: 12,
};
