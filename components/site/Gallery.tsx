import { LithophaneTile } from "./LithophaneTile";
import { Reveal } from "./motion/Reveal";
import { MotionCard } from "./motion/Interactive";

// Gallery tiles. The photos live in /public/images/gallery — each tile needs a
// lit/unlit pair (`<name>.jpg` and `<name>-unlit.jpg`), pixel-registered, so the
// plate can switch on without anything shifting.
const EXAMPLES: { caption: string; src: string; unlit: string }[] = [
  {
    caption: "A wedding day",
    src: "/images/gallery/wedding.jpg",
    unlit: "/images/gallery/wedding-unlit.jpg",
  },
  {
    caption: "Little one",
    src: "/images/gallery/little-one.jpg",
    unlit: "/images/gallery/little-one-unlit.jpg",
  },
  {
    caption: "Best friends",
    src: "/images/gallery/best-friends.jpg",
    unlit: "/images/gallery/best-friends-unlit.jpg",
  },
  {
    caption: "Grandparents",
    src: "/images/gallery/grandparents.jpg",
    unlit: "/images/gallery/grandparents-unlit.jpg",
  },
  {
    caption: "Golden hour",
    src: "/images/gallery/golden-hour.jpg",
    unlit: "/images/gallery/golden-hour-unlit.jpg",
  },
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
            A few of the kinds of photos that come alive as a lithophane. Hover or
            tap a plate to switch it on.
          </p>
        </Reveal>
        <ul className="mt-12 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {EXAMPLES.map((ex, i) => (
            <li key={ex.caption}>
              <Reveal delay={(i % 3) * 0.08}>
                <MotionCard lift={4}>
                  <LithophaneTile
                    litSrc={ex.src}
                    unlitSrc={ex.unlit}
                    alt={`Example lithophane: ${ex.caption}`}
                    caption={ex.caption}
                    priority={i === 0}
                    index={i}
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
