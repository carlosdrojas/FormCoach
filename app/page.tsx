'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import CameraPose from '@/components/CameraPose';
import MetricsPanel from '@/components/MetricsPanel';
import FeedbackPanel from '@/components/FeedbackPanel';
import HistoryPanel from '@/components/HistoryPanel';
import DebugPanel from '@/components/DebugPanel';
import ReplayView from '@/components/ReplayView';
import { detectPhases } from '@/lib/analysis/phaseDetection';
import { computeMetrics } from '@/lib/analysis/metrics';
import { generateFeedback } from '@/lib/analysis/feedback';
import { saveRep, loadReps, deleteRep, generateId } from '@/lib/storage';
import {
  JumpMode,
  RecordingState,
  CapturedFrame,
  PhaseEvent,
  JumpMetrics,
  FeedbackResult,
  RepRecord,
} from '@/lib/types';

const MAX_BUFFER_FRAMES = 300; // ~10s at 30fps
const AUTO_STOP_MS = 8000;
const COUNTDOWN_SECONDS = 5;

/** Play a short beep using the Web Audio API */
function playBeep(frequency = 880, durationMs = 200) {
  const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  gain.gain.value = 0.5;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + durationMs / 1000);
  osc.onended = () => ctx.close();
}

export default function HomePage() {
  const [mode, setMode] = useState<JumpMode>('standing');
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [showDebug, setShowDebug] = useState(false);
  const [showTips, setShowTips] = useState(true);

  // Analysis results
  const [metrics, setMetrics] = useState<JumpMetrics | null>(null);
  const [feedback, setFeedback] = useState<FeedbackResult | null>(null);
  const [phases, setPhases] = useState<PhaseEvent[]>([]);
  const [recordedFrames, setRecordedFrames] = useState<CapturedFrame[]>([]);
  const [showReplay, setShowReplay] = useState(false);

  // History
  const [reps, setReps] = useState<RepRecord[]>([]);
  const [selectedRep, setSelectedRep] = useState<RepRecord | null>(null);

  // Countdown
  const [countdown, setCountdown] = useState<number>(0);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Refs for recording
  const frameBufferRef = useRef<CapturedFrame[]>([]);
  const recordingStartRef = useRef<number>(0);
  const recordingStateRef = useRef<RecordingState>('idle');
  const modeRef = useRef<JumpMode>(mode);
  const stopRecordingRef = useRef<() => void>(() => {});

  // Keep refs in sync
  useEffect(() => {
    recordingStateRef.current = recordingState;
  }, [recordingState]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Load history on mount
  useEffect(() => {
    setReps(loadReps());
  }, []);

  // Frame callback from CameraPose
  const handleFrame = useCallback((frame: CapturedFrame) => {
    if (recordingStateRef.current !== 'recording') return;

    frameBufferRef.current.push(frame);

    // Trim ring buffer
    if (frameBufferRef.current.length > MAX_BUFFER_FRAMES) {
      frameBufferRef.current.shift();
    }

    // Auto-stop after time limit
    if (frame.timestamp - recordingStartRef.current > AUTO_STOP_MS) {
      stopRecordingRef.current();
    }
  }, []);

  const beginRecording = useCallback(() => {
    frameBufferRef.current = [];
    recordingStartRef.current = performance.now();
    playBeep(880, 300);
    setRecordingState('recording');
  }, []);

  const startRecording = useCallback(() => {
    setMetrics(null);
    setFeedback(null);
    setPhases([]);
    setShowReplay(false);
    setSelectedRep(null);
    setCountdown(COUNTDOWN_SECONDS);
    setRecordingState('countdown');

    // Play a low tick for each countdown second, then start recording
    let remaining = COUNTDOWN_SECONDS;
    playBeep(440, 100); // initial tick
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining > 0) {
        playBeep(440, 100); // tick
      } else {
        if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        beginRecording();
      }
    }, 1000);
  }, [beginRecording]);

  const stopRecording = useCallback(() => {
    setRecordingState('processing');
    const frames = [...frameBufferRef.current];
    const currentMode = modeRef.current;

    // Process async-like (give UI a tick to show "processing")
    setTimeout(() => {
      if (frames.length < 10) {
        setRecordingState('idle');
        return;
      }

      const detectedPhases = detectPhases(currentMode, frames);
      const jumpMetrics = computeMetrics(currentMode, frames, detectedPhases);
      const fb = generateFeedback(currentMode, jumpMetrics);

      setPhases(detectedPhases);
      setMetrics(jumpMetrics);
      setFeedback(fb);
      setRecordedFrames(frames);
      setRecordingState('review');

      // Save to history
      const rep: RepRecord = {
        id: generateId(),
        mode: currentMode,
        score: fb.score,
        metrics: jumpMetrics,
        cues: fb.cues,
        timestamp: Date.now(),
        phases: detectedPhases,
        frameCount: frames.length,
      };
      saveRep(rep);
      setReps(loadReps());
    }, 50);
  }, []);

  // Keep stopRecording ref in sync
  useEffect(() => {
    stopRecordingRef.current = stopRecording;
  }, [stopRecording]);

  const handleSelectRep = useCallback((rep: RepRecord) => {
    setSelectedRep(rep);
    setMetrics(rep.metrics);
    setFeedback({ score: rep.score, cues: rep.cues, problematicJoints: [] });
    setPhases(rep.phases);
    setShowReplay(false);
    setRecordingState('review');
  }, []);

  const handleDeleteRep = useCallback((id: string) => {
    deleteRep(id);
    setReps(loadReps());
    if (selectedRep?.id === id) {
      setSelectedRep(null);
      setMetrics(null);
      setFeedback(null);
    }
  }, [selectedRep]);

  const handleReset = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setRecordingState('idle');
    setCountdown(0);
    setMetrics(null);
    setFeedback(null);
    setPhases([]);
    setShowReplay(false);
    setSelectedRep(null);
  }, []);

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '12px 16px' }}>
      {/* Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
        flexWrap: 'wrap',
        gap: 8,
      }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#4af' }}>
          Jump Form Coach
        </h1>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            onClick={() => setShowDebug(!showDebug)}
            style={{
              ...smallBtnStyle,
              background: showDebug ? '#333' : '#1a1a2e',
            }}
          >
            Debug
          </button>
          <button
            onClick={() => setShowTips(!showTips)}
            style={{
              ...smallBtnStyle,
              background: showTips ? '#333' : '#1a1a2e',
            }}
          >
            Tips
          </button>
        </div>
      </header>

      {/* Camera tips */}
      {showTips && (
        <div style={{
          background: '#1a1a2e',
          borderRadius: 6,
          padding: '8px 12px',
          marginBottom: 12,
          fontSize: 12,
          color: '#aaa',
          lineHeight: 1.6,
        }}>
          <strong style={{ color: '#4af' }}>Camera Placement Tips:</strong>{' '}
          Place your camera to the <strong>side</strong> (profile view) for best results.
          Ensure your <strong>full body</strong> is visible from head to feet.
          Good lighting helps pose estimation accuracy.
          Stand ~2-3m from the camera. For approach jumps, ensure the approach path is visible.
        </div>
      )}

      {/* Mode toggle */}
      <div style={{
        display: 'flex',
        gap: 0,
        marginBottom: 12,
        borderRadius: 6,
        overflow: 'hidden',
        border: '1px solid #333',
        width: 'fit-content',
      }}>
        <button
          onClick={() => { setMode('standing'); handleReset(); }}
          style={{
            ...modeToggleStyle,
            background: mode === 'standing' ? '#4af' : '#1a1a2e',
            color: mode === 'standing' ? '#000' : '#aaa',
          }}
        >
          Standing Vertical
        </button>
        <button
          onClick={() => { setMode('approach'); handleReset(); }}
          style={{
            ...modeToggleStyle,
            background: mode === 'approach' ? '#4af' : '#1a1a2e',
            color: mode === 'approach' ? '#000' : '#aaa',
          }}
        >
          Approach Vertical
        </button>
      </div>

      {/* Main layout */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(300px, 2fr) minmax(280px, 1fr)',
        gap: 16,
        alignItems: 'start',
      }}>
        {/* Left column: Camera + Controls */}
        <div>
          {showReplay && recordedFrames.length > 0 ? (
            <ReplayView
              frames={recordedFrames}
              phases={phases}
              problematicJoints={feedback?.problematicJoints ?? []}
              onClose={() => setShowReplay(false)}
            />
          ) : (
            <CameraPose
              onFrame={handleFrame}
              recordingState={recordingState}
              countdown={countdown}
              problematicJoints={feedback?.problematicJoints}
              showDebug={showDebug}
            />
          )}

          {/* Controls */}
          <div style={{
            display: 'flex',
            gap: 8,
            marginTop: 10,
            justifyContent: 'center',
            flexWrap: 'wrap',
          }}>
            {recordingState === 'idle' && (
              <button onClick={startRecording} style={primaryBtnStyle}>
                Start Rep
              </button>
            )}
            {recordingState === 'countdown' && (
              <button onClick={handleReset} style={{ ...primaryBtnStyle, background: '#f80' }}>
                Cancel ({countdown})
              </button>
            )}
            {recordingState === 'recording' && (
              <button
                onClick={stopRecording}
                style={{ ...primaryBtnStyle, background: '#f44' }}
              >
                Stop Recording
              </button>
            )}
            {recordingState === 'processing' && (
              <button disabled style={{ ...primaryBtnStyle, opacity: 0.5 }}>
                Analyzing...
              </button>
            )}
            {recordingState === 'review' && (
              <>
                <button onClick={handleReset} style={primaryBtnStyle}>
                  New Rep
                </button>
                {recordedFrames.length > 0 && !selectedRep && (
                  <button
                    onClick={() => setShowReplay(!showReplay)}
                    style={{ ...primaryBtnStyle, background: '#2a6' }}
                  >
                    {showReplay ? 'Live View' : 'Replay'}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Debug panel */}
          {showDebug && (
            <div style={{ marginTop: 10 }}>
              <DebugPanel
                frames={recordedFrames}
                phases={phases}
                visible={showDebug}
              />
            </div>
          )}
        </div>

        {/* Right column: Metrics + Feedback + History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Section title="Metrics">
            <MetricsPanel
              metrics={metrics}
              mode={selectedRep?.mode ?? mode}
            />
          </Section>

          <Section title="Coaching Feedback">
            <FeedbackPanel feedback={feedback} />
          </Section>

          <Section title="History">
            <HistoryPanel
              reps={reps}
              onSelect={handleSelectRep}
              onDelete={handleDeleteRep}
            />
          </Section>
        </div>
      </div>

      {/* Responsive: stack on mobile */}
      <style>{`
        @media (max-width: 700px) {
          div[style*="grid-template-columns"] {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{
      background: '#111122',
      borderRadius: 8,
      border: '1px solid #222',
      overflow: 'hidden',
    }}>
      <div style={{
        padding: '8px 12px',
        borderBottom: '1px solid #222',
        fontSize: 13,
        fontWeight: 600,
        color: '#888',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
      }}>
        {title}
      </div>
      {children}
    </div>
  );
}

const primaryBtnStyle: React.CSSProperties = {
  background: '#4af',
  color: '#000',
  border: 'none',
  padding: '10px 24px',
  borderRadius: 6,
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
};

const smallBtnStyle: React.CSSProperties = {
  border: '1px solid #333',
  color: '#aaa',
  padding: '4px 10px',
  borderRadius: 4,
  fontSize: 11,
  cursor: 'pointer',
};

const modeToggleStyle: React.CSSProperties = {
  border: 'none',
  padding: '8px 16px',
  fontWeight: 600,
  fontSize: 13,
  cursor: 'pointer',
};
