"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { LithophaneTile } from "./LithophaneTile";
import { SectionHeading } from "./SectionHeading";
import { ArrowRightIcon } from "./icons";

// Gallery tiles. The photos live in /public/images/gallery: each tile needs a
// lit/unlit pair (`<name>.jpg` and `<name>-unlit.jpg`), pixel-registered, so the
// plate can switch on without anything shifting.
const EXAMPLES: { caption: string; src: string; unlit: string }[] = [
  { caption: "a wedding", src: "/images/gallery/wedding.jpg", unlit: "/images/gallery/wedding-unlit.jpg" },
  { caption: "a new baby", src: "/images/gallery/little-one.jpg", unlit: "/images/gallery/little-one-unlit.jpg" },
  { caption: "friends", src: "/images/gallery/best-friends.jpg", unlit: "/images/gallery/best-friends-unlit.jpg" },
  { caption: "grandparents", src: "/images/gallery/grandparents.jpg", unlit: "/images/gallery/grandparents-unlit.jpg" },
  { caption: "golden hour", src: "/images/gallery/golden-hour.jpg", unlit: "/images/gallery/golden-hour-unlit.jpg" },
];

/**
 * A row of lit plates on a dark wall: snap-scrolls sideways and bleeds off the
 * right edge, sized so the last visible plate is cut roughly in half (1.5 on
 * phones, 2.5 on tablets, 3.5 on desktop), which says "scroll" without a hint.
 * The row's left edge lines up with the page content.
 */
export function Gallery() {
  const rowRef = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const sync = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    // The page width without the scrollbar, so the row lines up exactly with
    // the centred content column on desktops that show a scrollbar.
    el.style.setProperty("--vw", `${el.clientWidth}px`);
    setAtStart(el.scrollLeft < 8);
    setAtEnd(el.scrollLeft + el.clientWidth > el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [sync]);

  const step = (dir: 1 | -1) => {
    const el = rowRef.current;
    const tile = el?.querySelector("li");
    if (!el || !tile) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * (tile.getBoundingClientRect().width + 24), behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <section id="gallery" aria-labelledby="gallery-title" className="relative scroll-mt-24 py-28 md:py-40">
      <div className="container-content flex items-end justify-between gap-6">
        <SectionHeading id="gallery-title">
          In the <em className="accent">light</em>
        </SectionHeading>
        <div className="hidden shrink-0 gap-3 md:flex">
          <button type="button" className="icon-btn" aria-label="Previous photographs" aria-controls="gallery-row" disabled={atStart} onClick={() => step(-1)}>
            <ArrowRightIcon className="rotate-180" />
          </button>
          <button type="button" className="icon-btn" aria-label="More photographs" aria-controls="gallery-row" disabled={atEnd} onClick={() => step(1)}>
            <ArrowRightIcon />
          </button>
        </div>
      </div>

      <div className="relative mt-14 md:mt-20">
        {/* A low pool of light along the wall the plates hang on. */}
        <div aria-hidden className="light-pool pointer-events-none absolute inset-x-0 top-1/2 h-[140%] -translate-y-1/2" />
        <ul
          id="gallery-row"
          ref={rowRef}
          onScroll={sync}
          tabIndex={0}
          aria-label="Gallery of lithophanes, scrolls sideways"
          className="no-scrollbar relative flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain py-10 outline-none [--vw:100vw] [--lead:max(1.5rem,calc((var(--vw)-70rem)/2+1.5rem))] [--n:1.5] [scroll-padding-inline-start:var(--lead)] sm:gap-6 sm:[--n:2.5] lg:[--n:3.5] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber/60"
          style={{ paddingInline: "var(--lead)" }}
        >
          {EXAMPLES.map((ex, i) => (
            <li
              key={ex.src}
              className="shrink-0 snap-start [width:calc((var(--vw)-var(--lead))/var(--n)-1rem)] sm:[width:calc((var(--vw)-var(--lead))/var(--n)-1.5rem)]"
            >
              <LithophaneTile litSrc={ex.src} unlitSrc={ex.unlit} alt={`Lithophane of ${ex.caption}, shown lit and unlit`} priority={i === 0} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
