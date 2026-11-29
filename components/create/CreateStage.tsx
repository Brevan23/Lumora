"use client";
import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { ColorMode } from "@/components/three/lithophane";
import { SpinnerIcon, UploadIcon } from "@/components/site/icons";
import type { StageLive } from "./StageScene";
import { evolvePose } from "./evolve";
import { usePrintMaps } from "./usePrintMaps";
import {
  SPIN,
  clampZoom,
  flingFromRelease,
  initialSpin,
  releaseVelocity,
  rubberBand,
  type PointerSample,
} from "./spin";

const StageScene = dynamic(() => import("./StageScene"), { ssr: false });

export type StagePhase = "empty" | "preparing" | "evolving" | "play";

export interface CreateStageProps {
  /** Confirmed crop (object URL), or null before a photo is chosen. */
  photo: string | null;
  landscape: boolean;
  lightOn: boolean;
  colorMode: ColorMode;
  compare: boolean;
  frameOn: boolean;
  reduced: boolean;
  /** True while a chosen file is being read/converted (before the crop). */
  reading: string | null;
  /** Inline problem shown on the stage (never clears the plate). */
  error: string | null;
  onChoose: () => void;
  onFile: (file: File | undefined) => void;
  onPhaseChange?: (phase: StagePhase) => void;
  /** Exposes view controls to the page (reset button). */
  apiRef?: React.MutableRefObject<StageApi | null>;
}

export interface StageApi {
  resetView: () => void;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function useMediaQuery(q: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const u = () => setM(mq.matches);
    u();
    mq.addEventListener("change", u);
    return () => mq.removeEventListener("change", u);
  }, [q]);
  return m;
}

/** A blank, unprinted plate for the empty state (uniform light grey = flat). */
function useBlankPlate(landscape: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const c = document.createElement("canvas");
    c.width = landscape ? 400 : 300;
    c.height = landscape ? 300 : 400;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ececea";
    ctx.fillRect(0, 0, c.width, c.height);
    setUrl(c.toDataURL("image/png"));
  }, [landscape]);
  return url;
}

