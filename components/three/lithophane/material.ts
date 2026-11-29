import * as THREE from "three";
import { GROW_GLSL } from "./sweep";

/**
 * The plate material. One shader, two looks:
 *
 * - Unlit: frosted white PLA. Key + fill light on the relief normals, a soft
 *   wrap term (light bleeds into translucent plastic), a sheen that rakes across
 *   the carving. Fine detail normals come from the full-resolution thickness, so
 *   the relief stays crisp up close even though the mesh grid is coarser.
 * - Lit: a backlight shines through. Standard: transmitted brightness follows
 *   Beer-Lambert, exp(-k * thickness^1.35), tinted a warm ~2700K. Full colour:
 *   with real print maps (uPrint), the colour is the production CMY+White optics'
 *   predicted appearance; without them, the photo's hue at standard brightness.
 *   The flat back transmits too, so from behind you see the picture mirrored.
 *
 * Thickness comes from the real print's standard thickness field when uPrint is
 * set (uMonoTex), otherwise from the photo's luminance.
 *
 * Output is HDR (thin areas exceed 1.0) so bloom can pick them up.
 */

/** Approximate linear-RGB colour of a 2700K lamp, normalised to G = 1. */
export const WARM_2700K = new THREE.Color().setRGB(1.0, 0.56, 0.24);

export interface PlateUniforms {
  [uniform: string]: THREE.IUniform;
  uPhoto: THREE.IUniform<THREE.Texture | null>;
  /** 1 / texture size, for detail normals. */
  uTexel: THREE.IUniform<THREE.Vector2>;
  uLit: THREE.IUniform<number>;
  uColor: THREE.IUniform<number>;
  uInvert: THREE.IUniform<number>;
  uAbsorb: THREE.IUniform<number>;
  uBacklight: THREE.IUniform<number>;
  /** Strength of the thickness-derived detail normals on the relief. */
  uDetail: THREE.IUniform<number>;
  uWarm: THREE.IUniform<THREE.Color>;
  uAlbedo: THREE.IUniform<THREE.Color>;
  /** World-space direction TO the key light. */
  uKeyDir: THREE.IUniform<THREE.Vector3>;
  uFillDir: THREE.IUniform<THREE.Vector3>;
  /** 0..1: how far the plate is recessed in a frame (darkens the rim). */
  uRecess: THREE.IUniform<number>;
  /** Flat border width in uv (x, y): full thickness, so it transmits little. */
  uRim: THREE.IUniform<THREE.Vector2>;
  /** Print sweep progress 0..1 (relief grows bottom to top). 1 = finished plate. */
  uGrow: THREE.IUniform<number>;
  /** Thickness of the flat plate the relief grows from. */
  uBaseZ: THREE.IUniform<number>;
  /** 1 = split compare: standard left of uSplit, full colour right of it. */
  uCompare: THREE.IUniform<number>;
  /** Compare divider position in uv.x (front view). */
  uSplit: THREE.IUniform<number>;
  /** 1 = drive the plate from the real print maps (uMonoTex / uColorTex). */
  uPrint: THREE.IUniform<number>;
  /** Standard print thickness, normalised 0 (thinnest) .. 1 (thickest). */
  uMonoTex: THREE.IUniform<THREE.Texture | null>;
  /** Production lit-appearance of the full-colour print (sRGB texture). */
  uColorTex: THREE.IUniform<THREE.Texture | null>;
  /** Backlight level applied to the full-colour print's predicted colour. */
  uFullGain: THREE.IUniform<number>;
  /** 0 = standard print surface, 1 = full-colour print surface (geometry morph). */
  uMorph: THREE.IUniform<number>;
}

