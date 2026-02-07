import {
  CapturedFrame,
  PhaseEvent,
  StandingPhase,
  ApproachPhase,
  JumpMode,
  MP,
} from '../types';
import { numericalVelocity } from '../pose/math';

/**
 * Detect jump phases from captured frames.
 *
 * Standing Vertical phases:
 *   idle -> countermovement -> bottom -> takeoff -> flight -> peak -> landing
 *
 * Approach Vertical phases:
 *   idle -> approach -> penultimate -> plant -> takeoff -> flight -> peak -> landing
 *
 * COM y convention: MediaPipe y goes 0 (top) to 1 (bottom).
 * So "going up" means y decreasing, "going down" means y increasing.
 * Velocity: negative = moving up, positive = moving down.
 */

const VELOCITY_SMOOTH_WINDOW = 3;

function smooth(arr: number[], window: number): number[] {
  const result: number[] = [];
  const half = Math.floor(window / 2);
  for (let i = 0; i < arr.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(arr.length - 1, i + half); j++) {
      sum += arr[j];
      count++;
    }
    result.push(sum / count);
  }
  return result;
}

export function detectStandingPhases(frames: CapturedFrame[]): PhaseEvent[] {
  if (frames.length < 10) return [];

  const comY = frames.map(f => f.com.y);
  const dt = frames.length > 1
    ? (frames[frames.length - 1].timestamp - frames[0].timestamp) / (frames.length - 1) / 1000
    : 1 / 30;

  const smoothedComY = smooth(comY, VELOCITY_SMOOTH_WINDOW);
  const velY = smooth(numericalVelocity(smoothedComY, dt || 1 / 30), VELOCITY_SMOOTH_WINDOW);

  const phases: PhaseEvent[] = [];
  const n = frames.length;

  // Find the baseline COM y (average of first 5 frames = idle position)
  const baselineY = smoothedComY.slice(0, Math.min(5, n)).reduce((a, b) => a + b, 0)
    / Math.min(5, n);

  // Find peak of jump: minimum COM y (highest point)
  let peakIdx = 0;
  let minY = Infinity;
  for (let i = 5; i < n; i++) {
    if (smoothedComY[i] < minY) {
      minY = smoothedComY[i];
      peakIdx = i;
    }
  }

  // Check if there's actually a jump (COM rises significantly above baseline)
  const jumpMagnitude = baselineY - minY;
  if (jumpMagnitude < 0.02) {
    // No significant jump detected
    return [{ phase: 'idle', frameIdx: 0, timestamp: frames[0].timestamp }];
  }

  // Find countermovement bottom: max COM y (lowest crouch) before peak
  let bottomIdx = 0;
  let maxY = -Infinity;
  for (let i = 2; i < peakIdx; i++) {
    if (smoothedComY[i] > maxY) {
      maxY = smoothedComY[i];
      bottomIdx = i;
    }
  }

  // Find countermovement start: first frame where COM y starts increasing from baseline
  let countermovementIdx = 0;
  for (let i = 1; i < bottomIdx; i++) {
    if (smoothedComY[i] > baselineY + 0.005) {
      countermovementIdx = Math.max(0, i - 1);
      break;
    }
  }

  // Find takeoff: frame where COM y drops below baseline (ascending) after bottom
  let takeoffIdx = bottomIdx;
  for (let i = bottomIdx; i < peakIdx; i++) {
    if (smoothedComY[i] < baselineY - 0.005) {
      takeoffIdx = i;
      break;
    }
  }
  // Refine takeoff using ankle velocity: look for sudden upward ankle movement
  const ankleY = frames.map(f =>
    (f.smoothedLandmarks[MP.LEFT_ANKLE].y + f.smoothedLandmarks[MP.RIGHT_ANKLE].y) / 2
  );
  const ankleVelY = smooth(numericalVelocity(smooth(ankleY, 3), dt || 1 / 30), 3);
  for (let i = bottomIdx; i < peakIdx; i++) {
    if (ankleVelY[i] < -0.5) { // strong upward ankle movement
      takeoffIdx = Math.min(takeoffIdx, i);
      break;
    }
  }

  // Find landing: first frame after peak where COM y returns near baseline
  let landingIdx = Math.min(n - 1, peakIdx + 5);
  for (let i = peakIdx + 1; i < n; i++) {
    if (smoothedComY[i] > baselineY - 0.01) {
      landingIdx = i;
      break;
    }
  }

  // Build phase events
  phases.push({ phase: 'idle', frameIdx: 0, timestamp: frames[0].timestamp });

  if (countermovementIdx > 0) {
    phases.push({
      phase: 'countermovement',
      frameIdx: countermovementIdx,
      timestamp: frames[countermovementIdx].timestamp,
    });
  }

  phases.push({ phase: 'bottom', frameIdx: bottomIdx, timestamp: frames[bottomIdx].timestamp });
  phases.push({ phase: 'takeoff', frameIdx: takeoffIdx, timestamp: frames[takeoffIdx].timestamp });
  phases.push({ phase: 'flight', frameIdx: takeoffIdx + 1, timestamp: frames[Math.min(takeoffIdx + 1, n - 1)].timestamp });
  phases.push({ phase: 'peak', frameIdx: peakIdx, timestamp: frames[peakIdx].timestamp });
  phases.push({ phase: 'landing', frameIdx: landingIdx, timestamp: frames[landingIdx].timestamp });

  return phases;
}

