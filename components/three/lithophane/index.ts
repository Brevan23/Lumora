export { Lithophane, type LithophaneProps, type ColorMode, type PrintInput } from "./Lithophane";
export { LithophaneFrame } from "./LithophaneFrame";
export {
  computeHeightfield,
  gridSize,
  luminanceOf,
  type Heightfield,
  type HeightfieldOptions,
  type PixelSource,
} from "./heightfield";
export { buildPlateGeometry } from "./geometry";
export { createPlateMaterial, WARM_2700K } from "./material";
export { useImagePixels } from "./useImagePixels";
export { growAt } from "./sweep";
export { readValue, type Animatable } from "./animatable";
