"use client";
import {useEffect, useRef, useState} from "react";
import {dragProgress, settleExpanded, settleStep} from "@/lib/presentation/swipe";

const AXIS_LOCK = 8;
export const SETTLE_MS = 260;
/** A pause longer than this before lifting the finger is not a flick. */
const FLICK_WINDOW_MS = 80;

type Gesture = {pointerId: number; x: number; y: number; axis: "x" | "y" | null; lastX: number; lastY: number; lastT: number; vx: number; vy: number; width: number};
/** Live drag (no transition) or a settle animation toward a target (with transition). */
type Motion = {axis: "x"; offset: number; settling?: -1 | 0 | 1} | {axis: "y"; progress: number; settling?: boolean} | null;

type Options = {
  onStep: (direction: 1 | -1) => void;
  /** Vertical folding between 0 (folded) and 1 (open). Without it, vertical drags are left to the page's own scrolling. */
  fold?: {base: 0 | 1; travel: number; onCommit: (open: boolean) => void};
};

/** Finger-following pager: horizontal drags move the page track live and settle to the next page or back;
 * with `fold`, vertical drags interpolate openness and settle open or folded. */
export function useDragPager({onStep, fold}: Options) {
  const [motion, setMotion] = useState<Motion>(null);
  const gesture = useRef<Gesture | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {if (timer.current) clearTimeout(timer.current);}, []);
  const settling = motion?.settling !== undefined;

  const finish = (commit: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {timer.current = null; commit(); setMotion(null);}, SETTLE_MS);
  };
  const settleX = (offset: number, velocity: number, width: number) => {
    const step = settleStep(offset, velocity, width);
    setMotion({axis: "x", offset: -step * width, settling: step});
    finish(() => {if (step) onStep(step);});
  };
  const settleFold = (open: boolean) => {
    if (!fold) return;
    setMotion({axis: "y", progress: open ? 1 : 0, settling: open});
    finish(() => {if (open !== (fold.base === 1)) fold.onCommit(open);});
  };

  const handlers = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (settling || (event.pointerType === "mouse" && event.button !== 0)) return;
      gesture.current = {pointerId: event.pointerId, x: event.clientX, y: event.clientY, axis: null, lastX: event.clientX, lastY: event.clientY, lastT: event.timeStamp, vx: 0, vy: 0, width: event.currentTarget.clientWidth};
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (!g || g.pointerId !== event.pointerId) return;
      const dx = event.clientX - g.x, dy = event.clientY - g.y;
      if (!g.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK) return;
        g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (g.axis === "y" && !fold) {gesture.current = null; return;}
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const dt = Math.max(1, event.timeStamp - g.lastT);
      g.vx = (event.clientX - g.lastX) / dt; g.vy = (event.clientY - g.lastY) / dt;
      g.lastX = event.clientX; g.lastY = event.clientY; g.lastT = event.timeStamp;
      setMotion(g.axis === "x" ? {axis: "x", offset: dx} : {axis: "y", progress: dragProgress(fold!.base, dy, fold!.travel)});
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      const g = gesture.current; gesture.current = null;
      if (!g || g.pointerId !== event.pointerId || !g.axis) return;
      const velocity = event.timeStamp - g.lastT > FLICK_WINDOW_MS ? 0 : g.axis === "x" ? g.vx : g.vy;
      if (g.axis === "x") settleX(event.clientX - g.x, velocity, g.width);
      else settleFold(settleExpanded(dragProgress(fold!.base, event.clientY - g.y, fold!.travel), velocity));
    },
    onPointerCancel: () => {
      const g = gesture.current; gesture.current = null;
      if (!g?.axis) return;
      if (g.axis === "x") settleX(0, 0, g.width); else settleFold(fold!.base === 1);
    },
  };

  return {
    handlers, settling,
    /** Horizontal track offset in px, added to the centered position. */
    offset: motion?.axis === "x" ? motion.offset : 0,
    /** Current openness while folding; the resting base otherwise. */
    progress: motion?.axis === "y" ? motion.progress : fold?.base ?? 1,
    /** True during a live vertical drag, when height must follow without transition. */
    folding: motion?.axis === "y" && !settling,
    settleFold,
  };
}
