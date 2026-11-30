"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatMoney } from "@/lib/format";
import { productPriceCents } from "@/lib/pricing";
import {
  COLOR_UPCHARGE_CENTS,
  DEFAULT_FRAME_COLOR,
  EXPRESS_SHIPPING_CENTS,
  PRODUCTION_DAYS,
  SHIPPING_BLURB,
  US_SHIPPING_CENTS,
} from "@/lib/constants";
import type { PrintType, ShipCountry } from "@/lib/types";
import { LockIcon, SpinnerIcon } from "@/components/site/icons";
import { useReducedMotionSafe } from "@/components/site/motion/useReducedMotionSafe";
import { useOrderFlow, ORDER_ERRORS } from "./useOrderFlow";
import { CreateStage, type StageApi, type StagePhase } from "./CreateStage";
import { CropDialog } from "./CropDialog";

const ENTER = [0.16, 1, 0.3, 1] as const;

/** A price whose changed characters roll; tabular figures so nothing shifts. */
function PriceRoll({ cents, reduce }: { cents: number; reduce: boolean }) {
  const text = formatMoney(cents);
  return (
    <span
      className="inline-flex overflow-hidden tabular-nums"
      aria-label={text}
    >
      {text.split("").map((ch, i) => (
        <span key={i} className="relative inline-block" aria-hidden>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch}
              className="inline-block"
              initial={reduce ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: "100%", opacity: 0 }}
              transition={{ duration: reduce ? 0.2 : 0.42, ease: ENTER }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

const FINISHES: { value: PrintType; label: string; line: string }[] = [
  {
    value: "standard",
    label: "Standard",
    line: "Warm white light, in monochrome.",
  },
  {
    value: "color",
    label: "Full colour",
    line: `Every colour of the photograph. +${formatMoney(COLOR_UPCHARGE_CENTS).replace(".00", "")}`,
  },
];

const SHIP_CHOICES: { value: ShipCountry; text: string; line: string }[] = [
  {
    value: "CA",
    text: "Canada",
    line: `Free standard shipping, or express for ${formatMoney(EXPRESS_SHIPPING_CENTS).replace(".00", "")}.`,
  },
  {
    value: "US",
    text: "United States",
    line: `Flat CA${formatMoney(US_SHIPPING_CENTS).replace(".00", "")} shipping. Prices are in Canadian dollars.`,
  },
];

const label =
  "text-[12px] font-medium uppercase tracking-[0.16em] text-[#fbf7f0]/45";

export function CreateExperience() {
  const flow = useOrderFlow();
  const reduce = useReducedMotionSafe();
  const stageApi = useRef<StageApi | null>(null);
  const orderRef = useRef<HTMLDivElement>(null);
  // Phones: a slim sticky bar with the price and the order button whenever the
  // main button is off screen (and a photo is ready).
  const [orderVisible, setOrderVisible] = useState(true);
  useEffect(() => {
    const el = orderRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setOrderVisible(e.intersectionRatio > 0.85),
      { threshold: [0, 0.85, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const [lightOn, setLightOn] = useState(true);
  const [compare, setCompare] = useState(false);
  // The Frame toggle is a real order option: "Plate only" sells the plate on
  // its own (frameColor "none") at the lower plate-only price.
  const frameOn = flow.frameColor !== "none";
  const setFrameOn = (on: boolean) => flow.setFrameColor(on ? DEFAULT_FRAME_COLOR : "none");
  const [phase, setPhase] = useState<StagePhase>("empty");

  const hasPhoto = flow.hasPhoto;
  const uploading = flow.stage === "uploading";
  const checkoutError =
    flow.error === ORDER_ERRORS.checkout ? flow.error : null;
  const stageError = flow.error && !checkoutError ? flow.error : null;
  const reading =
    flow.stage === "converting"
      ? "Preparing your photo"
      : flow.stage === "validating"
        ? "Reading your photo"
        : null;

  // A new photo starts dark; the evolve turns the light on.
  useEffect(() => {
    if (phase === "evolving") {
      setLightOn(true);
      setCompare(false);
    }
  }, [phase]);

  const pickFinish = (v: PrintType) => {
    flow.setPrintType(v);
    if (v === "color") setLightOn(true); // colour only shows under light
  };
  const toggleCompare = () => {
    setCompare((c) => {
      if (!c) setLightOn(true);
      return !c;
    });
  };

  // Locked while checkout opens: the request already carries the options, so a
  // late click (e.g. Frame -> Plate only) must not make the screen disagree with
  // what Stripe charges.
  const controlsDisabled = !hasPhoto || uploading;
  // Before a photo there is nothing to light: show the switch off and inactive.
  const lightShown = hasPhoto && lightOn;

  return (
    <section className="relative bg-[#0b0907] pb-20 pt-24 text-[#fbf7f0] md:pb-28 md:pt-32">
      <input
        ref={flow.inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => flow.handleFile(e.target.files?.[0] ?? undefined)}
      />

      <div className="mx-auto grid w-full max-w-[1320px] gap-x-12 px-4 md:grid-cols-[minmax(0,1fr)_380px] md:px-8 lg:gap-x-16">
        <div className="md:col-start-2 md:row-start-1">
          <span
            aria-hidden
            className="block h-px w-12 bg-gradient-to-r from-[#ebc07e] to-transparent"
          />
          <h1 className="mt-5 font-display text-[2.6rem] font-light leading-[1.02] tracking-[-0.025em] md:text-[3.4rem]">
            Create <em className="font-normal italic text-[#ebc07e]">yours</em>
          </h1>
          <p className="mt-3 max-w-sm text-[1.02rem] leading-relaxed text-[#fbf7f0]/60">
            Upload a photograph and see it as a plate before you order.
          </p>
        </div>

        {/* ---- Stage ---- */}
        <div className="relative mt-6 md:sticky md:top-[92px] md:z-20 md:col-start-1 md:row-span-2 md:row-start-1 md:mx-0 md:mt-0 md:self-start md:px-0 md:pb-0">
          <div>
            <div className="h-[55svh] min-h-[340px] md:h-[calc(100svh-150px)] md:max-h-[860px]">
              <CreateStage
                photo={flow.croppedUrl}
                landscape={flow.committedOrientation === "landscape"}
                lightOn={lightOn}
                colorMode={flow.printType === "color" ? "full" : "standard"}
                compare={compare && hasPhoto}
                frameOn={frameOn}
                reduced={reduce}
                reading={reading}
                error={stageError}
                onChoose={flow.chooseFile}
                onFile={flow.handleFile}
                onPhaseChange={setPhase}
                apiRef={stageApi}
              />
            </div>
            <div className="mt-2 flex min-h-[44px] items-center justify-between gap-4 text-[13px] text-[#fbf7f0]/50">
              <p>
                {hasPhoto
                  ? "Drag to turn the plate. A preview; the printed plate may differ slightly."
                  : "A preview of your plate appears here."}
              </p>
              {hasPhoto ? (
                <button
                  type="button"
                  onClick={() => stageApi.current?.resetView()}
                  className="min-h-[44px] shrink-0 rounded-full px-3 text-[#fbf7f0]/70 underline-offset-4 transition-colors hover:text-[#fbf7f0] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140]"
                >
                  Reset view
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* ---- Controls ---- */}
        <div className="mt-6 flex flex-col gap-8 md:col-start-2 md:row-start-2 md:mt-10">
          {/* Photo */}
          <div>
            <p className={label}>Photograph</p>
            {hasPhoto && flow.croppedUrl ? (
              <div className="mt-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={flow.croppedUrl}
                  alt="Your cropped photo"
                  className={`${flow.committedOrientation === "landscape" ? "aspect-[4/3] w-16" : "aspect-[3/4] w-12"} rounded-md object-cover ring-1 ring-[#fbf7f0]/10`}
                />
                <div className="flex flex-wrap gap-x-1">
                  <button
                    type="button"
                    onClick={flow.chooseFile}
                    className="min-h-[44px] rounded-full px-3 text-[15px] text-[#fbf7f0]/85 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140]"
                  >
                    Replace photo
                  </button>
                  <button
                    type="button"
                    onClick={flow.adjustCrop}
                    className="min-h-[44px] rounded-full px-3 text-[15px] text-[#fbf7f0]/85 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140]"
                  >
                    Adjust crop
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={flow.chooseFile}
                className="mt-3 inline-flex min-h-[48px] items-center rounded-full bg-[#e0a140] px-7 text-[15px] font-semibold text-[#16120e] transition-colors hover:bg-[#ebc07e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0907]"
              >
                Upload a photograph
              </button>
            )}
          </div>

          <fieldset
            disabled={controlsDisabled}
            className="flex flex-col gap-8 transition-opacity disabled:opacity-40"
          >
            {/* Light */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className={label}>Light</p>
                <p className="mt-1 text-[15px] text-[#fbf7f0]/80" aria-hidden>
                  {lightShown ? "Light on" : "Light off"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={lightShown}
                aria-label="Light"
                onClick={() => {
                  setLightOn((v) => !v);
                  if (lightOn) setCompare(false);
                }}
                className="group relative h-11 w-[76px] shrink-0 rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0907]"
              >
                <span
                  className={`absolute inset-0 rounded-full border transition-[background-color,border-color,box-shadow] duration-500 ${
                    lightShown
                      ? "border-[#ebc07e]/60 bg-[#e0a140]/25 shadow-[0_0_28px_-6px_rgba(224,161,64,0.7)]"
                      : "border-[#fbf7f0]/20 bg-[#fbf7f0]/[0.04]"
                  }`}
                />
                <motion.span
                  className={`relative block h-9 w-9 rounded-full transition-colors duration-500 ${
                    lightShown
                      ? "bg-[#fbe7c4] shadow-[0_0_18px_2px_rgba(251,231,196,0.6)]"
                      : "bg-[#fbf7f0]/55"
                  }`}
                  animate={{ x: lightShown ? 32 : 0 }}
                  transition={
                    reduce
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 520, damping: 34 }
                  }
                />
              </button>
            </div>

            {/* Finish */}
            <div>
              <p className={label} id="finish-label">
                Finish
              </p>
              <div
                role="radiogroup"
                aria-labelledby="finish-label"
                className="mt-3 grid gap-2.5"
              >
                {FINISHES.map((f) => {
                  const on = flow.printType === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => pickFinish(f.value)}
                      className={`flex min-h-[56px] items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition-[border-color,background-color] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] ${
                        on
                          ? "border-[#ebc07e]/60 bg-[#e0a140]/[0.08]"
                          : "border-[#fbf7f0]/12 hover:border-[#fbf7f0]/30"
                      }`}
                    >
                      <span>
                        <span className="block text-[15px] font-medium">
                          {f.label}
                        </span>
                        <span className="block text-[13px] text-[#fbf7f0]/55">
                          {f.line}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`h-4 w-4 shrink-0 rounded-full border transition-colors ${
                          on
                            ? "border-[#ebc07e] bg-[#ebc07e] shadow-[0_0_10px_rgba(235,192,126,0.7)]"
                            : "border-[#fbf7f0]/35"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              {hasPhoto ? (
                <button
                  type="button"
                  aria-pressed={compare}
                  onClick={toggleCompare}
                  className={`mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] ${
                    compare
                      ? "border-[#ebc07e]/60 text-[#fbf7f0]"
                      : "border-[#fbf7f0]/15 text-[#fbf7f0]/75 hover:border-[#fbf7f0]/35"
                  }`}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden
                  >
                    <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
                    <path d="M8 2.5v11" />
                  </svg>
                  Compare
                </button>
              ) : null}
            </div>

            {/* Frame */}
            <div>
              <p className={label} id="frame-label">
                Frame
              </p>
              <div
                role="radiogroup"
                aria-labelledby="frame-label"
                className="mt-3 inline-flex rounded-full border border-[#fbf7f0]/12 p-1"
              >
                {[
                  { on: true, text: `In frame, ${formatMoney(productPriceCents(flow.printType, DEFAULT_FRAME_COLOR)).replace(".00", "")}` },
                  { on: false, text: `Plate only, ${formatMoney(productPriceCents(flow.printType, "none")).replace(".00", "")}` },
                ].map((o) => (
                  <button
                    key={o.text}
                    type="button"
                    role="radio"
                    aria-checked={frameOn === o.on}
                    onClick={() => setFrameOn(o.on)}
                    className={`min-h-[40px] rounded-full px-5 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] ${
                      frameOn === o.on
                        ? "bg-[#fbf7f0] text-[#16120e]"
                        : "text-[#fbf7f0]/65 hover:text-[#fbf7f0]"
                    }`}
                  >
                    {o.text}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[13px] text-[#fbf7f0]/55">
                {frameOn
                  ? "Set in the backlit frame, ready to light up."
                  : "The printed plate on its own, without the frame or light. Hold it up to a window or lamp."}
              </p>
            </div>

            {/* Ship to: checkout only accepts addresses in the chosen country. */}
            <div>
              <p className={label} id="ship-label">
                Ship to
              </p>
              <div
                role="radiogroup"
                aria-labelledby="ship-label"
                className="mt-3 inline-flex rounded-full border border-[#fbf7f0]/12 p-1"
              >
                {SHIP_CHOICES.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={flow.shipCountry === o.value}
                    onClick={() => flow.setShipCountry(o.value)}
                    className={`min-h-[40px] rounded-full px-5 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] ${
                      flow.shipCountry === o.value
                        ? "bg-[#fbf7f0] text-[#16120e]"
                        : "text-[#fbf7f0]/65 hover:text-[#fbf7f0]"
                    }`}
                  >
                    {o.text}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[13px] text-[#fbf7f0]/55">
                {SHIP_CHOICES.find((o) => o.value === flow.shipCountry)?.line}
              </p>
            </div>
          </fieldset>

          {/* Order */}
          <div ref={orderRef} className="border-t border-[#fbf7f0]/10 pt-7">
            <button
              type="button"
              onClick={() => void flow.orderNow()}
              disabled={!hasPhoto || uploading}
              aria-busy={uploading}
              className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[#e0a140] px-7 text-[17px] font-semibold text-[#16120e] transition-[background-color,opacity,box-shadow] duration-300 hover:bg-[#ebc07e] hover:shadow-[0_8px_30px_-8px_rgba(224,161,64,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0907] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-[#e0a140] disabled:hover:shadow-none"
            >
              {uploading ? (
                <>
                  <SpinnerIcon width={20} height={20} /> Opening secure checkout
                </>
              ) : (
                <>
                  Continue to payment,{" "}
                  <PriceRoll cents={flow.totalCents} reduce={reduce} />
                </>
              )}
            </button>
            {checkoutError ? (
              <p
                role="alert"
                className="mt-3 text-center text-[14px] text-[#f3c9bd]"
              >
                {checkoutError}
              </p>
            ) : null}
            <p className="mt-4 flex items-center justify-center gap-2 text-[13px] text-[#fbf7f0]/50">
              <LockIcon width={14} height={14} className="shrink-0" /> Secure
              payment by Stripe. {SHIPPING_BLURB}.
            </p>
            <p className="mt-1.5 text-center text-[13px] text-[#fbf7f0]/40">
              Made in Canada. Ships within an estimated {PRODUCTION_DAYS}{" "}
              business days. Returns within 30 days.
            </p>
          </div>
        </div>
      </div>

      {/* Phone order bar (in flow at the end so it never covers the footer). */}
      <div
        aria-hidden={!hasPhoto || orderVisible}
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-[#fbf7f0]/10 bg-[#0b0907]/92 px-4 pt-3 backdrop-blur-md transition-transform duration-300 ease-out md:hidden ${
          hasPhoto && !orderVisible && !flow.modalOpen
            ? "translate-y-0"
            : "translate-y-full"
        }`}
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          tabIndex={hasPhoto && !orderVisible ? 0 : -1}
          onClick={() => void flow.orderNow()}
          disabled={!hasPhoto || uploading}
          aria-busy={uploading}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-[#e0a140] px-6 text-[16px] font-semibold text-[#16120e] disabled:opacity-60"
        >
          {uploading ? (
            <>
              <SpinnerIcon width={18} height={18} /> Opening secure checkout
            </>
          ) : (
            <>
              Continue to payment,{" "}
              <PriceRoll cents={flow.totalCents} reduce={reduce} />
            </>
          )}
        </button>
      </div>

      {flow.modalOpen ? <CropDialog flow={flow} reduce={reduce} /> : null}
    </section>
  );
}
