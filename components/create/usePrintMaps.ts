"use client";
import { useEffect, useState } from "react";
import type { Orientation } from "@/lib/types";
import type { ColorPreviewHi, PrintMaps } from "./printMaps";

/**
 * The production print maps for the cropped photo, computed in a Web Worker.
 * Null while computing (or with no photo); stale results are discarded when the
 * photo changes, and the worker is terminated so nothing leaks between uploads.
 */
export function usePrintMaps(
  photoUrl: string | null,
  orientation: Orientation,
  mobile: boolean,
): { maps: PrintMaps | null; error: string | null } {
  const [state, setState] = useState<{ key: string | null; maps: PrintMaps | null; error: string | null }>({
    key: null,
    maps: null,
    error: null,
  });

  useEffect(() => {
    if (!photoUrl) return;
    let cancelled = false;
    const worker = new Worker(new URL("./printMaps.worker.ts", import.meta.url));
    const key = `${photoUrl}|${orientation}`;
    worker.onmessage = (
      e: MessageEvent<{
        maps?: PrintMaps;
        hi?: ColorPreviewHi;
        error?: string;
        ms?: number;
        hiMs?: number;
      }>,
    ) => {
      if (cancelled) return;
      const d = e.data;
      if (process.env.NODE_ENV !== "production") {
        const w = window as unknown as { __printMapsMs?: number; __printHiMs?: number };
        if (d.ms !== undefined) w.__printMapsMs = Math.round(d.ms);
        if (d.hiMs !== undefined) w.__printHiMs = Math.round(d.hiMs);
      }
      if (d.error) {
        setState({ key, maps: null, error: d.error });
        worker.terminate();
      } else if (d.maps) {
        setState({ key, maps: d.maps, error: null });
      } else if (d.hi) {
        const hi = d.hi;
        // Sharpen in place: same surfaces (no geometry rebuild), new colour texture.
        setState((s) =>
          s.key === key && s.maps
            ? { ...s, maps: { ...s.maps, color: { ...s.maps.color, hi } } }
            : s,
        );
        worker.terminate();
      }
    };
    (async () => {
      const bytes = await (await fetch(photoUrl)).arrayBuffer();
      if (cancelled) return;
      // Phones: a lighter mono grid (the colour grid is already small).
      worker.postMessage(
        {
          id: 1,
          bytes,
          orientation,
          options: mobile ? { monoSamplesPerMm: 3 } : {},
          hiLongSide: mobile ? 1024 : 1600,
        },
        [bytes],
      );
    })().catch((err) => !cancelled && setState({ key, maps: null, error: String(err) }));
    return () => {
      cancelled = true;
      worker.terminate();
    };
  }, [photoUrl, orientation, mobile]);

  const current = photoUrl ? `${photoUrl}|${orientation}` : null;
  return state.key === current ? { maps: state.maps, error: state.error } : { maps: null, error: null };
}
