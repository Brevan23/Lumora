# Motion Notes

A premium, restrained motion layer built on Framer Motion. Every animation keys
off **one shared config** so the feel stays cohesive (that consistency is what
reads as "expensive"). It animates **transform/opacity only**, respects
**prefers-reduced-motion**, and **tones the heaviest scroll effects down on
mobile** (≤ 767px) so it stays at 60fps.

## Shared config — `lib/motion.ts`

The single place to re-tune the whole site.

- `EASE_OUT` / `EASE_IN_OUT` — easing curves used everywhere.
- `DURATION` — `{ fast, base, slow }`.
- `SPRING` — `scroll` (smooths scroll-linked values, weighted/buttery), `hover`
  (micro-interactions), `soft` (larger moves).
- `VIEWPORT` — whileInView settings: `once: true`, `margin: "-100px"`.

**Dial the whole site at once:** lower `SPRING.scroll.stiffness` for a floatier,
laggier feel or raise it for tighter tracking; raise `SPRING.hover.stiffness` for
snappier hovers.

## Components — `components/site/motion/`

| Component | What it does | Where it's used | Prop(s) to dial intensity |
|---|---|---|---|
| **`ScrollScaleImage`** | Scroll-driven scale — smallest at the viewport edges, peaks at centre; spring-smoothed. Optional edge `fade`. | Hero lithophane image | `scalePeak` / `scaleEdge` (default `1.04` / `0.94` — widen the gap for more zoom) |
| **`Parallax`** | Drifts a child on Y at a different rate than scroll, for depth. | Hero image (wraps the ScrollScaleImage) | `speed` (default `0.12` on the hero; `0`–`0.4` is the sane range) |
| **`Reveal` / `RevealGroup` / `RevealItem`** | Fade + rise on enter, once; the Group/Item pair staggers. | All section headings, How-it-works, Gallery, Upload & FAQ headings, Footer, success page | `y` (rise distance), `delay`; group cadence in `groupVariants` (`staggerChildren`) |
| **`MotionCard`** | Spring lift on hover + slight press on tap (transform only). Decorative, so it stays out of the tab order (`tabIndex` defaults to `-1`, overriding the `tabindex="0"` framer injects for `whileTap`). | Gallery tiles | `lift` (hover rise in px; default `6`, gallery uses `4`); `tabIndex` |
| **`MotionButton`** | Spring lift + tap press; wrap a `<button>`/`<a>` (it keeps its own colour/glow). | Hero CTAs, header CTA, "Order now" | hover values in `Interactive.tsx` (`y: -2, scale: 1.025`) |
| **`PinnedScrollSection`** | Tall sticky section; render-prop receives `scrollYProgress`. The "image transforms as you scroll" showcase. | **Built, not placed yet** (see below) | `heightVh` (taller = the transform unfolds more slowly) |
| `useScrollMotion()` | Gates scroll-linked effects: off for reduced-motion or screens `< 768px`. | ScrollScaleImage, Parallax | change the `768px` breakpoint |
| `useCanHover()` | Reports whether the device has a real hovering pointer (`(hover: hover) and (pointer: fine)`). Lets a hover-driven effect swap to a scroll-driven one on touch. | LithophaneTile | — |

### Section that owns its own motion — `components/site/Showcase.tsx`

**`Showcase`** ("The reveal") cross-fades the *unlit* plate into the *lit* one as
the section scrolls in, so the product appears to switch on. Opacity only — the
two images are stacked and never move. Scroll-linked on desktop (`useScroll`
with offset `["start 85%", "center 50%"]`, smoothed by `SPRING.scroll`), gated by
`useScrollMotion()`; on mobile it falls back to a one-shot
`whileInView` fade (`once: true`), and under prefers-reduced-motion it renders
lit and static. The amber halo behind the stage rides the same value, so the
whole block warms up with it.

### Section that owns its own motion — `components/site/LithophaneTile.tsx`

**`LithophaneTile`** (the Gallery plates) is the same switch-on idea as `Showcase`,
but driven by the pointer instead of the scrollbar. Each tile rests **dim** — the
lit photo held at `opacity: 0.55` over its white relief, so the picture still reads
at tile size — and comes up to full strength on **hover / keyboard focus / tap**.
One `motion.div` "switch" owns the `dim`/`lit` variant labels and framer propagates
them to the children that declare `variants`; the two layers rest differently
(`plateFade` `0.55 → 1`, `haloFade` `0 → 1`). Touch devices have no hover to give,
so when `useCanHover()` is false the switch uses `whileInView` (`once: true`,
`amount: 0.6`) with an `(i % 3) * 0.12s` delay, lighting the row up in sequence as it
scrolls in; that stagger is skipped on pointer devices so a hover answers instantly.
The amber bloom is a blurred `bg-amber/45` layer behind the card (`-z-10`) riding the
same variant — **not** the static `shadow-glow` and never an animated box-shadow.
Opacity only; under prefers-reduced-motion the crossfade is instant (`duration: 0`).

## Quality / performance guardrails (all enforced)

- **Transform + opacity only** — nothing animates width/height/top/shadow/layout.
- **prefers-reduced-motion** — `Reveal`/`MotionCard`/`MotionButton` no-op; `ScrollScaleImage`/`Parallax` render fully static.
- **Mobile (< 768px)** — scroll-scale + parallax are disabled (static) via `useScrollMotion()`.
- **`viewport once: true`** — reveals fire a single time, not on every pass.
- Verified at **390px and 1440px**, build + typecheck + lint clean, and the full upload → crop → checkout flow still reaches Stripe with **zero console errors**.

## PinnedScrollSection — ready to drop in

I built it but didn't place it: there's no natural spot on the current page without
adding a new showcase section, which is a content/creative call for you. Example:

```tsx
"use client";
import { useScroll, useSpring, useTransform, motion } from "framer-motion";
import { PinnedScrollSection } from "@/components/site/motion/PinnedScrollSection";
import { SPRING } from "@/lib/motion";

<PinnedScrollSection heightVh={250} className="bg-espresso">
  {(progress) => {
    const scale = useSpring(useTransform(progress, [0, 1], [0.85, 1.1]), SPRING.scroll);
    return (
      <motion.div style={{ scale }} className="overflow-hidden rounded-[1.5rem]">
        {/* a hero lithophane image that grows as the section is scrolled through */}
      </motion.div>
    );
  }}
</PinnedScrollSection>
```

## Stack note

Built and verified on **Next.js 14.2.35** (your production stack). The local
`package.json` had drifted to **Next 16.2.9** (uncommitted); I reverted it because
Next 16 breaks the existing admin code (it makes `cookies()` async) and isn't what
production runs. If you want to move to Next 16 later, that's a separate, deliberate
migration.