export function detectApproachPhases(frames: CapturedFrame[]): PhaseEvent[] {
  if (frames.length < 15) return [];

  const comX = frames.map(f => f.com.x);
  const comY = frames.map(f => f.com.y);
  const dt = frames.length > 1
    ? (frames[frames.length - 1].timestamp - frames[0].timestamp) / (frames.length - 1) / 1000
    : 1 / 30;

  const smoothedComY = smooth(comY, VELOCITY_SMOOTH_WINDOW);
  const smoothedComX = smooth(comX, VELOCITY_SMOOTH_WINDOW);
  const n = frames.length;

  // Detect step events from ankle y-velocity oscillations
  const leftAnkleY = frames.map(f => f.smoothedLandmarks[MP.LEFT_ANKLE].y);
  const rightAnkleY = frames.map(f => f.smoothedLandmarks[MP.RIGHT_ANKLE].y);
  const leftAnkleX = frames.map(f => f.smoothedLandmarks[MP.LEFT_ANKLE].x);
  const rightAnkleX = frames.map(f => f.smoothedLandmarks[MP.RIGHT_ANKLE].x);

  const leftVelY = smooth(numericalVelocity(smooth(leftAnkleY, 3), dt || 1 / 30), 3);
  const rightVelY = smooth(numericalVelocity(smooth(rightAnkleY, 3), dt || 1 / 30), 3);

  // Detect step events: ankle touches ground (velocity crosses zero going positive -> negative)
  interface StepEvent {
    frameIdx: number;
    foot: 'left' | 'right';
    ankleX: number;
  }

  const stepEvents: StepEvent[] = [];
  for (let i = 2; i < n - 1; i++) {
    // Left foot step: ankle y at local max (ground contact)
    if (leftAnkleY[i] > leftAnkleY[i - 1] && leftAnkleY[i] >= leftAnkleY[i + 1]
      && leftVelY[i - 1] > 0.1) {
      stepEvents.push({ frameIdx: i, foot: 'left', ankleX: leftAnkleX[i] });
    }
    // Right foot step
    if (rightAnkleY[i] > rightAnkleY[i - 1] && rightAnkleY[i] >= rightAnkleY[i + 1]
      && rightVelY[i - 1] > 0.1) {
      stepEvents.push({ frameIdx: i, foot: 'right', ankleX: rightAnkleX[i] });
    }
  }

  // Sort step events by frame index
  stepEvents.sort((a, b) => a.frameIdx - b.frameIdx);

  // Find peak (highest point = min COM y)
  let peakIdx = 0;
  let minY = Infinity;
  for (let i = 5; i < n; i++) {
    if (smoothedComY[i] < minY) {
      minY = smoothedComY[i];
      peakIdx = i;
    }
  }

  const baselineY = smoothedComY.slice(0, Math.min(5, n)).reduce((a, b) => a + b, 0)
    / Math.min(5, n);
  const jumpMagnitude = baselineY - minY;

  if (jumpMagnitude < 0.02) {
    return [{ phase: 'idle', frameIdx: 0, timestamp: frames[0].timestamp }];
  }

  // Identify plant step: the last step event before peak
  const stepsBeforePeak = stepEvents.filter(s => s.frameIdx < peakIdx);

  let plantIdx = Math.max(0, peakIdx - 10);
  let penultimateIdx = Math.max(0, peakIdx - 20);
  let penultimateStepLen = 0;

  if (stepsBeforePeak.length >= 2) {
    const plantStep = stepsBeforePeak[stepsBeforePeak.length - 1];
    const penStep = stepsBeforePeak[stepsBeforePeak.length - 2];
    plantIdx = plantStep.frameIdx;
    penultimateIdx = penStep.frameIdx;
    penultimateStepLen = Math.abs(plantStep.ankleX - penStep.ankleX);
  } else if (stepsBeforePeak.length === 1) {
    plantIdx = stepsBeforePeak[0].frameIdx;
    penultimateIdx = Math.max(0, plantIdx - 8);
  }

  // Find takeoff: where feet leave ground after plant
  let takeoffIdx = plantIdx;
  const ankleVelY = smooth(
    numericalVelocity(
      smooth(leftAnkleY.map((l, i) => (l + rightAnkleY[i]) / 2), 3),
      dt || 1 / 30
    ), 3
  );
  for (let i = plantIdx; i < peakIdx; i++) {
    if (ankleVelY[i] < -0.3) {
      takeoffIdx = i;
      break;
    }
  }
  if (takeoffIdx === plantIdx) {
    // fallback: when COM starts to go above baseline
    for (let i = plantIdx; i < peakIdx; i++) {
      if (smoothedComY[i] < baselineY - 0.01) {
        takeoffIdx = i;
        break;
      }
    }
  }

  // Landing
  let landingIdx = Math.min(n - 1, peakIdx + 5);
  for (let i = peakIdx + 1; i < n; i++) {
    if (smoothedComY[i] > baselineY - 0.01) {
      landingIdx = i;
      break;
    }
  }

  // Approach start: first few frames
  const approachStartIdx = Math.min(3, penultimateIdx);

  const phases: PhaseEvent[] = [];
  phases.push({ phase: 'idle', frameIdx: 0, timestamp: frames[0].timestamp });
  phases.push({ phase: 'approach', frameIdx: approachStartIdx, timestamp: frames[approachStartIdx].timestamp });
  phases.push({ phase: 'penultimate', frameIdx: penultimateIdx, timestamp: frames[penultimateIdx].timestamp });
  phases.push({ phase: 'plant', frameIdx: plantIdx, timestamp: frames[plantIdx].timestamp });
  phases.push({ phase: 'takeoff', frameIdx: takeoffIdx, timestamp: frames[takeoffIdx].timestamp });
  phases.push({ phase: 'flight', frameIdx: Math.min(takeoffIdx + 1, n - 1), timestamp: frames[Math.min(takeoffIdx + 1, n - 1)].timestamp });
  phases.push({ phase: 'peak', frameIdx: peakIdx, timestamp: frames[peakIdx].timestamp });
  phases.push({ phase: 'landing', frameIdx: landingIdx, timestamp: frames[landingIdx].timestamp });

  return phases;
}

export function detectPhases(mode: JumpMode, frames: CapturedFrame[]): PhaseEvent[] {
  return mode === 'standing'
    ? detectStandingPhases(frames)
    : detectApproachPhases(frames);
}
