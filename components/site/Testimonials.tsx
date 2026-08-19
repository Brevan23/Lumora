import { StarIcon } from "./icons";
import { Reveal, RevealGroup, RevealItem } from "./motion/Reveal";

const AVATAR_TONES = [
  "bg-amber text-ivory",
  "bg-ink text-ivory",
  "bg-amber-deep text-ivory",
  "bg-espresso text-ivory",
] as const;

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
].map((t, i) => ({
  ...t,
  initials: t.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase(),
  tone: AVATAR_TONES[i % AVATAR_TONES.length],
}));

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <StarIcon
          key={i}
          className={i < rating ? "text-amber-deep" : "text-line"}
        />
      ))}
    </div>
  );
}

export function Testimonials() {
  return (
    <section
      id="testimonials"
      className="scroll-mt-20 border-t border-line bg-sand/40 py-20 md:py-28"
    >
      <div className="container-content">
        <Reveal className="max-w-xl">
          <p className="eyebrow">Testimonials</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance">
            Loved by families across Canada
          </h2>
        </Reveal>

        <RevealGroup className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <RevealItem key={t.name} className="h-full">
              <figure className="flex h-full flex-col gap-4 rounded-2xl bg-ivory p-6 shadow-soft">
                <StarRating rating={t.rating} />
                <blockquote className="flex-1 text-pretty leading-relaxed text-muted">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold ${t.tone}`}
                  >
                    {t.initials}
                  </span>
                  <span className="font-display text-sm font-medium text-ink">
                    {t.name}
                  </span>
                </figcaption>
              </figure>
            </RevealItem>
          ))}
        </RevealGroup>
      </div>
    </section>
  );
}
