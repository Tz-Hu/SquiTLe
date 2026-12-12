"use client";
import {useEffect, useRef, useState} from "react";

export const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE = 8;

type Handlers<T> = {
  onOpen: (item: T, element: HTMLElement) => void;
  onMenu: (item: T, element: HTMLElement) => void;
};

/** Touch gestures for agenda rows and month bars: tap opens the details, long press opens the context menu. */
export function useEntryGestures<T>(keyOf: (item: T) => string, {onOpen, onMenu}: Handlers<T>) {
  const [pressing, setPressing] = useState<string | null>(null);
  const press = useRef<{pointerId: number; x: number; y: number; timer: ReturnType<typeof setTimeout>} | null>(null);
  const fired = useRef(false);
  useEffect(() => () => {if (press.current) clearTimeout(press.current.timer);}, []);
  const cancel = () => {
    if (press.current) {clearTimeout(press.current.timer); press.current = null;}
    setPressing(null);
  };
  return (item: T) => {
    const key = keyOf(item);
    return {
      "data-pressing": pressing === key || undefined,
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        cancel(); fired.current = false;
        const element = event.currentTarget;
        const timer = setTimeout(() => {
          press.current = null; setPressing(null); fired.current = true;
          navigator.vibrate?.(10);
          onMenu(item, element);
        }, LONG_PRESS_MS);
        press.current = {pointerId: event.pointerId, x: event.clientX, y: event.clientY, timer};
        setPressing(key);
      },
      onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
        const start = press.current;
        if (start && start.pointerId === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE) cancel();
      },
      onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel,
      onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
        event.preventDefault();
        // Desktop browsers in a narrow window: a right click opens the same menu as a long press.
        if (!fired.current && !press.current) onMenu(item, event.currentTarget);
      },
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        if (fired.current) {fired.current = false; return;}
        onOpen(item, event.currentTarget);
      },
    };
  };
}
