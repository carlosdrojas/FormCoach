import { Vec3, Landmark, PoseLandmarks, MP } from '../types';

/** 2D distance */
export function dist2D(a: Vec3, b: Vec3): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/** 3D distance */
export function dist3D(a: Vec3, b: Vec3): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

/**
 * Compute the angle at joint B formed by A-B-C in degrees.
 * Uses 2D (x,y) by default.
 */
export function angleDeg(a: Vec3, b: Vec3, c: Vec3): number {
  const ba = { x: a.x - b.x, y: a.y - b.y };
  const bc = { x: c.x - b.x, y: c.y - b.y };
  const dot = ba.x * bc.x + ba.y * bc.y;
  const magBA = Math.sqrt(ba.x ** 2 + ba.y ** 2);
  const magBC = Math.sqrt(bc.x ** 2 + bc.y ** 2);
  if (magBA === 0 || magBC === 0) return 0;
  const cosAngle = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  return (Math.acos(cosAngle) * 180) / Math.PI;
}

/**
 * Compute torso length (avg shoulder-hip distance) for normalization.
 * Returns value in landmark coordinate space.
 */
export function torsoLength(lm: PoseLandmarks): number {
  const ls = lm[MP.LEFT_SHOULDER];
  const rs = lm[MP.RIGHT_SHOULDER];
  const lh = lm[MP.LEFT_HIP];
  const rh = lm[MP.RIGHT_HIP];
  const left = dist2D(ls, lh);
  const right = dist2D(rs, rh);
  return (left + right) / 2 || 0.001; // avoid div by zero
}

/**
 * Center-of-mass proxy: weighted midpoint of hips (60%) + shoulders (40%).
 * In MediaPipe, y increases downward, so lower y = higher position.
 */
export function comProxy(lm: PoseLandmarks): Vec3 {
  const hipMid = midpoint(lm[MP.LEFT_HIP], lm[MP.RIGHT_HIP]);
  const shoulderMid = midpoint(lm[MP.LEFT_SHOULDER], lm[MP.RIGHT_SHOULDER]);
  return {
    x: hipMid.x * 0.6 + shoulderMid.x * 0.4,
    y: hipMid.y * 0.6 + shoulderMid.y * 0.4,
    z: hipMid.z * 0.6 + shoulderMid.z * 0.4,
  };
}

export function midpoint(a: Vec3, b: Vec3): Vec3 {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
  };
}

/**
 * Trunk lean angle from vertical (degrees).
 * 0 = perfectly upright, positive = leaning forward.
 */
export function trunkLean(lm: PoseLandmarks): number {
  const shoulderMid = midpoint(lm[MP.LEFT_SHOULDER], lm[MP.RIGHT_SHOULDER]);
  const hipMid = midpoint(lm[MP.LEFT_HIP], lm[MP.RIGHT_HIP]);
  const dx = shoulderMid.x - hipMid.x;
  const dy = hipMid.y - shoulderMid.y; // flip because y is inverted
  if (dy === 0) return 90;
  const angle = Math.atan2(Math.abs(dx), dy) * (180 / Math.PI);
  return angle;
}

/**
 * Valgus indicator: how much the knee deviates medially relative to
 * the hip-ankle line. Positive = valgus (knee caves in).
 * Returns a normalized deviation (positive = inward).
 */
export function valgusDeviation(
  hip: Vec3,
  knee: Vec3,
  ankle: Vec3,
): number {
  // Expected knee x position on the hip-ankle line at knee's y
  const t = (hip.y === ankle.y) ? 0.5 : (knee.y - hip.y) / (ankle.y - hip.y);
  const expectedX = hip.x + t * (ankle.x - hip.x);
  // For left leg, knee caving in means knee.x > expectedX (moves right/medially)
  // We return the signed deviation normalized by hip-ankle distance
  const hipAnkleDist = dist2D(hip, ankle) || 0.001;
  return (knee.x - expectedX) / hipAnkleDist;
}

/**
 * Numerical derivative: central difference where possible, forward/backward at edges.
 */
export function numericalVelocity(values: number[], dt: number): number[] {
  const n = values.length;
  if (n < 2) return new Array(n).fill(0);
  const vel: number[] = new Array(n);
  vel[0] = (values[1] - values[0]) / dt;
  for (let i = 1; i < n - 1; i++) {
    vel[i] = (values[i + 1] - values[i - 1]) / (2 * dt);
  }
  vel[n - 1] = (values[n - 1] - values[n - 2]) / dt;
  return vel;
}

/** Average of landmark visibilities */
export function avgConfidence(lm: PoseLandmarks): number {
  if (!lm || lm.length === 0) return 0;
  let sum = 0;
  for (const l of lm) sum += (l.visibility ?? 0);
  return sum / lm.length;
}
