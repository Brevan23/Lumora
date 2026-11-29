"use client";
import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

/**
 * prefers-reduced-motion, hydration-safe. framer's useReducedMotion reads the
 * media query during the first client render, which the server cannot know, so
 * any markup that branches on it mismatched on hydration. This returns false for
 * the server render and the first client render, then the real value after mount.
 */
export function useReducedMotionSafe(): boolean {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? !!reduce : false;
}
