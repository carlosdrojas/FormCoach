import {
  CapturedFrame,
  PhaseEvent,
  StandingMetrics,
  ApproachMetrics,
  JumpMetrics,
  JumpMode,
  MP,
} from '../types';
import { angleDeg, trunkLean, valgusDeviation, torsoLength, numericalVelocity } from '../pose/math';

function getFrameAtPhase(phases: PhaseEvent[], phaseName: string): number {
  const event = phases.find(p => p.phase === phaseName);
  return event ? event.frameIdx : 0;
}

function clampIdx(idx: number, max: number): number {
  return Math.max(0, Math.min(idx, max - 1));
}

export function computeStandingMetrics(
  frames: CapturedFrame[],
  phases: PhaseEvent[]
): StandingMetrics {
  const n = frames.length;
  if (n === 0 || phases.length === 0) {
    return defaultStandingMetrics();
  }

  const bottomIdx = clampIdx(getFrameAtPhase(phases, 'bottom'), n);
  const takeoffIdx = clampIdx(getFrameAtPhase(phases, 'takeoff'), n);
  const peakIdx = clampIdx(getFrameAtPhase(phases, 'peak'), n);
  const idleIdx = clampIdx(getFrameAtPhase(phases, 'idle'), n);

  const bottomFrame = frames[bottomIdx];
  const takeoffFrame = frames[takeoffIdx];
  const peakFrame = frames[peakIdx];
  const idleFrame = frames[idleIdx];

  const tLen = torsoLength(bottomFrame.smoothedLandmarks);

  // Countermovement depth: how far COM dropped below idle position
  const idleCOMy = idleFrame.com.y;
  const bottomCOMy = bottomFrame.com.y;
  const countermovementDepth = (bottomCOMy - idleCOMy) / tLen;

  // Knee angles at bottom
  const blm = bottomFrame.smoothedLandmarks;
  const kneeAngleBottomL = angleDeg(blm[MP.LEFT_HIP], blm[MP.LEFT_KNEE], blm[MP.LEFT_ANKLE]);
  const kneeAngleBottomR = angleDeg(blm[MP.RIGHT_HIP], blm[MP.RIGHT_KNEE], blm[MP.RIGHT_ANKLE]);

  // Hip angles at bottom
  const hipAngleBottomL = angleDeg(blm[MP.LEFT_SHOULDER], blm[MP.LEFT_HIP], blm[MP.LEFT_KNEE]);
  const hipAngleBottomR = angleDeg(blm[MP.RIGHT_SHOULDER], blm[MP.RIGHT_HIP], blm[MP.RIGHT_KNEE]);

  // Trunk lean at takeoff
  const trunkLeanAtTakeoff = trunkLean(takeoffFrame.smoothedLandmarks);

  // Valgus indicator at bottom (during loading phase)
  const valgusIndicatorL = valgusDeviation(
    blm[MP.LEFT_HIP], blm[MP.LEFT_KNEE], blm[MP.LEFT_ANKLE]
  );
  const valgusIndicatorR = valgusDeviation(
    blm[MP.RIGHT_HIP], blm[MP.RIGHT_KNEE], blm[MP.RIGHT_ANKLE]
  );

  // Arm swing timing: when wrists start moving up relative to takeoff
  let armSwingTiming = 0;
  const wristY = frames.map(f =>
    (f.smoothedLandmarks[MP.LEFT_WRIST].y + f.smoothedLandmarks[MP.RIGHT_WRIST].y) / 2
  );
  // Find when wrists start ascending (y decreasing) before takeoff
  for (let i = takeoffIdx; i >= 1; i--) {
    if (wristY[i] >= wristY[i - 1]) {
      // Wrists stopped ascending
      const armStartIdx = i;
      armSwingTiming = frames[armStartIdx].timestamp - frames[takeoffIdx].timestamp;
      break;
    }
  }

  // Jump height: COM rise from takeoff to peak (normalized)
  const takeoffCOMy = takeoffFrame.com.y;
  const peakCOMy = peakFrame.com.y;
  const jumpHeight = (takeoffCOMy - peakCOMy) / tLen;

  return {
    countermovementDepth,
    kneeAngleBottomL,
    kneeAngleBottomR,
    hipAngleBottomL,
    hipAngleBottomR,
    trunkLeanAtTakeoff,
    valgusIndicatorL,
    valgusIndicatorR,
    armSwingTiming,
    jumpHeight,
  };
}

