'use client';

import React from 'react';
import { FeedbackResult } from '@/lib/types';

interface FeedbackPanelProps {
  feedback: FeedbackResult | null;
}

const severityColors = {
  good: '#4caf50',
  warning: '#ff9800',
  bad: '#f44336',
};

const severityLabels = {
  good: 'OK',
  warning: 'FIX',
  bad: 'ALERT',
};

export default function FeedbackPanel({ feedback }: FeedbackPanelProps) {
  if (!feedback) {
    return (
      <div style={{ padding: 16, color: '#888', textAlign: 'center', fontSize: 13 }}>
        Record a rep to see feedback
      </div>
    );
  }

  const scoreColor =
    feedback.score >= 80 ? '#4caf50' : feedback.score >= 60 ? '#ff9800' : '#f44336';

  return (
    <div style={{ padding: 12 }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 12,
      }}>
        <div style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          border: `3px solid ${scoreColor}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 20,
          fontWeight: 700,
          color: scoreColor,
        }}>
          {feedback.score}
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#fff' }}>
            Form Score
          </div>
          <div style={{ fontSize: 12, color: '#aaa' }}>
            {feedback.score >= 80 ? 'Great form!' : feedback.score >= 60 ? 'Room for improvement' : 'Needs work'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {feedback.cues.map((cue, i) => (
          <div
            key={i}
            style={{
              background: '#1a1a2e',
              borderRadius: 6,
              padding: 10,
              borderLeft: `3px solid ${severityColors[cue.severity]}`,
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginBottom: 4,
            }}>
              <span style={{
                fontSize: 10,
                fontWeight: 700,
                color: severityColors[cue.severity],
                background: `${severityColors[cue.severity]}22`,
                padding: '1px 5px',
                borderRadius: 3,
              }}>
                {severityLabels[cue.severity]}
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#ddd' }}>
                {cue.area}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#ccc', marginBottom: 4 }}>
              {cue.issue}
            </div>
            <div style={{ fontSize: 11, color: '#999', fontStyle: 'italic' }}>
              Drill: {cue.drill}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
