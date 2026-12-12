// Release rules for finger-following calendar gestures. Velocities are px/ms.
export const FLICK_VELOCITY = 0.35;
/** Share of the page width past which a slow drag still turns the page. */
export const PAGE_THRESHOLD = 0.25;

/** Page to settle on after a horizontal drag of `offset` px: 1 = next (finger moved left), -1 = previous, 0 = spring back. */
export function settleStep(offset: number, velocity: number, size: number): -1 | 0 | 1 {
  if (offset === 0) return 0;
  const turn = offset < 0 ? 1 : -1;
  if (Math.abs(velocity) > FLICK_VELOCITY) return Math.sign(velocity) === Math.sign(offset) ? turn : 0;
  return Math.abs(offset) > size * PAGE_THRESHOLD ? turn : 0;
}

/** Month-grid openness while dragging vertically: 0 = single week, 1 = whole month; dragging down opens. */
export function dragProgress(base: 0 | 1, dy: number, travel: number): number {
  return travel <= 0 ? base : Math.min(1, Math.max(0, base + dy / travel));
}

/** Whether the grid ends expanded: a flick decides by direction, otherwise the nearer state wins. */
export function settleExpanded(progress: number, velocity: number): boolean {
  if (Math.abs(velocity) > FLICK_VELOCITY) return velocity > 0;
  return progress > 0.5;
}
