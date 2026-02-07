'use client';

import React from 'react';
import { RepRecord } from '@/lib/types';

interface HistoryPanelProps {
  reps: RepRecord[];
  onSelect: (rep: RepRecord) => void;
  onDelete: (id: string) => void;
}

export default function HistoryPanel({ reps, onSelect, onDelete }: HistoryPanelProps) {
  if (reps.length === 0) {
    return (
      <div style={{ padding: 16, color: '#888', textAlign: 'center', fontSize: 13 }}>
        No reps recorded yet
      </div>
    );
  }

  return (
    <div style={{ padding: 8, maxHeight: 300, overflowY: 'auto' }}>
      {reps.map((rep) => {
        const date = new Date(rep.timestamp);
        const scoreColor =
          rep.score >= 80 ? '#4caf50' : rep.score >= 60 ? '#ff9800' : '#f44336';

        return (
          <div
            key={rep.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 10px',
              borderRadius: 6,
              background: '#1a1a2e',
              marginBottom: 6,
              cursor: 'pointer',
            }}
            onClick={() => onSelect(rep)}
          >
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              border: `2px solid ${scoreColor}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              fontWeight: 700,
              color: scoreColor,
              flexShrink: 0,
            }}>
              {rep.score}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: '#ddd' }}>
                {rep.mode === 'standing' ? 'Standing' : 'Approach'} Vertical
              </div>
              <div style={{ fontSize: 11, color: '#888' }}>
                {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {' · '}{rep.frameCount} frames
              </div>
            </div>

            <button
              onClick={(e) => { e.stopPropagation(); onDelete(rep.id); }}
              style={{
                background: 'none',
                border: 'none',
                color: '#666',
                cursor: 'pointer',
                padding: 4,
                fontSize: 16,
                lineHeight: 1,
              }}
              title="Delete rep"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