const vertexShader = /* glsl */ `
  attribute float aFront;
  attribute float aHeight2;
  attribute vec3 aNormal2;
  uniform float uMorph;
  uniform float uGrow;
  uniform float uBaseZ;
  varying vec2 vUv;
  varying float vFace;
  varying float vGrow;
  varying vec3 vNormalW;
  varying vec3 vTanW;
  varying vec3 vBitW;
  varying vec3 vPosW;
  ${GROW_GLSL}

  void main() {
    vUv = uv;
    vFace = aFront;
    // Morph between the standard and full-colour print surfaces.
    vec3 pos = vec3(position.xy, mix(position.z, aHeight2, uMorph));
    vec3 nrm = normalize(mix(normal, aNormal2, uMorph));
    // Print sweep: everything above the base plate (relief and the top of the
    // walls) rises row by row from the bottom; the back stays put.
    float g = growAt(uv.y, uGrow, 0.18);
    vGrow = g;
    if (pos.z > uBaseZ * 0.5) {
      pos.z = uBaseZ + (pos.z - uBaseZ) * g;
      // Flatter relief, flatter normals (walls keep theirs).
      if (aFront > 0.5 && aFront < 1.5) nrm = normalize(vec3(nrm.xy * g, nrm.z));
    }
    mat3 m = mat3(modelMatrix);
    vNormalW = normalize(m * nrm);
    vTanW = normalize(m * vec3(1.0, 0.0, 0.0));
    vBitW = normalize(m * vec3(0.0, 1.0, 0.0));
    vec4 world = modelMatrix * vec4(pos, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uPhoto;
  uniform vec2 uTexel;
  uniform float uLit;
  uniform float uColor;
  uniform float uInvert;
  uniform float uAbsorb;
  uniform float uBacklight;
  uniform float uDetail;
  uniform vec3 uWarm;
  uniform vec3 uAlbedo;
  uniform vec3 uKeyDir;
  uniform vec3 uFillDir;
  uniform float uRecess;
  uniform vec2 uRim;
  uniform float uCompare;
  uniform float uSplit;
  uniform float uPrint;
  uniform sampler2D uMonoTex;
  uniform sampler2D uColorTex;
  uniform float uFullGain;

  varying vec2 vUv;
  varying float vFace;
  varying float vGrow;
  varying vec3 vNormalW;
  varying vec3 vTanW;
  varying vec3 vBitW;
  varying vec3 vPosW;

  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  // Thickness 0 (thin) .. 1 (thick) at a uv, matching the heightfield mapping.
  float thick(vec2 uv) {
    // The flat border rim is printed at full thickness.
    vec2 e = min(uv, 1.0 - uv);
    if (e.x < uRim.x || e.y < uRim.y) return 1.0;
    // Real print: the production thickness field (already contrast/gamma'd).
    if (uPrint > 0.5) return texture2D(uMonoTex, uv).r;
    float l = pow(clamp(luma(texture2D(uPhoto, uv).rgb), 0.0, 1.0), 1.0 / 2.2);
    return mix(l, 1.0 - l, uInvert);
  }

  void main() {
    float isRelief = 1.0 - step(0.5, abs(vFace - 1.0));  // 1 on the carved front
    float isImage = step(0.5, vFace);                      // front or flat back

    vec3 n = normalize(vNormalW);
    // Fine relief from the full-res thickness: thick areas stand proud.
    if (isRelief > 0.5 && uDetail > 0.0) {
      float dx = thick(vUv + vec2(uTexel.x, 0.0)) - thick(vUv - vec2(uTexel.x, 0.0));
      float dy = thick(vUv + vec2(0.0, uTexel.y)) - thick(vUv - vec2(0.0, uTexel.y));
      n = normalize(n - (vTanW * dx + vBitW * dy) * uDetail * vGrow);
    }
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(cameraPosition - vPosW);

    // --- Frosted plastic surface ------------------------------------------
    float ndl = dot(n, uKeyDir);
    float key = max(ndl, 0.0);
    float wrap = max((ndl + 0.45) / 1.45, 0.0);
    float fill = max(dot(n, uFillDir), 0.0);
    vec3 h = normalize(uKeyDir + v);
    float spec = pow(max(dot(n, h), 0.0), 40.0) * 0.22;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.12;
    vec3 surface = uAlbedo * (0.07 + 0.62 * key + 0.18 * wrap + 0.14 * fill)
                 + vec3(spec + rim);

    // --- Transmitted light ------------------------------------------------
    vec3 photo = texture2D(uPhoto, vUv).rgb;                  // linear
    float t = thick(vUv);                                      // 0 thin .. 1 thick
    float transmit = exp(-uAbsorb * pow(t, 1.35));             // 1 at thinnest

    // Compare: standard on the left of the divider, full colour on the right.
    float colorAmt = mix(uColor, step(uSplit, vUv.x), uCompare);

    // uLit can overshoot 1 for the switch-on flare; the surface fade clamps.
    float on = clamp(uLit, 0.0, 1.0);

    // Brightness comes from the plate's transmission alone, identical in both
    // finishes. Walls glow evenly: light leaks through the edges.
    float faceTransmit = mix(0.32, transmit, isImage);
    float hot = pow(faceTransmit, 2.6);

    // Standard: one warm 2700K-ish colour, monochrome.
    vec3 standardGlow = uWarm * faceTransmit + vec3(1.0, 0.86, 0.68) * hot * 0.5;

    // Full colour without print maps: only the HUE comes from the photo (colour /
    // luminance, so it never darkens the plate twice), at healthy saturation, lit
    // by a neutral white LED and exposure-matched to standard's brightness.
    float lp = luma(photo);
    vec3 hue = photo / max(lp, 1e-3);
    hue = mix(vec3(1.0), hue, smoothstep(0.015, 0.09, lp)); // near-black has no reliable hue
    hue = max(mix(vec3(1.0), hue, 1.18), 0.0);              // a touch more saturation
    hue /= max(luma(hue), 1e-3);                             // back to unit luminance
    hue = min(hue, vec3(2.6));
    vec3 neutral = vec3(1.0, 0.95, 0.88);                    // neutral-warm white backlight
    float exposure = luma(uWarm) * 1.12 / luma(neutral);
    vec3 fullGlow = hue * neutral * faceTransmit * exposure + neutral * hot * 0.5;
    if (uPrint > 0.5) {
      // Real print: the production CMY+White optics' predicted colour, lit by
      // the backlight. Walls leak a little neutral light.
      vec3 printed = texture2D(uColorTex, vUv).rgb;
      vec2 er = min(vUv, 1.0 - vUv);
      if (er.x < uRim.x || er.y < uRim.y) printed *= 0.12; // full-thickness rim
      fullGlow = mix(neutral * 0.32 * exposure, printed * uFullGain, isImage);
    }

    vec3 glow = mix(standardGlow, fullGlow, colorAmt) * uBacklight;
    // Keep a hint of the carving visible through the light (standard only for
    // the real colour print, whose own preview already includes its texture).
    float carve = mix(1.0, 0.78 + 0.36 * wrap, isRelief);
    glow *= mix(carve, 1.0, colorAmt * uPrint);

    // Recessed in a frame: the lip shades the outer few millimetres.
    vec2 e = min(vUv, 1.0 - vUv);
    float edge = smoothstep(0.0, 0.035, min(e.x - uRim.x, (e.y - uRim.y) * 0.75));
    glow *= mix(1.0, 0.35 + 0.65 * edge, uRecess * isImage);

    // Faint ambient transmission keeps the picture barely legible when unlit.
    vec3 ambientGlow = uWarm * transmit * 0.08 * isImage;

    // Lit, the frosted surface fades out; the real full-colour print is matched
    // to the production preview's exposure, so it keeps almost none of it.
    float surfaceFade = mix(0.9, 0.985, colorAmt * uPrint);
    vec3 color = surface * (1.0 - surfaceFade * on) + ambientGlow * (1.0 - on) + glow * uLit;

    // A hairline of light marks the compare divider.
    float line = (1.0 - smoothstep(0.0, 0.0035, abs(vUv.x - uSplit))) * uCompare * isImage;
    color += vec3(1.0, 0.9, 0.75) * line * (0.35 + 0.9 * on);

    // Dither so smooth gradients never band.
    float n2 = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    color += (n2 - 0.5) / 255.0;

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlateMaterial(): THREE.ShaderMaterial & { uniforms: PlateUniforms } {
  const uniforms: PlateUniforms = {
    uPhoto: { value: null },
    uTexel: { value: new THREE.Vector2(1 / 600, 1 / 800) },
    uLit: { value: 0 },
    uColor: { value: 0 },
    uInvert: { value: 1 },
    // ln(60): the thickest areas pass ~1.7% of the light of the thinnest.
    uAbsorb: { value: Math.log(60) },
    uBacklight: { value: 1.32 },
    uDetail: { value: 1.6 },
    uWarm: { value: WARM_2700K.clone() },
    uAlbedo: { value: new THREE.Color().setRGB(0.8, 0.79, 0.76) },
    uKeyDir: { value: new THREE.Vector3(-0.55, 0.62, 0.56).normalize() },
    uFillDir: { value: new THREE.Vector3(0.7, -0.2, 0.68).normalize() },
    uRecess: { value: 0 },
    uRim: { value: new THREE.Vector2(0, 0) },
    uGrow: { value: 1 },
    uBaseZ: { value: 0.014 },
    uCompare: { value: 0 },
    uSplit: { value: 0.5 },
    uPrint: { value: 0 },
    uMonoTex: { value: null },
    uColorTex: { value: null },
    // Production exposure: the white cap's brightest pixel displays at ~0.95;
    // with uBacklight (1.32) this lands the print a touch brighter than the
    // flat preview image, as a backlit object should read.
    uFullGain: { value: 0.76 },
    uMorph: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
  });
  return material as THREE.ShaderMaterial & { uniforms: PlateUniforms };
}
