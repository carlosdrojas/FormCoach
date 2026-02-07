'use client';

import React from 'react';
import { JumpMetrics, JumpMode, StandingMetrics, ApproachMetrics } from '@/lib/types';

interface MetricsPanelProps {
  metrics: JumpMetrics | null;
  mode: JumpMode;
}

function MetricRow({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      padding: '4px 0',
      borderBottom: '1px solid #333',
      fontSize: 13,
    }}>
      <span style={{ color: '#aaa' }}>{label}</span>
      <span style={{ color: '#fff', fontWeight: 500 }}>
        {typeof value === 'number' ? value.toFixed(1) : value}
        {unit && <span style={{ color: '#888', marginLeft: 2 }}>{unit}</span>}
      </span>
    </div>
  );
}

export default function MetricsPanel({ metrics, mode }: MetricsPanelProps) {
  if (!metrics) {
    return (
      <div style={{ padding: 16, color: '#888', textAlign: 'center', fontSize: 13 }}>
        Record a rep to see metrics
      </div>
    );
  }

  if (mode === 'standing') {
    const m = metrics as StandingMetrics;
    return (
      <div style={{ padding: 12 }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 14, color: '#4af' }}>Standing Vertical Metrics</h3>
        <MetricRow label="Jump Height (norm)" value={m.jumpHeight} />
        <MetricRow label="CM Depth (norm)" value={m.countermovementDepth} />
        <MetricRow label="Knee Angle L" value={m.kneeAngleBottomL} unit="°" />
        <MetricRow label="Knee Angle R" value={m.kneeAngleBottomR} unit="°" />
        <MetricRow label="Hip Angle L" value={m.hipAngleBottomL} unit="°" />
        <MetricRow label="Hip Angle R" value={m.hipAngleBottomR} unit="°" />
        <MetricRow label="Trunk Lean" value={m.trunkLeanAtTakeoff} unit="°" />
        <MetricRow label="Valgus L" value={m.valgusIndicatorL} />
        <MetricRow label="Valgus R" value={m.valgusIndicatorR} />
        <MetricRow label="Arm Timing" value={m.armSwingTiming} unit="ms" />
      </div>
    );
  }

  const m = metrics as ApproachMetrics;
  return (
    <div style={{ padding: 12 }}>
      <h3 style={{ margin: '0 0 8px', fontSize: 14, color: '#4af' }}>Approach Vertical Metrics</h3>
      <MetricRow label="Jump Height (norm)" value={m.jumpHeight} />
      <MetricRow label="Approach Speed" value={m.approachSpeed} />
      <MetricRow label="Speed Drop @ Plant" value={m.speedDropAtPlant} />
      <MetricRow label="Penultimate Step Len" value={m.penultimateStepLength} />
      <MetricRow label="Plant Stiffness" value={m.plantStiffness} unit="°/s" />
      <MetricRow label="Takeoff Angle" value={m.takeoffAngle} unit="°" />
    </div>
  );
}
