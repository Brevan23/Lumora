"use client";
import { useEffect, useRef } from "react";

/**
 * The page's air: warm dust drifting in the dark (one 2D canvas, fixed behind
 * everything) plus a fixed film grain over everything. Visually continuous
 * with the hero's WebGL dust (same warm tone, tiny sharp specks with the odd
 * soft out-of-focus mote, slow upward drift), but deliberately cheap: ~90
 * sprites on desktop, ~40 on phones, dpr clamped, no work while the tab is
 * hidden or while the hero (which has its own dust) still fills the screen.
 *
 * Reduced motion: no dust at all (the grain is static and stays).
 *
 * `afterId`: the element the layers wait for. They fade in as its bottom edge
 * rises past the viewport, and stay off above it. Omit to show from the start.
 */
export function Atmosphere({ afterId }: { afterId?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const back = backRef.current;
    const grain = grainRef.current;
    if (!canvas || !back || !grain) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = canvas.getContext("2d");

    // Sprite: one warm soft dot, drawn once and stamped for every mote.
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 64;
    const sctx = sprite.getContext("2d");
    if (sctx) {
      const g = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,214,160,1)");
      g.addColorStop(0.25, "rgba(255,184,107,0.55)");
      g.addColorStop(1, "rgba(255,184,107,0)");
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, 64, 64);
    }

    type Mote = { x: number; y: number; r: number; a: number; vy: number; ph: number; depth: number; soft: boolean };
    let motes: Mote[] = [];
    let w = 0;
    let h = 0;
    let dpr = 1;

    // Deterministic scatter so reloads look the same.
    let seed = 1337;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    const build = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const phone = w < 768;
      dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.25 : 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      seed = 1337;
      const count = phone ? 40 : 90;
      motes = Array.from({ length: count }, (_, i) => {
        const soft = i % 12 === 0; // the odd out-of-focus mote
        const s = rand();
        return {
          x: rand() * w,
          y: rand() * h,
          r: soft ? 9 + s * 12 : 0.9 + s * 1.7,
          a: soft ? 0.05 + s * 0.04 : 0.22 + s * 0.4,
          vy: soft ? 5 + s * 4 : 4 + s * 9,
          ph: rand() * Math.PI * 2,
          depth: soft ? 0.32 : 0.06 + s * 0.16,
          soft,
        };
      });
    };

    let shown = !afterId;
    let raf = 0;
    let last = 0;
    let t = 0;

    const draw = () => {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const sy = window.scrollY;
      for (const m of motes) {
        // Drift up slowly, sway a little, and move with the page at a depth-
        // dependent rate so the dust reads as air in front of and behind things.
        const y = (((m.y - m.vy * t - sy * m.depth) % (h + 40)) + h + 40) % (h + 40) - 20;
        const x = m.x + Math.sin(t * 0.17 + m.ph) * 14;
        // Specks twinkle as they catch the light; brighter toward the centre.
        const centre = 1 - Math.min(1, Math.abs(x / w - 0.5) * 1.4);
        const tw = m.soft ? 1 : 0.6 + 0.4 * Math.sin(t * (0.7 + m.ph * 0.1) + m.ph * 3);
        ctx.globalAlpha = m.a * tw * (0.55 + 0.45 * centre);
        const d = m.r * (m.soft ? 2 : 3);
        ctx.drawImage(sprite, x - d / 2, y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      draw();
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (reduce || raf || document.hidden || !shown) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const anchor = afterId ? document.getElementById(afterId) : null;
    const update = () => {
      const next = !anchor || anchor.getBoundingClientRect().bottom < window.innerHeight * 0.92;
      if (next === shown) return;
      shown = next;
      back.style.opacity = shown ? "1" : "0";
      grain.style.opacity = shown ? "1" : "0";
      if (shown) start();
      else stop();
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    const onResize = () => {
      build();
      if (!raf) draw();
    };

    build();
    shown = !anchor;
    back.style.opacity = shown ? "1" : "0";
    grain.style.opacity = shown ? "1" : "0";
    update();
    start();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [afterId]);

  return (
    <>
      <div
        ref={backRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 opacity-0 transition-opacity duration-1000 ease-out motion-reduce:hidden"
      >
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>
      <div
        ref={grainRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-40 opacity-0 transition-opacity duration-1000 ease-out"
      >
        <div className="site-grain absolute inset-0" />
      </div>
    </>
  );
}
