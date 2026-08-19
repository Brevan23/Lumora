import { GlowFrame } from "./GlowFrame";
import { Reveal } from "./motion/Reveal";
import { MotionCard } from "./motion/Interactive";

const EXAMPLES = [
  { caption: "Anime fan art", src: "/gallery-anime.jpg" },
  { caption: "A night to remember", src: "/gallery-events.jpg" },
  { caption: "Game day", src: "/gallery-sport.jpg" },
  { caption: "A championship moment", src: "/gallery-img_9292.jpg" },
];

export function Gallery() {
  return (
    <section id="gallery" className="scroll-mt-20 bg-sand/40 py-20 md:py-28">
      <div className="container-content">
        <Reveal className="max-w-xl">
          <p className="eyebrow">Gallery</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance">
            Moments, turned to light
          </h2>
          <p className="mt-3 text-muted text-pretty">
            A few of the kinds of photos that come alive as a lithophane.
          </p>
        </Reveal>
        <ul className="mt-12 grid grid-cols-2 gap-5 md:grid-cols-4">
          {EXAMPLES.map((ex, i) => (
            <li key={ex.caption}>
              <Reveal delay={(i % 4) * 0.08}>
                <MotionCard lift={4}>
                  <GlowFrame
                    src={ex.src}
                    alt={`Example lithophane: ${ex.caption}`}
                    caption={ex.caption}
                    priority={i === 0}
                  />
                </MotionCard>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
