"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree, type GroupProps } from "@react-three/fiber";
import { computeHeightfield, gridSize } from "./heightfield";
import { heightfieldFromPrint } from "./printField";
import { buildPlateGeometry } from "./geometry";
import { createPlateMaterial } from "./material";
import { useImagePixels } from "./useImagePixels";
import { LithophaneFrame } from "./LithophaneFrame";
import { readValue, type Animatable } from "./animatable";

export type ColorMode = "standard" | "full";

/**
 * Real print maps (from the production generator, see components/create/
 * printMaps.ts). When given, the plate's relief, its standard transmission and
 * its full-colour appearance all come from the print, not from the photo.
 */
export interface PrintInput {
  widthMm: number;
  heightMm: number;
  mono: { nx: number; ny: number; thicknessMm: Float32Array; minMm: number; maxMm: number };
  color: {
    nxv: number;
    nyv: number;
    litRgb: Uint8Array;
    surfaceMm: Float32Array;
    minMm: number;
    maxMm: number;
    /** Same optics at screen resolution; preferred for the colour texture. */
    hi?: { width: number; height: number; rgb: Uint8Array };
  };
}

export interface LithophaneProps extends Omit<GroupProps, "children"> {
  /** Photo URL or a loaded <img>. */
  image: string | HTMLImageElement;
  /**
   * Backlight, 0 (off) .. 1 (on). Changes ease from the current value. Pass a
   * number, or anything with `get()` (e.g. a framer-motion MotionValue) to drive
   * it every frame without re-rendering React.
   */
  lit?: Animatable;
  /** Warm monochrome glow, or the photo's own colours. Changes cross-fade. */
  colorMode?: ColorMode;
  /** Plate height in scene units. Width follows the photo's aspect. */
  plateHeight?: number;
  /** Grid samples on the long side. ~256 desktop, ~160 mobile. */
  resolution?: number;
  minThickness?: number;
  maxThickness?: number;
  invert?: boolean;
  /** Flat rim at max thickness, fraction of the shorter side. Default 0.025. */
  border?: number;
  /**
   * Black frame: omit/false for none, true for a settled frame, or 0..1 to
   * animate it in (0 = hidden behind the plate, 1 = settled around it).
   * Also accepts a `get()`-able value.
   */
  frame?: boolean | Animatable;
  /** Ease rate for lit / colour changes (per second). Higher = snappier. */
  response?: number;
  /**
   * Print sweep 0..1: the relief grows out of the flat plate, bottom to top.
   * Default 1 (finished plate). Read every frame, so pass a live value to animate.
   */
  grow?: Animatable;
  /** Split compare: 1 shows standard left / full colour right of `split`. */
  compare?: Animatable;
  /** Compare divider position across the plate, 0 (left) .. 1 (right). */
  split?: Animatable;
  /**
   * World-space direction to the key light. Pass a Vector3 you mutate (e.g. to
   * rake the light across the relief); it is read every frame.
   */
  keyLight?: THREE.Vector3;
  /** Frame as a closed light box (deeper body, back panel) for free spinning. */
  frameLightBox?: boolean;
  /** Frame flies in (depth + scale) when it settles; false = a plain fade. */
  frameMotion?: boolean;
  /**
   * Real print maps. `undefined` = classic photo-driven plate; `null` = a print
   * is coming, so wait for it before building.
   */
  print?: PrintInput | null;
  /** Fires once the photo is loaded and the plate is built. */
  onReady?: (info: { width: number; height: number }) => void;
}

const damp = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

/**
 * A physical lithophane plate built from any photo. Self-contained: it owns its
 * geometry, material and transitions, and asks for frames only while easing
 * (works with `frameloop="demand"`).
 */
