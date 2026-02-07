'use client';

import React from 'react';
import { CapturedFrame, PhaseEvent } from '@/lib/types';

interface DebugPanelProps {
  frames: CapturedFrame[];
  phases: PhaseEvent[];
  visible: boolean;
}

export default function DebugPanel({ frames, phases, visible }: DebugPanelProps) {
  if (!visible) return null;

  const lastFrame = frames.length > 0 ? frames[frames.length - 1] : null;
  const lastRawCom = lastFrame ? { x: lastFrame.com.x.toFixed(3), y: lastFrame.com.y.toFixed(3) } : null;

  // Compute simple COM history for a mini sparkline
  const comHistory = frames.slice(-60).map(f => f.com.y);
  const minCom = Math.min(...comHistory, 0.3);
  const maxCom = Math.max(...comHistory, 0.7);
  const range = maxCom - minCom || 0.1;

  return (
    <div style={{
      background: '#0a0a1a',
      border: '1px solid #333',
      borderRadius: 6,
      padding: 10,
      fontSize: 11,
      fontFamily: 'monospace',
      color: '#0f0',
    }}>
      <div style={{ fontWeight: 700, marginBottom: 6, color: '#4af' }}>Debug Panel</div>

      {lastRawCom && (
        <div>COM: x={lastRawCom.x} y={lastRawCom.y}</div>
      )}

      <div>Frames buffered: {frames.length}</div>

      {/* Mini COM y sparkline */}
      {comHistory.length > 2 && (
        <div style={{ marginTop: 4, marginBottom: 4 }}>
          <div style={{ color: '#888', marginBottom: 2 }}>COM Y (last 60f):</div>
          <svg width="100%" height={40} viewBox={`0 0 ${comHistory.length} 40`} preserveAspectRatio="none">
            <polyline
              fill="none"
              stroke="#0f0"
              strokeWidth="1"
              points={comHistory.map((y, i) =>
                `${i},${40 - ((y - minCom) / range) * 38}`
              ).join(' ')}
            />
          </svg>
        </div>
      )}

      {phases.length > 0 && (
        <div style={{ marginTop: 4 }}>
          <div style={{ color: '#888', marginBottom: 2 }}>Phase Events:</div>
          {phases.map((p, i) => (
            <div key={i} style={{ color: '#ccc' }}>
              [{p.frameIdx}] {p.phase} @ {p.timestamp.toFixed(0)}ms
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
