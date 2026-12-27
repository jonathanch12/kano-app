export const MAX_TILT_DEG = 10;
export const VELOCITY_TILT_FACTOR = 0.75;

/** Clamp horizontal drag velocity into a gentle canoe-lean angle in [-10, 10] degrees. */
export function clampDragTilt(vx: number): number {
  if (!Number.isFinite(vx)) {
    return 0;
  }
  const raw = vx * VELOCITY_TILT_FACTOR;
  if (raw > MAX_TILT_DEG) {
    return MAX_TILT_DEG;
  }
  if (raw < -MAX_TILT_DEG) {
    return -MAX_TILT_DEG;
  }
  return raw === 0 ? 0 : raw;
}

/** Return true iff drag tilt and wake animations should run. */
export function shouldAnimateDrag(reducedMotion: boolean): boolean {
  return !reducedMotion;
}
