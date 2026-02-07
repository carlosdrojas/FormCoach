import { Landmark, PoseLandmarks } from '../types';

/**
 * Exponential Moving Average filter for landmark smoothing.
 * alpha in [0,1]: higher = more responsive, lower = smoother.
 */
export class EMAFilter {
  private alpha: number;
  private prev: PoseLandmarks | null = null;

  constructor(alpha: number = 0.35) {
    this.alpha = alpha;
  }

  reset(): void {
    this.prev = null;
  }

  filter(landmarks: PoseLandmarks): PoseLandmarks {
    if (!this.prev) {
      this.prev = landmarks.map(l => ({ ...l }));
      return this.prev.map(l => ({ ...l }));
    }

    const smoothed: PoseLandmarks = landmarks.map((lm, i) => {
      const p = this.prev![i];
      return {
        x: this.alpha * lm.x + (1 - this.alpha) * p.x,
        y: this.alpha * lm.y + (1 - this.alpha) * p.y,
        z: this.alpha * lm.z + (1 - this.alpha) * p.z,
        visibility: lm.visibility,
      } as Landmark;
    });

    this.prev = smoothed.map(l => ({ ...l }));
    return smoothed;
  }
}
