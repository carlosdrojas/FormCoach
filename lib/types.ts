// ── Landmark types ──────────────────────────────────────────────────
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Landmark extends Vec3 {
  visibility: number;
}

/** 33 MediaPipe Pose landmarks */
export type PoseLandmarks = Landmark[];

// ── Filtering ───────────────────────────────────────────────────────
export interface SmoothedLandmarks {
  raw: PoseLandmarks;
  smoothed: PoseLandmarks;
}

// ── COM proxy ───────────────────────────────────────────────────────
export interface COMPoint {
  x: number;
  y: number;
  t: number; // timestamp ms
}

// ── Phase detection ─────────────────────────────────────────────────
export type StandingPhase =
  | 'idle'
  | 'countermovement'
  | 'bottom'
  | 'takeoff'
  | 'flight'
  | 'peak'
  | 'landing';

export type ApproachPhase =
  | 'idle'
  | 'approach'
  | 'penultimate'
  | 'plant'
  | 'takeoff'
  | 'flight'
  | 'peak'
  | 'landing';

export type JumpPhase = StandingPhase | ApproachPhase;

export interface PhaseEvent {
  phase: JumpPhase;
  frameIdx: number;
  timestamp: number;
}

// ── Frame capture ───────────────────────────────────────────────────
export interface CapturedFrame {
  landmarks: PoseLandmarks;
  smoothedLandmarks: PoseLandmarks;
  com: COMPoint;
  timestamp: number;
  imageData?: ImageData; // optional for replay
}

// ── Metrics ─────────────────────────────────────────────────────────
export interface StandingMetrics {
  countermovementDepth: number; // normalized COM drop
  kneeAngleBottomL: number;
  kneeAngleBottomR: number;
  hipAngleBottomL: number;
  hipAngleBottomR: number;
  trunkLeanAtTakeoff: number; // degrees from vertical
  valgusIndicatorL: number; // deviation factor
  valgusIndicatorR: number;
  armSwingTiming: number; // ms relative to takeoff (negative = early)
  jumpHeight: number; // normalized COM rise from takeoff to peak
}

export interface ApproachMetrics {
  approachSpeed: number; // normalized COM horizontal velocity
  speedDropAtPlant: number; // delta Vx
  penultimateStepLength: number; // normalized ankle x distance
  plantStiffness: number; // knee angle rate of change
  takeoffAngle: number; // degrees from horizontal
  jumpHeight: number;
}

export type JumpMetrics = StandingMetrics | ApproachMetrics;

// ── Feedback ────────────────────────────────────────────────────────
export interface FeedbackCue {
  area: string;
  issue: string;
  drill: string;
  severity: 'good' | 'warning' | 'bad';
}

export interface FeedbackResult {
  score: number; // 0-100
  cues: FeedbackCue[];
  problematicJoints: number[]; // landmark indices to highlight red
}

// ── Mode ────────────────────────────────────────────────────────────
export type JumpMode = 'standing' | 'approach';

// ── Recording state ─────────────────────────────────────────────────
export type RecordingState = 'idle' | 'countdown' | 'recording' | 'processing' | 'review';

// ── Rep history ─────────────────────────────────────────────────────
export interface RepRecord {
  id: string;
  mode: JumpMode;
  score: number;
  metrics: JumpMetrics;
  cues: FeedbackCue[];
  timestamp: number;
  phases: PhaseEvent[];
  frameCount: number;
}

// MediaPipe landmark indices
export const MP = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

// Skeleton connections for drawing
export const SKELETON_CONNECTIONS: [number, number][] = [
  [11, 12], // shoulders
  [11, 13], [13, 15], // left arm
  [12, 14], [14, 16], // right arm
  [11, 23], [12, 24], // torso sides
  [23, 24], // hips
  [23, 25], [25, 27], // left leg
  [24, 26], [26, 28], // right leg
  [27, 29], [29, 31], // left foot
  [28, 30], [30, 32], // right foot
  [0, 11], [0, 12],   // nose to shoulders (approx head)
];
