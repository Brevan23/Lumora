"use client";
import { useEffect, useState } from "react";

/**
 * True when the device has a real hovering pointer (mouse/trackpad). Touch
 * screens report false, which lets a component swap a hover-driven effect for a
 * scroll-driven one instead of leaving the effect unreachable.
 *
 * Defaults to `true` so SSR + first client render match; the media query
 * corrects it after mount.
 */
export function useCanHover(): boolean {
  const [canHover, setCanHover] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return canHover;
}
