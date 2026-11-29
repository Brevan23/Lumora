/// <reference lib="webworker" />
// Runs the production lithophane maths off the main thread. Two replies: the
// print maps first (geometry + the 2/mm colour preview, so the plate can be
// built quickly), then the same colour optics at screen resolution.
import { computeColorPreviewHi, computePrintMaps, type PrintMapsOptions } from "./printMaps";
import type { Orientation } from "@/lib/types";

interface Request {
  id: number;
  bytes: ArrayBuffer;
  orientation: Orientation;
  options?: PrintMapsOptions;
  /** Long side of the screen-resolution colour preview, px. */
  hiLongSide: number;
}

const post = (msg: unknown, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(msg, transfer);

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, bytes, orientation, options, hiLongSide } = e.data;
  const jpeg = new Uint8Array(bytes);
  try {
    const t0 = performance.now();
    const maps = computePrintMaps(jpeg, orientation, options);
    const ms = performance.now() - t0;
    post({ id, maps, ms }, [maps.mono.thicknessMm.buffer, maps.color.litRgb.buffer, maps.color.surfaceMm.buffer]);
    const t1 = performance.now();
    const hi = computeColorPreviewHi(jpeg, orientation, hiLongSide);
    post({ id, hi, hiMs: performance.now() - t1 }, [hi.rgb.buffer]);
  } catch (err) {
    post({ id, error: String(err) });
  }
};
