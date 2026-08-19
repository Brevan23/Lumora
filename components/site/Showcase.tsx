"use client";
import Image from "next/image";
import { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionProps,
} from "framer-motion";
import { EASE_OUT, SPRING } from "@/lib/motion";
import { Reveal } from "./motion/Reveal";
import { useScrollMotion } from "./motion/useScrollMotion";

/**
 * The reveal: the same plate, unlit and lit, stacked pixel-for-pixel. Scrolling
 * the section into view cross-fades the lit twin in — the product literally
 * switches on. Opacity only; never layout.
 *
 * Three branches, same destination: desktop binds opacity to scroll progress,
 * phones get a one-shot fade (scroll-linked work is gated off there), and
 * reduced-motion renders the lit state statically.
 */
export function Showcase() {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = useScrollMotion();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 85%", "center 50%"],
  });
  const raw = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const opacity = useSpring(raw, SPRING.scroll);

  const litProps: MotionProps = reduce
    ? {}
    : enabled
      ? { style: { opacity } }
      : {
          initial: { opacity: 0 },
          whileInView: { opacity: 1 },
          viewport: { once: true, amount: 0.5 },
          transition: { duration: 1.4, ease: EASE_OUT },
        };

  return (
    <section id="reveal" className="scroll-mt-20 bg-ivory pb-20 md:pb-28">
      <div className="container-content">
        <Reveal className="max-w-xl">
          <p className="eyebrow">The reveal</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance">
            Hidden in the light
          </h2>
          <p className="mt-3 text-muted text-pretty">
            Unlit, it&rsquo;s a quiet white relief. Switch on the light and every
            shade of your photo appears.
          </p>
        </Reveal>

        <div ref={ref} className="relative isolate mt-10 md:mt-12">
          {/* The page warms up as the plate lights: same progress, softer edge. */}
          <motion.div
            aria-hidden
            className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-amber/25 blur-3xl md:-inset-10"
            {...litProps}
          />
          <div className="relative aspect-[16/9] overflow-hidden rounded-[1.5rem] bg-espresso shadow-lift ring-1 ring-inset ring-ivory/15 md:rounded-[2rem]">
            <Image
              src="/images/showcase/unlit.jpg"
              alt=""
              fill
              sizes="(max-width: 1200px) 100vw, 1120px"
              className="object-cover"
            />
            <motion.div className="absolute inset-0" {...litProps}>
              <Image
                src="/images/showcase/lit.jpg"
                alt="A photo lithophane lit from behind on a console table, revealing a group photo in full colour"
                fill
                sizes="(max-width: 1200px) 100vw, 1120px"
                className="object-cover"
              />
            </motion.div>
          </div>
        </div>

        <p className="mt-4 text-sm text-muted">
          Same plate, before and after the light.
        </p>
      </div>
    </section>
  );
}
