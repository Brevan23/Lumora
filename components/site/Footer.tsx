import { BRAND, CONTACT_EMAIL, INSTAGRAM_URL } from "@/lib/constants";
import { BrandMark } from "./BrandMark";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative z-[1] border-t hairline text-bone">
      <div className="container-content flex flex-col gap-8 py-12 text-sm md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandMark size={28} decorative className="shrink-0" />
            <p className="font-display text-lg tracking-tight text-ivory">{BRAND}</p>
          </div>
          <p className="mt-2 text-bone/60">Photo lithophanes, made to order in Canada.</p>
        </div>
        <div className="flex flex-col gap-1 text-bone/70 md:items-end">
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="-my-2 inline-flex min-h-[44px] items-center transition-colors duration-150 hover:text-amber-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          >
            {CONTACT_EMAIL}
          </a>
          {INSTAGRAM_URL ? (
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center transition-colors duration-150 hover:text-amber-soft"
            >
              Instagram
            </a>
          ) : null}
          <p className="text-xs text-bone/55">© {year} {BRAND}</p>
        </div>
      </div>
    </footer>
  );
}