export function Lithophane({
  image,
  lit = 0,
  colorMode = "standard",
  plateHeight = 3.2,
  resolution = 256,
  minThickness = 0.014,
  maxThickness = 0.11,
  invert = true,
  border = 0.025,
  frame = false,
  response = 5,
  keyLight,
  frameLightBox = false,
  frameMotion = true,
  grow = 1,
  compare = 0,
  split = 0.5,
  print,
  onReady,
  ...group
}: LithophaneProps) {
  const loaded = useImagePixels(image);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);

  const material = useMemo(() => createPlateMaterial(), []);
  useEffect(() => () => material.dispose(), [material]);

  const texture = useMemo(() => {
    if (!loaded) return null;
    const tex = new THREE.Texture(loaded.image);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }, [loaded, gl]);
  useEffect(() => () => texture?.dispose(), [texture]);

  const built = useMemo(() => {
    if (!loaded) return null;
    if (print === null) return null; // waiting for the print maps
    if (print) {
      // Geometry from the real print: standard surface + full-colour surface.
      const plateWidth = plateHeight * (print.widthMm / print.heightMm);
      const mmToScene = plateHeight / print.heightMm;
      const { cols, rows } = gridSize(print.widthMm, print.heightMm, resolution);
      const m = print.mono;
      const c = print.color;
      const hf = heightfieldFromPrint(m.thicknessMm, m.nx, m.ny, cols, rows, mmToScene, m.minMm, m.maxMm, border, m.maxMm);
      const hf2 = heightfieldFromPrint(c.surfaceMm, c.nxv, c.nyv, cols, rows, mmToScene, c.minMm, c.maxMm, border, m.maxMm);
      material.uniforms.uBaseZ.value = Math.min(m.minMm, c.minMm) * mmToScene;
      material.uniforms.uRim.value.set(hf.borderCells / (hf.cols - 1), hf.borderCells / (hf.rows - 1));
      return {
        geometry: buildPlateGeometry(hf, plateWidth, plateHeight, hf2),
        width: plateWidth,
        height: plateHeight,
      };
    }
    const { width: w, height: h } = loaded.pixels;
    const plateWidth = plateHeight * (w / h);
    const hf = computeHeightfield(loaded.pixels, {
      resolution,
      minThickness,
      maxThickness,
      invert,
      border,
    });
    material.uniforms.uBaseZ.value = minThickness;
    material.uniforms.uRim.value.set(hf.borderCells / (hf.cols - 1), hf.borderCells / (hf.rows - 1));
    return {
      geometry: buildPlateGeometry(hf, plateWidth, plateHeight),
      width: plateWidth,
      height: plateHeight,
    };
    // Geometry depends only on the print's surfaces, not on the colour texture
    // (which can sharpen later without rebuilding the mesh).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, print === null, print?.mono, print?.color.surfaceMm, material, plateHeight, resolution, minThickness, maxThickness, invert, border]);
  useEffect(() => () => built?.geometry.dispose(), [built]);

  useEffect(() => {
    material.uniforms.uPhoto.value = texture;
    if (loaded) {
      material.uniforms.uTexel.value.set(1 / loaded.image.naturalWidth, 1 / loaded.image.naturalHeight);
    }
    material.uniforms.uInvert.value = invert ? 1 : 0;
    invalidate();
  }, [material, texture, loaded, invert, invalidate]);

  const maxAniso = gl.capabilities.getMaxAnisotropy();
  /** Sharp sampling up close and at an angle: mipmaps + full anisotropy. */
  const crisp = (t: THREE.DataTexture) => {
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    return t;
  };

  // Standard print thickness (R), normalised.
  const mono = print?.mono;
  const monoTex = useMemo(() => {
    if (!mono) return null;
    const data = new Uint8Array(mono.nx * mono.ny);
    const span = mono.maxMm - mono.minMm || 1;
    for (let j = 0; j < mono.ny; j++) {
      // Data rows are top-first; texture rows are bottom-first (v = 0 at the bottom).
      const src = j * mono.nx;
      const dst = (mono.ny - 1 - j) * mono.nx;
      for (let i = 0; i < mono.nx; i++) {
        data[dst + i] = Math.round(((mono.thicknessMm[src + i] - mono.minMm) / span) * 255);
      }
    }
    const t = new THREE.DataTexture(data, mono.nx, mono.ny, THREE.RedFormat, THREE.UnsignedByteType);
    t.unpackAlignment = 1;
    return crisp(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mono]);
  useEffect(() => () => monoTex?.dispose(), [monoTex]);

  // Full-colour lit appearance: the screen-resolution version when available,
  // otherwise the 2/mm print-grid preview.
  const colorSrc = print?.color.hi
    ? { w: print.color.hi.width, h: print.color.hi.height, rgb: print.color.hi.rgb }
    : print
      ? { w: print.color.nxv, h: print.color.nyv, rgb: print.color.litRgb }
      : null;
  const colorTex = useMemo(() => {
    if (!colorSrc) return null;
    const { w, h, rgb } = colorSrc;
    const rgba = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const s3 = (j * w + i) * 3;
        const d4 = ((h - 1 - j) * w + i) * 4;
        rgba[d4] = rgb[s3];
        rgba[d4 + 1] = rgb[s3 + 1];
        rgba[d4 + 2] = rgb[s3 + 2];
        rgba[d4 + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.SRGBColorSpace;
    return crisp(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorSrc?.rgb]);
  useEffect(() => () => colorTex?.dispose(), [colorTex]);
  useEffect(() => {
    const ready = monoTex && colorTex;
    material.uniforms.uPrint.value = ready ? 1 : 0;
    // Detail normals step one print texel at a time.
    if (print) material.uniforms.uTexel.value.set(1 / print.mono.nx, 1 / print.mono.ny);
    material.uniforms.uMonoTex.value = ready ? monoTex : null;
    material.uniforms.uColorTex.value = ready ? colorTex : null;
    invalidate();
  }, [material, monoTex, colorTex, print, invalidate]);

  const readyFired = useRef(false);
  useEffect(() => {
    if (built && texture && !readyFired.current) {
      readyFired.current = true;
      onReady?.({ width: built.width, height: built.height });
    }
  }, [built, texture, onReady]);

  // Interruptible easing: always chase the latest target from the current value.
  const colorTarget = colorMode === "full" ? 1 : 0;
  useFrame((_, dt) => {
    const u = material.uniforms;
    const step = Math.min(dt, 0.1);
    if (keyLight) u.uKeyDir.value.copy(keyLight).normalize();
    u.uGrow.value = readValue(grow);
    u.uCompare.value = readValue(compare);
    u.uSplit.value = readValue(split);
    const litTarget = readValue(lit);
    u.uRecess.value = frame === false ? 0 : frame === true ? 1 : Math.min(1, Math.max(0, readValue(frame)));
    u.uLit.value = damp(u.uLit.value, litTarget, response, step);
    u.uColor.value = damp(u.uColor.value, colorTarget, response * 0.7, step);
    // The relief follows the finish: the full-colour print has its own surface.
    u.uMorph.value = u.uPrint.value > 0.5 ? u.uColor.value : 0;
    if (Math.abs(u.uLit.value - litTarget) > 1e-3 || Math.abs(u.uColor.value - colorTarget) > 1e-3) {
      invalidate();
    }
  });
  useEffect(() => invalidate(), [lit, colorTarget, invalidate]);

  if (!built) return null;


  return (
    <group {...group}>
      <mesh geometry={built.geometry} material={material} />
      {frame !== false ? (
        <LithophaneFrame
          width={built.width}
          height={built.height}
          settle={frame === true ? 1 : frame}
          lip={border * Math.min(built.width, built.height) + (frameLightBox ? 0.045 : 0.01)}
          lightBox={frameLightBox}
          motion={frameMotion}
          glow={material.uniforms.uLit}
        />
      ) : null}
    </group>
  );
}