export function computeApproachMetrics(
  frames: CapturedFrame[],
  phases: PhaseEvent[]
): ApproachMetrics {
  const n = frames.length;
  if (n === 0 || phases.length === 0) {
    return defaultApproachMetrics();
  }

  const approachIdx = clampIdx(getFrameAtPhase(phases, 'approach'), n);
  const penultimateIdx = clampIdx(getFrameAtPhase(phases, 'penultimate'), n);
  const plantIdx = clampIdx(getFrameAtPhase(phases, 'plant'), n);
  const takeoffIdx = clampIdx(getFrameAtPhase(phases, 'takeoff'), n);
  const peakIdx = clampIdx(getFrameAtPhase(phases, 'peak'), n);

  const tLen = torsoLength(frames[plantIdx].smoothedLandmarks);

  // Approach speed: average COM horizontal velocity during approach phase
  const dt = n > 1
    ? (frames[n - 1].timestamp - frames[0].timestamp) / (n - 1) / 1000
    : 1 / 30;
  const comX = frames.map(f => f.com.x);
  const velX = numericalVelocity(comX, dt || 1 / 30);

  let approachSpeedSum = 0;
  let approachCount = 0;
  for (let i = approachIdx; i <= penultimateIdx && i < n; i++) {
    approachSpeedSum += Math.abs(velX[i]);
    approachCount++;
  }
  const approachSpeed = approachCount > 0 ? (approachSpeedSum / approachCount) / tLen : 0;

  // Speed drop into plant
  const preSpeed = approachCount > 0 ? Math.abs(velX[Math.max(0, plantIdx - 3)]) : 0;
  const atPlantSpeed = Math.abs(velX[plantIdx]);
  const speedDropAtPlant = (preSpeed - atPlantSpeed) / tLen;

  // Penultimate step length
  const penAnkleX = (frames[penultimateIdx].smoothedLandmarks[MP.LEFT_ANKLE].x
    + frames[penultimateIdx].smoothedLandmarks[MP.RIGHT_ANKLE].x) / 2;
  const plantAnkleX = (frames[plantIdx].smoothedLandmarks[MP.LEFT_ANKLE].x
    + frames[plantIdx].smoothedLandmarks[MP.RIGHT_ANKLE].x) / 2;
  const penultimateStepLength = Math.abs(plantAnkleX - penAnkleX) / tLen;

  // Plant stiffness: rate of knee angle change right after plant
  const plantKneeAngle = (
    angleDeg(
      frames[plantIdx].smoothedLandmarks[MP.LEFT_HIP],
      frames[plantIdx].smoothedLandmarks[MP.LEFT_KNEE],
      frames[plantIdx].smoothedLandmarks[MP.LEFT_ANKLE]
    ) +
    angleDeg(
      frames[plantIdx].smoothedLandmarks[MP.RIGHT_HIP],
      frames[plantIdx].smoothedLandmarks[MP.RIGHT_KNEE],
      frames[plantIdx].smoothedLandmarks[MP.RIGHT_ANKLE]
    )
  ) / 2;

  const postPlantIdx = clampIdx(plantIdx + 3, n);
  const postKneeAngle = (
    angleDeg(
      frames[postPlantIdx].smoothedLandmarks[MP.LEFT_HIP],
      frames[postPlantIdx].smoothedLandmarks[MP.LEFT_KNEE],
      frames[postPlantIdx].smoothedLandmarks[MP.LEFT_ANKLE]
    ) +
    angleDeg(
      frames[postPlantIdx].smoothedLandmarks[MP.RIGHT_HIP],
      frames[postPlantIdx].smoothedLandmarks[MP.RIGHT_KNEE],
      frames[postPlantIdx].smoothedLandmarks[MP.RIGHT_ANKLE]
    )
  ) / 2;

  const timeDelta = (frames[postPlantIdx].timestamp - frames[plantIdx].timestamp) / 1000 || 0.1;
  const plantStiffness = Math.abs(postKneeAngle - plantKneeAngle) / timeDelta;

  // Takeoff angle: angle of COM trajectory at takeoff
  const comY = frames.map(f => f.com.y);
  const velY = numericalVelocity(comY, dt || 1 / 30);
  const vx = velX[takeoffIdx] || 0.001;
  const vy = velY[takeoffIdx] || 0;
  const takeoffAngle = Math.abs(Math.atan2(-vy, Math.abs(vx)) * 180 / Math.PI);

  // Jump height
  const takeoffCOMy = frames[takeoffIdx].com.y;
  const peakCOMy = frames[peakIdx].com.y;
  const jumpHeight = (takeoffCOMy - peakCOMy) / tLen;

  return {
    approachSpeed,
    speedDropAtPlant,
    penultimateStepLength,
    plantStiffness,
    takeoffAngle,
    jumpHeight,
  };
}

export function computeMetrics(
  mode: JumpMode,
  frames: CapturedFrame[],
  phases: PhaseEvent[]
): JumpMetrics {
  return mode === 'standing'
    ? computeStandingMetrics(frames, phases)
    : computeApproachMetrics(frames, phases);
}

function defaultStandingMetrics(): StandingMetrics {
  return {
    countermovementDepth: 0,
    kneeAngleBottomL: 90,
    kneeAngleBottomR: 90,
    hipAngleBottomL: 90,
    hipAngleBottomR: 90,
    trunkLeanAtTakeoff: 0,
    valgusIndicatorL: 0,
    valgusIndicatorR: 0,
    armSwingTiming: 0,
    jumpHeight: 0,
  };
}

function defaultApproachMetrics(): ApproachMetrics {
  return {
    approachSpeed: 0,
    speedDropAtPlant: 0,
    penultimateStepLength: 0,
    plantStiffness: 0,
    takeoffAngle: 45,
    jumpHeight: 0,
  };
}
