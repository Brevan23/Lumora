import { TruckIcon, ShieldIcon, LeafIcon } from "./icons";

const ITEMS = [
  { label: "Free shipping in Canada", Icon: TruckIcon },
  { label: "Returns within 30 days", Icon: ShieldIcon },
  { label: "Made in Canada", Icon: LeafIcon },
] as const;

/**
 * Three quiet service facts on one line, split by thin vertical hairlines,
 * with small gold line icons. Stacks on narrow phones.
 */
export function TrustStrip({ className }: { className?: string }) {
  return (
    <ul
      className={`flex flex-col items-center gap-3 text-sm text-bone/70 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-0 ${className ?? ""}`}
    >
      {ITEMS.map(({ label, Icon }, i) => (
        <li
          key={label}
          className={`flex items-center gap-2.5 sm:px-6 md:px-8 ${i > 0 ? "sm:border-l hairline" : ""}`}
        >
          <Icon width={17} height={17} strokeWidth={1.3} className="text-amber-soft/90" />
          {label}
        </li>
      ))}
    </ul>
  );
}
