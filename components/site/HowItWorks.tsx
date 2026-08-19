import Image from "next/image";
import { Reveal } from "./motion/Reveal";

const STEPS = [
  {
    title: "Upload your photo",
    body: "Choose a photo and crop it to the frame right here in your browser. JPG, PNG or iPhone HEIC.",
    image: "/images/how/upload.jpg",
    imageAlt: "Hands holding a phone showing a group photo of friends, ready to upload",
  },
  {
    title: "We print it in relief",
    body: "Every shade in your photo becomes a different thickness of plate, printed layer by layer. In colour, if you choose.",
    image: "/images/how/craft.jpg",
    imageAlt:
      "A maker holding a white lithophane relief plate over a workbench, with a black frame ready beside it",
  },
  {
    title: "Switch it on",
    body: "It arrives in its frame with a built-in light. Press the switch and your photo appears, glowing from within.",
    image: "/images/how/glow.jpg",
    imageAlt:
      "A hand pressing the small switch as a framed lithophane lights up on a shelf",
  },
] as const;

export function HowItWorks() {
  return (
    <section
      id="how"
      className="scroll-mt-20 border-t border-line bg-ivory py-20 md:py-28"
    >
      <div className="container-content">
        <Reveal className="max-w-xl">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance">
            From a photo to a glow in three steps
          </h2>
        </Reveal>

        <ol
          role="list"
          className="mt-14 grid gap-12 md:grid-cols-3 md:gap-x-8 md:gap-y-0"
        >
          {STEPS.map(({ title, body, image, imageAlt }, i) => {
            const isLast = i === STEPS.length - 1;
            return (
              <li key={title} role="listitem" className="md:contents">
                <Reveal
                  delay={i * 0.1}
                  className="relative isolate md:row-start-1"
                >
                  {isLast ? (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] bg-amber/30 blur-2xl"
                    />
                  ) : null}
                  <div
                    className={`relative aspect-[4/3] overflow-hidden rounded-[1.25rem] ring-1 ring-ink/5 ${
                      isLast ? "shadow-glow" : "shadow-card"
                    }`}
                  >
                    <Image
                      src={image}
                      alt={imageAlt}
                      fill
                      sizes="(max-width: 768px) 100vw, 360px"
                      className="object-cover"
                    />
                  </div>
                </Reveal>

                <Reveal
                  delay={i * 0.1 + 0.05}
                  className="mt-5 md:mt-0 md:row-start-3"
                >
                  <h3 className="flex items-baseline gap-3 font-display text-xl font-semibold text-ink">
                    <span className="sr-only">{`Step ${i + 1}: `}</span>
                    <span
                      aria-hidden
                      className="font-display text-3xl font-light italic leading-none text-amber-deep"
                    >
                      {i + 1}
                    </span>
                    <span>{title}</span>
                  </h3>
                  <p className="mt-2 leading-relaxed text-muted">{body}</p>
                </Reveal>
              </li>
            );
          })}

          <li
            aria-hidden
            className="my-8 hidden h-px bg-gradient-to-r from-line via-amber-soft to-amber md:col-span-3 md:row-start-2 md:block"
          />
        </ol>
      </div>
    </section>
  );
}
