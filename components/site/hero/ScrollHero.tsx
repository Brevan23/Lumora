"use client";
import { useReducedMotionSafe } from "../motion/useReducedMotionSafe";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from "framer-motion";
import { formatMoney } from "@/lib/format";
import { PRICE_CENTS, ANCHOR_PRICE_CENTS } from "@/lib/constants";
import { MotionButton } from "../motion/Interactive";
import { TrustStrip } from "../TrustStrip";
import { beatAt } from "./timeline";

const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

const PLATE_PHOTO = "/images/hero/plate-photo.jpg";
const ENTER = [0.16, 1, 0.3, 1] as const;
const EXIT = [0.7, 0, 0.84, 0] as const;

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/** A thin gold rule: the hero's only ornament. */
function Rule() {
  return <span aria-hidden className="block h-px w-12 bg-gradient-to-r from-amber-soft to-transparent" />;
}

function Beat({
  children,
  reduce,
}: {
  children: ReactNode;
  reduce: boolean;
}) {
  return (
    <motion.div
      // initial must not depend on reduced motion (unknown on the server), so
      // the offset is constant and reduced motion simply snaps it to 0.
      initial={{ opacity: 0, y: 22 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: {
          opacity: { duration: reduce ? 0.6 : 1.0, ease: ENTER },
          y: { duration: reduce ? 0 : 1.0, ease: ENTER },
        },
      }}
      exit={{ opacity: 0, y: reduce ? 0 : -10, transition: { duration: 0.28, ease: EXIT } }}
      className="max-w-[30rem]"
    >
      {children}
    </motion.div>
  );
}

/** Accent word once the plate is lit: it picks up a little of the glow. */
const litAccent =
  "font-normal italic text-amber-soft [text-shadow:0_0_28px_rgba(235,192,126,0.45)]";

const headline = "font-display font-light leading-[1.02] tracking-[-0.025em] text-ivory text-balance";
const support = "mt-5 max-w-[26rem] text-[1.02rem] leading-relaxed text-ivory/65 text-pretty md:mt-6 md:text-lg";

function BeatCopy({ beat, reduce }: { beat: number; reduce: boolean }) {
  switch (beat) {
    case 0:
      return (
        <Beat reduce={reduce}>
          <Rule />
          <h1 className={`${headline} mt-6 text-[2.75rem] sm:text-6xl md:text-7xl`}>
            Your photograph, in <em className="font-normal italic text-amber-soft">relief.</em>
          </h1>
          <p className={support}>A white plate, printed from your photograph.</p>
          <div className="mt-8 md:mt-10">
            <Link href="/create" className="btn-ghost-light">
              Create yours
            </Link>
          </div>
          <TrustStrip className="mt-10 hidden md:flex md:justify-start [&>li:first-child]:pl-0" />
        </Beat>
      );
    case 1:
      return (
        <Beat reduce={reduce}>
          <Rule />
          <h2 className={`${headline} mt-6 text-4xl sm:text-5xl md:text-6xl`}>
            Now, the <em className={litAccent}>light.</em>
          </h2>
        </Beat>
      );
    default:
      return (
        <Beat reduce={reduce}>
          <Rule />
          <h2 className={`${headline} mt-6 text-4xl sm:text-5xl md:text-6xl`}>
            Made to be <em className={litAccent}>kept.</em>
          </h2>
          <p className={support}>Set in a black frame with its own light. Made in Canada.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 md:mt-10">
            <MotionButton>
              <Link href="/create" className="btn-primary">
                Create yours
              </Link>
            </MotionButton>
            <p className="flex items-baseline gap-2.5 text-ivory/80">
              <span className="font-display text-xl">{formatMoney(PRICE_CENTS)}</span>
              <span className="text-sm text-ivory/55 line-through">{formatMoney(ANCHOR_PRICE_CENTS)}</span>
            </p>
          </div>
        </Beat>
      );
  }
}

/**
 * The home hero: a pinned, scroll-driven WebGL scene of a real lithophane plate
 * (built from a photo by the lithophane engine). Four beats: arrival, light on,
 * orbit, settle into the frame. Falls back to a poster image while loading and
 * when WebGL is missing; reduced motion gets a still, lit plate.
 */
export function ScrollHero() {
  const section = useRef<HTMLElement>(null);
  const reduce = useReducedMotionSafe();
  const mobile = useMediaQuery("(max-width: 767px)");
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine)");
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const [beat, setBeat] = useState(0);

  const { scrollYProgress } = useScroll({
    target: section,
    offset: ["start start", "end end"],
  });
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    if (reduce) return;
    const b = beatAt(p);
    setBeat((prev) => (prev === b ? prev : b));
  });

  useEffect(() => setWebgl(hasWebGL()), []);

  // Stop rendering entirely while the hero is offscreen.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "100px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const shownBeat = reduce ? 0 : beat;
  // Decided only after mount (webgl starts null) so server and client HTML match:
  // reduced motion is unknown on the server.
  const posterLit = webgl === false || (webgl !== null && reduce);

  return (
    <section
      id="top"
      ref={section}
      aria-label="Illuminate Memories"
      className="relative h-[400vh] bg-[#0b0907] text-ivory motion-reduce:h-[100svh]"
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {/* Poster: holds the plate's place until the scene is ready (or forever without WebGL). */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ease-out ${
            ready ? "opacity-0" : "opacity-100"
          }`}
        >
          <div className="absolute left-1/2 top-[30%] aspect-[3/4] h-[44%] -translate-x-1/2 -translate-y-1/2 md:left-[71%] md:top-1/2 md:h-[66%]">
            <div className="absolute -inset-[30%] rounded-full bg-amber/10 blur-3xl" />
            <Image
              src={posterLit ? "/images/gallery/golden-hour.jpg" : "/images/gallery/golden-hour-unlit.jpg"}
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 60vw, 40vw"
              className="rounded-sm object-cover opacity-90"
            />
          </div>
        </div>

        {webgl ? (
          <div
            className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
              ready ? "opacity-100" : "opacity-0"
            }`}
          >
            <HeroScene
              image={PLATE_PHOTO}
              progress={scrollYProgress}
              active={visible}
              mobile={mobile}
              reduced={reduce}
              pointerParallax={finePointer && !mobile}
              onReady={() => setReady(true)}
            />
          </div>
        ) : null}

        {/* Legibility on phones (copy sits over the lower scene). Desktop needs
            none: the copy sits on the plain dark field. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[60%] md:hidden"
          style={{
            background:
              "linear-gradient(to top, rgba(11,9,7,0.94) 0%, rgba(11,9,7,0.82) 25%, rgba(11,9,7,0.45) 55%, rgba(11,9,7,0.12) 80%, rgba(11,9,7,0) 100%)",
          }}
        />
        <div aria-hidden className="hero-grain pointer-events-none absolute inset-0" />

        <div className="container-content relative flex h-full items-end pb-10 pt-24 md:items-center md:pb-0">
          <AnimatePresence mode="wait">
            <BeatCopy key={shownBeat} beat={shownBeat} reduce={reduce} />
          </AnimatePresence>
        </div>

        {/* Scroll cue, first beat only. Hidden by CSS under reduced motion so the
            server and client render the same markup. */}
        <div
          aria-hidden
          className={`pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 transition-opacity duration-500 md:block motion-reduce:!hidden ${
            beat === 0 ? "opacity-100" : "opacity-0"
          }`}
        >
          <span className="block h-10 w-px overflow-hidden bg-ivory/15">
            <span className="block h-1/2 w-px animate-scrollcue bg-amber-soft" />
          </span>
        </div>
      </div>
    </section>
  );
}
