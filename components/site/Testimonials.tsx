"use client";
import { useState, type KeyboardEvent } from "react";
import { ArrowRightIcon, StarIcon } from "./icons";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./motion/Reveal";

// Customer words, unedited.
const TESTIMONIALS = [
  {
    name: "Margaret H.",
    rating: 5,
    quote:
      "I ordered a lithophane of my grandparents' wedding photo and I'm still amazed every time I turn the light on behind it. The detail that comes through is incredible. You'd never guess it started as an old, slightly faded print. Shipping was fast too.",
  },
  {
    name: "Kevin Sullivan",
    rating: 5,
    quote:
      "Got a lithophane lamp made from our family portrait. Packaging was solid, no damage in transit, and the quality blew me away. Will definitely order again for the holidays.",
  },
  {
    name: "Emily Carter",
    rating: 5,
    quote:
      "honestly did not expect a flat piece of plastic to make me cry but here we are. made one of my dog who passed last year and it's perfect 🥹",
  },
  {
    name: "Diane Whitfield",
    rating: 5,
    quote:
      "Super easy process, just uploaded a photo and that was it. No fussing over sizes or options, which honestly I appreciated. Ended up ordering five more as Christmas gifts for the family.",
  },
  {
    name: "Patricia Long",
    rating: 4,
    quote:
      "I've ordered custom photo gifts from a handful of shops before, and this is genuinely some of the best print clarity I've seen. The grayscale gradient makes even busy background details pop when it's lit up. Only reason it's not five stars is the price felt a little steep, but I get it, it's worth it.",
  },
  {
    name: "Ashley Thompson",
    rating: 5,
    quote:
      "made a lithophane of my baby's sonogram picture for my husband and he literally teared up opening it. so glad I found this shop",
  },
] as const;

/**
 * One quote at a time, large, in the serif. Every quote is rendered in the same
 * grid cell, so the block is always as tall as the longest one (nothing below
 * jumps when the quote changes) and the change is a pure crossfade: the new
 * quote fades in over 300ms, the old one out over 150ms. No auto-advance.
 */
export function Testimonials() {
  const [index, setIndex] = useState(0);
  const count = TESTIMONIALS.length;
  const go = (i: number) => setIndex((i + count) % count);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index - 1);
    }
  };

  return (
    <section id="testimonials" aria-labelledby="testimonials-title" className="relative scroll-mt-24 py-28 md:py-40">
      <div aria-hidden className="light-pool pointer-events-none absolute left-1/2 top-1/2 h-[70vh] w-[110vw] max-w-[1400px] -translate-x-1/2 -translate-y-1/2" />
      <div className="container-content relative">
        <SectionHeading id="testimonials-title">
          In their <em className="accent">words</em>
        </SectionHeading>

        <Reveal className="mt-14 md:mt-20">
          <div
            role="group"
            aria-roledescription="carousel"
            aria-label="Customer reviews"
            onKeyDown={onKeyDown}
            className="max-w-4xl"
          >
            <div className="grid" aria-live="polite">
              {TESTIMONIALS.map((t, i) => {
                const active = i === index;
                return (
                  <figure
                    key={t.name}
                    aria-hidden={!active}
                    aria-roledescription="slide"
                    aria-label={`${i + 1} of ${count}`}
                    className={`[grid-area:1/1] transition-[opacity,visibility] ${
                      active
                        ? "visible opacity-100 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        : "invisible opacity-0 duration-150 ease-[cubic-bezier(0.7,0,0.84,0)]"
                    }`}
                  >
                    <div className="flex items-center gap-1" aria-label={`${t.rating} out of 5 stars`} role="img">
                      {Array.from({ length: 5 }, (_, s) => (
                        <StarIcon key={s} width={14} height={14} className={s < t.rating ? "text-amber-soft/80" : "text-bone/20"} />
                      ))}
                    </div>
                    <blockquote className="mt-6 font-display text-[1.6rem] font-light leading-[1.3] tracking-[-0.01em] text-ivory text-pretty sm:text-3xl md:text-[2.15rem] md:leading-[1.28]">
                      &ldquo;{t.quote}&rdquo;
                    </blockquote>
                    <figcaption className="mt-8 text-sm text-bone/70">{t.name}</figcaption>
                  </figure>
                );
              })}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 border-t hairline pt-6">
              <button type="button" className="icon-btn" aria-label="Previous review" onClick={() => go(index - 1)}>
                <ArrowRightIcon className="rotate-180" />
              </button>
              <button type="button" className="icon-btn" aria-label="Next review" onClick={() => go(index + 1)}>
                <ArrowRightIcon />
              </button>
              <div className="-mx-2 flex w-full items-center justify-between sm:mx-0 sm:ml-auto sm:w-auto sm:justify-start">
                {TESTIMONIALS.map((t, i) => (
                  <button
                    key={t.name}
                    type="button"
                    aria-label={`Review ${i + 1} of ${count}`}
                    aria-current={i === index ? "true" : undefined}
                    onClick={() => go(i)}
                    className="group flex h-11 w-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber"
                  >
                    <span
                      className={`block h-1.5 w-1.5 rounded-full bg-amber-soft transition-[opacity,transform] duration-200 ease-out ${
                        i === index ? "scale-[1.35] opacity-100" : "opacity-30 group-hover:opacity-60"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
