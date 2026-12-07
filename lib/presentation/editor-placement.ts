type Bounds = { left: number; top: number; right: number; bottom: number };

export const editorGap = 12;

export function visibleEditorTarget(target: Bounds, bounds: Bounds) {
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const left = clamp(target.left, bounds.left, bounds.right);
  const top = clamp(target.top, bounds.top, bounds.bottom);
  const right = clamp(target.right, bounds.left, bounds.right);
  const bottom = clamp(target.bottom, bounds.top, bounds.bottom);
  const visible = bounds.left < bounds.right && bounds.top < bounds.bottom &&
    target.right >= bounds.left && target.left <= bounds.right &&
    target.bottom >= bounds.top && target.top <= bounds.bottom &&
    (target.left === target.right || right > left) && (target.top === target.bottom || bottom > top);
  return { left, top, width: right - left, height: bottom - top, visible };
}

export function editorSide(target: Bounds, bounds: Bounds, width: number) {
  if (bounds.right - target.right >= width + editorGap) return "right";
  if (target.left - bounds.left >= width + editorGap) return "left";
  return bounds.bottom - target.bottom >= target.top - bounds.top ? "bottom" : "top";
}
