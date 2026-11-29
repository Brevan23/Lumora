"use client";
import { useReducedMotionSafe } from "./motion/useReducedMotionSafe";
import { useEffect, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  type Transition,
} from "framer-motion";
import Link from "next/link";
import { BRAND } from "@/lib/constants";
import { EASE_OUT } from "@/lib/motion";
import { BrandMark } from "./BrandMark";
import { MotionButton } from "./motion/Interactive";

const GLASS = "16,12,9"; // warm near-black, a touch above the page
const LINE = "235,192,126"; // amber-soft, as a faint hairline

/**
 * Morphing site header. At the very top of the page it's a full-width bar pinned
 * to the top edge: transparent over the dark hero, dark glass otherwise. As
 * soon as you scroll down it condenses into a centered, rounded "floating pill"
 * (~2/3 width, detached from the top) and stays a pill until you scroll all the
 * way back to the top, where it merges into the full bar again. Every property
 * (size, position, radius, background, border, shadow) animates together so the
 * merge reads as one smooth morph — nothing pops on or off.
 */
// Section links work from any page: on the home page they are in-page jumps.
const NAV = [
  { href: "/#how", label: "How It Works" },
  { href: "/#gallery", label: "Gallery" },
  { href: "/#faq", label: "Questions" },
] as const;

export function Header({ overHero = false }: { overHero?: boolean }) {
  const reduce = useReducedMotionSafe();
  const { scrollY } = useScroll();
  const [atTop, setAtTop] = useState(true);
  const [isDesktop, setIsDesktop] = useState(true);
  const [isWide, setIsWide] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const wide = window.matchMedia("(min-width: 1280px)");
    const update = () => {
      setIsDesktop(mq.matches);
      setIsWide(wide.matches);
    };
    update();
    mq.addEventListener("change", update);
    wide.addEventListener("change", update);
    return () => {
      mq.removeEventListener("change", update);
      wide.removeEventListener("change", update);
    };
  }, []);

  useMotionValueEvent(scrollY, "change", (y) => {
    setAtTop(y < 10); // "at the very top" — only here does the pill merge to the bar
  });

  const expanded = atTop;
  const solid = !(overHero && atTop);

  const transition: Transition = reduce
    ? { duration: 0 }
    : {
        duration: 0.62,
        ease: EASE_OUT,
        // Fill / border / shadow fade more slowly than the shape morphs, so the
        // merge-to-top feels softer rather than snapping its chrome on and off.
        backgroundColor: { duration: 0.95, ease: "easeInOut" },
        borderColor: { duration: 0.95, ease: "easeInOut" },
        boxShadow: { duration: 0.95, ease: "easeInOut" },
      };

  // One animation target covering shape AND chrome, so it all morphs as a unit.
  const surface = expanded
    ? {
        width: "100%",
        top: 0,
        height: 84,
        borderRadius: 0,
        backgroundColor: `rgba(${GLASS},${solid ? 0.72 : 0})`,
        borderColor: `rgba(${LINE},${solid ? 0.1 : 0})`,
        boxShadow: "0 20px 40px -20px rgba(0,0,0,0)",
      }
    : {
        // The pill needs ~860px for brand, links and button side by side.
        width: isWide ? "66%" : isDesktop ? "90%" : "92%",
        top: 14,
        height: 56,
        borderRadius: 9999,
        backgroundColor: `rgba(${GLASS},0.62)`,
        borderColor: `rgba(${LINE},0.14)`,
        boxShadow: "0 20px 40px -20px rgba(0,0,0,0.6)",
      };

  return (
    <motion.header
      style={{ x: "-50%" }}
      initial={false}
      animate={surface}
      transition={transition}
      className={`fixed left-1/2 top-0 z-50 border border-transparent ${
        solid || !expanded ? "backdrop-blur-md backdrop-saturate-150" : ""
      }`}
    >
      <div className="container-content flex h-full items-center justify-between gap-3 !px-4 sm:gap-4 sm:!px-6">
        <motion.a
          href="/#top"
          initial={false}
          animate={{ scale: expanded ? 1 : 0.92 }}
          transition={transition}
          style={{ transformOrigin: "left center" }}
          className="flex min-h-[48px] min-w-0 items-center gap-2 whitespace-nowrap font-display text-[1.05rem] font-normal tracking-tight text-ivory outline-none focus-visible:ring-2 focus-visible:ring-amber sm:gap-2.5 sm:text-2xl"
        >
          <BrandMark size={34} decorative className="h-7 w-7 shrink-0 sm:h-[34px] sm:w-[34px]" />
          <span>{BRAND}</span>
        </motion.a>
        <nav
          aria-label="Primary"
          className="hidden items-center gap-8 whitespace-nowrap text-sm text-bone/80 lg:flex"
        >
          {NAV.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="inline-flex min-h-[44px] items-center transition-colors duration-150 hover:text-amber-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
            >
              {label}
            </a>
          ))}
        </nav>
        <MotionButton>
          <Link href="/create" className="btn-primary min-h-[44px] shrink-0 whitespace-nowrap !px-4 !py-2 text-sm sm:!px-5">
            Create yours
          </Link>
        </MotionButton>
      </div>
    </motion.header>
  );
}
