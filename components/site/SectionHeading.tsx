import type { ReactNode } from "react";
import { Reveal } from "./motion/Reveal";

/**
 * Section heading in the hero's voice: the short gold rule, then the light
 * serif headline. Put at most one accent word in `<em className="accent">`.
 */
export function SectionHeading({
  children,
  id,
  className,
}: {
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <Reveal className={className}>
      <span aria-hidden className="gold-rule" />
      <h2 id={id} className="section-title mt-6">
        {children}
      </h2>
    </Reveal>
  );
}
