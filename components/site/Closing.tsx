import Link from "next/link";
import { LitImage } from "./LitImage";
import { Reveal } from "./motion/Reveal";
import { MotionButton } from "./motion/Interactive";

/**
 * The last quiet moment before the footer: one lit plate, a short line and the
 * page's only emphasised button below the hero.
 */
export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="relative pb-32 pt-16 md:pb-44 md:pt-24">
      <div className="container-content flex flex-col items-center text-center">
        <LitImage
          src="/images/showcase/lit.jpg"
          alt="A lit lithophane in its black frame on a console table, showing a group photograph in full colour"
          sizes="(max-width: 768px) 100vw, 720px"
          aspect="aspect-[16/9]"
          emphasis
          className="w-full max-w-3xl"
        />
        <Reveal className="mt-16 flex flex-col items-center md:mt-20">
          <span aria-hidden className="gold-rule mx-auto bg-gradient-to-r from-transparent via-amber-soft to-transparent" />
          <h2 id="closing-title" className="section-title mt-6">
            Yours, in <em className="accent">light.</em>
          </h2>
          <p className="mt-5 max-w-md leading-relaxed text-bone/70 text-pretty">
            Upload a photograph. We print it in relief, frame it and ship it across Canada.
          </p>
          <div className="mt-10">
            <MotionButton>
              <Link href="/create" className="btn-primary">
                Create yours
              </Link>
            </MotionButton>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
