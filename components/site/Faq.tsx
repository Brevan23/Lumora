"use client";
import { useState } from "react";
import { CONTACT_EMAIL, FRAME_LABEL, PRODUCTION_DAYS, SHIPPING_BLURB } from "@/lib/constants";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./motion/Reveal";

/** "3–5" reads better in prose as "3 to 5". */
const DAYS = PRODUCTION_DAYS.replace(/\s*[–-]\s*/, " to ");

const FAQS = [
  {
    q: "Which photographs work best?",
    a: "Clear, well-lit photographs with one main subject. Faces, pets and simple backgrounds show the most detail. Very dark or low-resolution photos show less.",
  },
  {
    q: "How long does it take?",
    a: `Each piece is made to order and shipped within an estimated ${DAYS} business days. ${SHIPPING_BLURB}.`,
  },
  {
    q: "What size is it?",
    a: `${FRAME_LABEL} (about 6 × 4 in), in portrait or landscape.`,
  },
  {
    q: "Can I return it?",
    a: `Yes, within 30 days. If something is not right, write to us at ${CONTACT_EMAIL}.`,
  },
  {
    q: "How do I send my photograph?",
    a: "Upload and crop it on this site before you pay. It is attached to your order.",
  },
] as const;

/**
 * Plain accordion rows between hairlines. The panel opens by animating its
 * grid row from 0fr to 1fr (CSS, so it can be interrupted mid-way), opening in
 * 300ms and closing faster, in 180ms. Reduced motion: instant.
 */
export function Faq() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section id="faq" aria-labelledby="faq-title" className="relative scroll-mt-24 py-28 md:py-40">
      <div className="container-content grid gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
        <SectionHeading id="faq-title">Questions</SectionHeading>

        <Reveal>
          <div className="border-b hairline">
            {FAQS.map((item, i) => {
              const isOpen = open === i;
              const panelId = `faq-panel-${i}`;
              const btnId = `faq-button-${i}`;
              return (
                <div key={item.q} className="border-t hairline">
                  <h3>
                    <button
                      id={btnId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpen(isOpen ? null : i)}
                      className="group flex min-h-[44px] w-full items-center justify-between gap-6 py-6 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber"
                    >
                      <span className="font-display text-xl font-light text-ivory transition-colors duration-150 group-hover:text-amber-soft md:text-2xl">
                        {item.q}
                      </span>
                      {/* Plus that turns into a minus. */}
                      <span aria-hidden className="relative h-3.5 w-3.5 shrink-0 text-amber-soft">
                        <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-current" />
                        <span
                          className={`absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-current transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                            isOpen ? "scale-y-0" : "scale-y-100"
                          }`}
                        />
                      </span>
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    // React 18 has no typed `inert`; an empty string sets it.
                    {...(isOpen ? {} : ({ inert: "" } as object))}
                    className={`grid transition-[grid-template-rows,opacity] motion-reduce:transition-none ${
                      isOpen
                        ? "grid-rows-[1fr] opacity-100 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        : "grid-rows-[0fr] opacity-0 duration-[180ms] ease-[cubic-bezier(0.7,0,0.84,0)]"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-xl pb-7 pr-8 leading-relaxed text-bone/70 text-pretty">{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
