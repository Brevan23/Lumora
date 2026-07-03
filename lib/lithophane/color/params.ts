// Color (CMY + White) lithophane parameters — physically-grounded subtractive
// design (see optics.ts). The colour is SANDWICHED between two white layers:
//
//   [LED] ── flat white base ── Cyan ── Magenta ── Yellow ── white cap ── [viewer]
//
// The fine per-pixel C/M/Y stack carries BOTH hue and brightness (dark pixel =
// thick colorant = little light; bright pixel = ~no colorant = white shows
// through). The white base evens the backlight; the thin CONSTANT white cap
// diffuses/blends the colours and reads near-white when unlit — like the
// reference tool. Both whites are thin + constant, so they blend WITHOUT the
// wash-out the old thick VARIABLE relief caused. Printed on a Bambu AMS
// (4 filaments: W/C/M/Y). Deterministic: same image + params → same output.

export type ColorOrientation = "portrait" | "landscape";

export interface FilamentSpec {
  /** Slot label shown to the user and written into the 3MF. */
  name: string;
  /** RGB display colour for the slicer (hex, no alpha). */
  hex: string;
}

export interface ColorLithophaneParams {
  /** Plate width, mm. */
  widthMm: number;
  /** Plate height, mm. */
  heightMm: number;
  /**
   * Colour grid resolution (samples/mm). The C/M/Y stack carries hue AND
   * luminance, so this is the DETAIL knob. ~2/mm reads sharp; higher = larger
   * files. Dithering hides layer steps, so this need not be huge.
   */
  colorSamplesPerMm: number;
  /** Printed layer height, mm — the thickness quantisation grid; match the slice setting. */
  layerHeightMm: number;
  /**
   * Flat white diffuser base thickness, mm (LED side). Constant + thin: evens
   * the backlight without scattering colour away. Thin so highlights stay bright.
   */
  whiteBaseMm: number;
  /**
   * White cap thickness, mm (viewer side). CONSTANT (conformal over the colour),
   * NOT a variable relief. Diffuses/blends adjacent colours and reads near-white
   * when unlit. Bigger = whiter-when-off + more blend, but more wash — keep thin.
   */
  whiteCapMm: number;
  /** Max colorant thickness per channel, mm (the darkest a channel can get). */
  maxColorMmPerChannel: number;
  /**
   * Colorant optical density per mm (base-10). Calibration knob: higher = more
   * saturated / less colorant needed. Shared by geometry AND preview (optics.ts).
   */
  kColor: number;
  /** White brightness attenuation per mm (base-10) — preview/exposure only. */
  kWhite: number;
  /** White scatter → desaturation per mm (base-10) — preview only. */
  kScatter: number;
  /** Transmittance floor; a finite colorant stack can't reach true black. */
  tMinTransmit: number;
  /** Extra chroma boost before the colour maths (1 = none; >1 = punchier). */
  saturation: number;
  /** Floyd–Steinberg dither the per-channel layer counts (removes banding). */
  dither: boolean;
  /** Mirror left↔right (flip on the first test print if the result is reversed). */
  mirror: boolean;
}

export const DEFAULT_COLOR_PARAMS: ColorLithophaneParams = {
  widthMm: 144,
  heightMm: 108,
  colorSamplesPerMm: 2,
  layerHeightMm: 0.1,
  // ~0.7mm total constant white (0.4 base + 0.3 cap): blends nicely while
  // staying saturated. Both are whole-layer multiples (4 + 3 layers) so every
  // surface lands on the 0.1mm slice grid.
  whiteBaseMm: 0.4,
  whiteCapMm: 0.3,
  maxColorMmPerChannel: 1.3,
  // Calibration defaults — tuned to look right out of the box; refine to the real
  // filaments + LED with a printed swatch later.
  kColor: 1.5,
  kWhite: 0.5,
  kScatter: 0.34,
  tMinTransmit: 0.045,
  saturation: 1.15,
  dither: true,
  mirror: false,
};

/** Frame-sized dimensions per orientation (the 144 × 108 mm Bambu frame). */
export const COLOR_DIMS: Record<
  ColorOrientation,
  { widthMm: number; heightMm: number }
> = {
  portrait: { widthMm: 108, heightMm: 144 },
  landscape: { widthMm: 144, heightMm: 108 },
};

/**
 * Filament stack: white (base + cap) sandwiching Cyan/Magenta/Yellow. Display
 * colours are plausible translucent CMYW values — adjust to the actual spools
 * (only affects the slicer tint).
 */
export const FILAMENTS: {
  white: FilamentSpec;
  cyan: FilamentSpec;
  magenta: FilamentSpec;
  yellow: FilamentSpec;
} = {
  white: { name: "Warm White", hex: "#F5F2E8" },
  cyan: { name: "Cyan", hex: "#00AEEF" },
  magenta: { name: "Magenta", hex: "#EC008C" },
  yellow: { name: "Yellow", hex: "#FFF200" },
};