export function CreateStage(props: CreateStageProps) {
  const {
    photo,
    landscape,
    lightOn,
    colorMode,
    compare,
    frameOn,
    reduced,
    reading,
    error,
    onChoose,
    onFile,
    onPhaseChange,
    apiRef,
  } = props;

  const mobile = useMediaQuery("(max-width: 767px)");
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(hasWebGL()), []);

  const blank = useBlankPlate(landscape);
  // The production print maps (computed in a worker). If they fail, the preview
  // falls back to the photo-driven plate rather than blocking.
  const { maps: printMaps, error: printError } = usePrintMaps(
    photo,
    landscape ? "landscape" : "portrait",
    mobile,
  );
  const print = printError ? undefined : printMaps;
  const image = photo ?? blank;
  const isBlank = !photo;

  const [phase, setPhaseState] = useState<StagePhase>("empty");
  const setPhase = useCallback(
    (ph: StagePhase) => {
      setPhaseState(ph);
      onPhaseChange?.(ph);
    },
    [onPhaseChange],
  );

  const live = useRef<StageLive>({
    spin: initialSpin(),
    evolveT: -1,
    split: 0.5,
    compareEl: null,
    waiting: false,
  });

  // A new photo: show feedback immediately, then evolve once the plate is built.
  useEffect(() => {
    if (photo) {
      live.current.evolveT = -1;
      live.current.waiting = true;
      setPhase("preparing");
    } else {
      setPhase("empty");
    }
  }, [photo, setPhase]);

  const onPlateReady = useCallback(() => {
    if (!photo) return;
    // Face the viewer, then make the plate.
    live.current.spin = { ...initialSpin(), idle: 0 };
    live.current.waiting = false;
    live.current.evolveT = 0;
    setPhase("evolving");
  }, [photo, setPhase]);
  const onEvolveDone = useCallback(() => setPhase("play"), [setPhase]);

  // ---- Render only when visible and the tab is showing ------------------
  const wrap = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting));
    io.observe(el);
    const vis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  // ---- View API ---------------------------------------------------------
  const resetView = useCallback(() => {
    const s = live.current.spin;
    const front = Math.round(s.yaw / (2 * Math.PI)) * 2 * Math.PI;
    live.current.spin = {
      ...s,
      yaw: front,
      pitch: 0,
      vYaw: 0,
      vPitch: 0,
      zoom: 1,
      idle: 0,
    };
  }, []);
  useEffect(() => {
    if (apiRef) apiRef.current = { resetView };
    if (process.env.NODE_ENV !== "production") {
      // Dev-only probe for automated interaction tests.
      (
        window as unknown as { __createStageSpin?: () => unknown }
      ).__createStageSpin = () => ({
        ...live.current.spin,
      });
    }
  }, [apiRef, resetView]);

  // ---- Direct manipulation ---------------------------------------------
  const drag = useRef<{
    id: number;
    x0: number;
    y0: number;
    yaw0: number;
    pitch0: number;
    samples: PointerSample[];
    moved: boolean;
  } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d0: number; z0: number } | null>(null);

  /** Finish an in-progress evolve the moment the customer takes hold. */
  const takeOver = () => {
    const L = live.current;
    if (L.evolveT < 0) return;
    // Keep the plate exactly where it is; relief and light ease to final.
    const e = evolvePose(L.evolveT, reduced);
    L.spin = { ...L.spin, yaw: L.spin.yaw + e.turn };
    L.evolveT = -1;
    setPhase("play");
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (compare || e.button > 0) return;
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        pinch.current = {
          d0: Math.hypot(a.x - b.x, a.y - b.y),
          z0: live.current.spin.zoom,
        };
        drag.current = null;
        return;
      }
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const s = live.current.spin;
    drag.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      yaw0: s.yaw,
      pitch0: s.pitch,
      samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
      moved: false,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current && touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        live.current.spin = {
          ...live.current.spin,
          zoom: clampZoom(
            (pinch.current.z0 * pinch.current.d0) / Math.max(d, 1),
          ),
          idle: 0,
        };
        return;
      }
    }
    const dr = drag.current;
    if (!dr || dr.id !== e.pointerId) return;
    const dx = e.clientX - dr.x0;
    const dy = e.clientY - dr.y0;
    if (!dr.moved && Math.hypot(dx, dy) > 4) {
      dr.moved = true;
      takeOver();
      dr.yaw0 = live.current.spin.yaw;
      dr.pitch0 = live.current.spin.pitch;
    }
    if (!dr.moved) return;
    dr.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (dr.samples.length > 12) dr.samples.shift();
    // 1:1 while held: no easing, the plate follows the pointer exactly.
    live.current.spin = {
      ...live.current.spin,
      dragging: true,
      yaw: dr.yaw0 + dx * SPIN.radPerPx,
      pitch: rubberBand(dr.pitch0 + dy * SPIN.radPerPx, SPIN.pitchLimit),
      vYaw: 0,
      vPitch: 0,
      idle: 0,
    };
  };

  const endPointer = (e: PointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    const dr = drag.current;
    if (!dr || dr.id !== e.pointerId) return;
    drag.current = null;
    if (!dr.moved) {
      // A tap on the empty stage opens the photo picker.
      if (isBlank && e.type === "pointerup") onChoose();
      return;
    }
    const { vx, vy } = releaseVelocity(dr.samples);
    const fling = flingFromRelease(vx, vy);
    live.current.spin = {
      ...live.current.spin,
      dragging: false,
      ...fling,
      idle: 0,
    };
  };

  // Trackpad pinch (ctrl+wheel) zooms; a plain wheel keeps scrolling the page.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const s = live.current.spin;
      live.current.spin = {
        ...s,
        zoom: clampZoom(s.zoom * Math.exp(e.deltaY * 0.01)),
        idle: 0,
      };
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const s = live.current.spin;
    const step = 0.26;
    let next = s;
    if (e.key === "ArrowLeft") next = { ...s, yaw: s.yaw - step };
    else if (e.key === "ArrowRight") next = { ...s, yaw: s.yaw + step };
    else if (e.key === "ArrowUp")
      next = { ...s, pitch: Math.max(-SPIN.pitchLimit, s.pitch - 0.1) };
    else if (e.key === "ArrowDown")
      next = { ...s, pitch: Math.min(SPIN.pitchLimit, s.pitch + 0.1) };
    else if (e.key === "+" || e.key === "=")
      next = { ...s, zoom: clampZoom(s.zoom * 0.9) };
    else if (e.key === "-") next = { ...s, zoom: clampZoom(s.zoom / 0.9) };
    else if ((e.key === "Enter" || e.key === " ") && isBlank) {
      e.preventDefault();
      onChoose();
      return;
    } else return;
    e.preventDefault();
    takeOver();
    live.current.spin = { ...next, vYaw: 0, vPitch: 0, idle: 0 };
  };

  // ---- Drop zone (the whole stage) --------------------------------------
  const [dropping, setDropping] = useState(false);
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDropping(false);
    onFile(e.dataTransfer.files?.[0]);
  };

  // ---- Compare divider (1:1, keyboard operable) -------------------------
  const [split, setSplit] = useState(0.5);
  const compareRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    live.current.compareEl = compare ? compareRef.current : null;
  }, [compare]);
  const setSplitBoth = (v: number) => {
    const c = Math.min(1, Math.max(0, v));
    live.current.split = c;
    setSplit(c);
  };
  const splitFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setSplitBoth((e.clientX - r.left) / r.width);
  };

  const sceneActive = onScreen && tabVisible;
  const showCanvas = webgl === true && image !== null;
  const ariaLabel = useMemo(
    () =>
      isBlank
        ? "Empty plate. Drop a photo here, or press Enter to choose one."
        : "Preview of your plate. Drag or use the arrow keys to turn it.",
    [isBlank],
  );

  return (
    <div
      ref={wrap}
      className={`relative h-full w-full touch-pan-y select-none overflow-hidden rounded-[28px] bg-[#0b0907] outline-none ring-1 ring-inset transition-[box-shadow] duration-300 focus-visible:ring-2 focus-visible:ring-[#e0a140] ${
        dropping ? "ring-[#e0a140]/70" : "ring-transparent"
      } ${isBlank ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
      tabIndex={0}
      role="application"
      aria-roledescription="3D preview"
      aria-label={ariaLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onKeyDown={onKeyDown}
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={onDrop}
    >
      {showCanvas && image ? (
        <div
          className={`absolute inset-0 transition-opacity ease-out ${
            reduced ? "duration-700" : "duration-500"
          } ${phase === "preparing" && !isBlank ? "opacity-40" : "opacity-100"}`}
        >
          <StageScene
            live={live}
            image={image}
            imageKey={image}
            blank={isBlank}
            landscape={landscape}
            lightOn={lightOn}
            colorMode={colorMode}
            compare={compare}
            frameOn={frameOn}
            print={print}
            mobile={mobile}
            reduced={reduced}
            active={sceneActive}
            onPlateReady={onPlateReady}
            onEvolveDone={onEvolveDone}
          />
        </div>
      ) : null}

      {/* No WebGL: the flat 2D preview, so ordering still works. */}
      {webgl === false && photo ? (
        <div className="absolute inset-0 flex items-center justify-center p-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo}
            alt="Your cropped photo"
            className={`${landscape ? "aspect-[4/3] w-[80%]" : "aspect-[3/4] h-[80%]"} rounded-md object-cover shadow-[0_0_80px_-10px_rgba(224,161,64,0.5)]`}
          />
        </div>
      ) : null}

      {/* Empty state invitation. */}
      {isBlank ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-6 pb-7 text-center md:pb-10">
          {reading ? (
            <p
              className="flex items-center gap-2.5 text-[15px] text-[#fbf7f0]/80"
              role="status"
            >
              <SpinnerIcon width={18} height={18} className="text-[#ebc07e]" />{" "}
              {reading}
            </p>
          ) : (
            <>
              <p className="font-display text-2xl font-light text-[#fbf7f0] md:text-[28px]">
                {dropping
                  ? "Release to add your photo"
                  : "Drop a photo here, or choose one"}
              </p>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onChoose();
                }}
                className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#fbf7f0]/25 px-6 text-[15px] font-medium text-[#fbf7f0] transition-colors hover:border-[#ebc07e]/70 hover:bg-[#fbf7f0]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140]"
              >
                <UploadIcon width={18} height={18} /> Upload a photograph
              </button>
              <p className="text-[13px] text-[#fbf7f0]/45">
                JPG, PNG or HEIC. Clear, well-lit photographs work best.
              </p>
            </>
          )}
        </div>
      ) : null}

      {/* Replacing a photo: reading/converting feedback over the current plate. */}
      {reading && !isBlank ? (
        <div
          className="pointer-events-none absolute inset-0 flex items-end justify-center pb-8"
          role="status"
        >
          <p className="flex items-center gap-2.5 rounded-full bg-[#0b0907]/70 px-4 py-2 text-[14px] text-[#fbf7f0]/80 backdrop-blur">
            <SpinnerIcon width={16} height={16} className="text-[#ebc07e]" />{" "}
            {reading}
          </p>
        </div>
      ) : null}

      {/* Immediate feedback after confirming a crop. */}
      {phase === "preparing" && !isBlank ? (
        <div
          className="pointer-events-none absolute inset-0 flex items-end justify-center pb-8"
          role="status"
        >
          <p className="flex items-center gap-2.5 rounded-full bg-[#0b0907]/70 px-4 py-2 text-[14px] text-[#fbf7f0]/80 backdrop-blur">
            <SpinnerIcon width={16} height={16} className="text-[#ebc07e]" />{" "}
            Preparing your plate
          </p>
        </div>
      ) : null}

      {/* Compare: a draggable divider pinned over the plate's front face. */}
      <div
        ref={compareRef}
        className={`absolute ${compare ? "" : "hidden"}`}
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          splitFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            splitFromPointer(e);
        }}
      >
        <div
          role="slider"
          tabIndex={compare ? 0 : -1}
          aria-label="Compare standard and full colour"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(split * 100)}
          aria-valuetext={`${Math.round((1 - split) * 100)}% full colour`}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 0.1 : 0.03;
            if (e.key === "ArrowLeft") setSplitBoth(split - step);
            else if (e.key === "ArrowRight") setSplitBoth(split + step);
            else if (e.key === "Home") setSplitBoth(0);
            else if (e.key === "End") setSplitBoth(1);
            else return;
            e.preventDefault();
            e.stopPropagation();
          }}
          className="absolute inset-y-0 -ml-[22px] w-[44px] cursor-ew-resize focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-[#e0a140]"
          style={{ left: `${split * 100}%` }}
        >
          <span className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#fbf7f0]/40 bg-[#0b0907]/70 text-[#fbf7f0] backdrop-blur">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4" />
            </svg>
          </span>
        </div>
        <span className="pointer-events-none absolute -bottom-8 left-0 text-[12px] tracking-wide text-[#fbf7f0]/60">
          Standard
        </span>
        <span className="pointer-events-none absolute -bottom-8 right-0 text-[12px] tracking-wide text-[#fbf7f0]/60">
          Full colour
        </span>
      </div>

      {/* Inline problems stay on the stage and never clear the plate. */}
      {error ? (
        <p
          role="alert"
          className="absolute left-1/2 top-5 w-[calc(100%-2.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-[#e7a08c]/30 bg-[#2a1511]/90 px-4 py-3 text-center text-[14px] text-[#f3c9bd] backdrop-blur"
        >
          {error}
        </p>
      ) : null}

      {webgl === false ? (
        <p className="absolute inset-x-0 top-5 px-6 text-center text-[13px] text-[#fbf7f0]/55">
          Preview unavailable on this device. Your photo is still ready to
          order.
        </p>
      ) : null}
    </div>
  );
}
