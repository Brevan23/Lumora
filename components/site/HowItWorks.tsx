import { LitImage } from "./LitImage";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./motion/Reveal";

const STEPS = [
  {
    title: "Choose a photograph",
    body: "Upload it and crop it to the frame. JPG, PNG or HEIC.",
    image: "/images/how/upload.jpg",
    imageAlt: "Hands holding a phone showing a group photo of friends, ready to upload",
  },
  {
    title: "We print it in relief",
    body: "Each shade becomes a thickness of plate, printed layer by layer. In colour, if you choose.",
    image: "/images/how/craft.jpg",
    imageAlt:
      "A maker holding a white lithophane relief plate over a workbench, with a black frame ready beside it",
  },
  {
    title: "Switch it on",
    body: "It arrives framed, with its own light. Press the switch and the photograph appears.",
    image: "/images/how/glow.jpg",
    imageAlt: "A hand pressing the small switch as a framed lithophane lights up on a shelf",
  },
] as const;

/**
 * Three steps as lit objects in the dark: no cards, just the photographs, a
 * quiet serif numeral, a title and one line each. The last photograph (the lit
 * frame, the payoff) is a little larger and carries the warmer halo.
 */
export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="relative scroll-mt-24 pb-28 pt-28 md:pb-40 md:pt-40">
      {/* Hand-off: the hero's warm floor glow carries on and fades into the
          page, so there is no edge between the two. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] [--fx:50%] md:[--fx:62%]"
        style={{
          background:
            "radial-gradient(90% 100% at var(--fx) 0%, rgba(52,39,23,0.95) 0%, rgba(36,27,16,0.6) 30%, rgba(20,15,10,0.25) 60%, rgba(11,9,7,0) 100%)",
        }}
      />
      <div className="container-content relative">
        <SectionHeading id="how-title" className="max-w-xl">
          How It <em className="accent">Works</em>
        </SectionHeading>

        <ol className="mt-16 grid gap-y-16 md:mt-24 md:grid-cols-[1fr_1fr_1.22fr] md:gap-x-10 md:gap-y-10 lg:gap-x-14">
          {STEPS.map(({ title, body, image, imageAlt }, i) => {
            const last = i === STEPS.length - 1;
            return (
              <li key={title} className="md:contents">
                <div className="md:row-start-1 md:self-end">
                  <LitImage
                    src={image}
                    alt={imageAlt}
                    emphasis={last}
                    sizes={last ? "(max-width: 768px) 100vw, 440px" : "(max-width: 768px) 100vw, 360px"}
                  />
                </div>
                <Reveal delay={i * 0.05} className="mt-7 md:row-start-2 md:mt-0">
                  <h3 className="font-display text-2xl font-light text-ivory">
                    <span className="sr-only">{`Step ${i + 1}: `}</span>
                    <span aria-hidden className="mb-3 block font-display text-[2.75rem] font-light italic leading-none text-amber-soft/75">
                      {`0${i + 1}`}
                    </span>
                    {title}
                  </h3>
                  <p className="mt-3 max-w-sm leading-relaxed text-bone/70 text-pretty">{body}</p>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
