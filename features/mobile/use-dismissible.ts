"use client";
import {useEffect, useRef, useState} from "react";

/** Longer than the longest exit animation, so Radix finishes it before the wrapper unmounts. */
const EXIT_MS = 260;

/** Overlay state that closes in two steps: `open` turns false to play the exit animation, then the item clears. */
export function useDismissible<T extends object>() {
  const [item, setItem] = useState<(T & {open: boolean}) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {if (timer.current) {clearTimeout(timer.current); timer.current = null;}};
  useEffect(() => clear, []);
  const show = (value: T) => {clear(); setItem({...value, open: true});};
  const dismiss = () => {
    setItem(current => current && {...current, open: false});
    clear();
    timer.current = setTimeout(() => {timer.current = null; setItem(current => current?.open ? current : null);}, EXIT_MS);
  };
  return [item, show, dismiss] as const;
}
