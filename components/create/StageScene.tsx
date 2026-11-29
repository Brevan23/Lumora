"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { Lithophane, type ColorMode, type PrintInput } from "@/components/three/lithophane";
import { EVOLVE, evolvePose } from "./evolve";
import { stepSpin, type SpinState } from "./spin";

/**
 * The create-page WebGL scene: one plate on a dark stage. Everything that moves
 * every frame (spin, evolve, light, frame, compare split) is read from refs, so
 * React never re-renders during interaction. Client-only: load with
 * next/dynamic, ssr: false.
 */

export interface StageLive {
  spin: SpinState;
  /** Seconds since the current evolve started, or -1 when not evolving. */
  evolveT: number;
  /** Compare divider 0..1 across the plate. */
  split: number;
  /** Overlay element positioned over the plate's front face while comparing. */
  compareEl: HTMLElement | null;
  /** A new photo is being built: keep the stage dark until it is ready. */
  waiting: boolean;
}

export interface StageSceneProps {
  live: React.MutableRefObject<StageLive>;
  /** Cropped photo URL, or a blank plate image for the empty state. */
  image: string;
  /** Re-mounts the plate (and disposes the old one) when the photo changes. */
  imageKey: string;
  blank: boolean;
  /**
   * Real print maps for the photo (production maths). Null while they are being
   * computed; undefined to fall back to the photo-driven preview.
   */
  print?: PrintInput | null;
  /** Printed orientation; the plate's long side stays the same size. */
  landscape: boolean;
  lightOn: boolean;
  colorMode: ColorMode;
  compare: boolean;
  frameOn: boolean;
  mobile: boolean;
  reduced: boolean;
  /** Render frames at all (stage on screen and tab visible). */
  active: boolean;
  onPlateReady?: () => void;
  onEvolveDone?: () => void;
}

const FOV = 30;
const PLATE_LONG = 3.2;
const BG = "#0b0907";
const WARM = new THREE.Color().setRGB(1.0, 0.64, 0.32);
const NEUTRAL = new THREE.Color().setRGB(1.0, 0.88, 0.72);

const damp = (a: number, b: number, rate: number, dt: number) =>
  a + (b - a) * (1 - Math.exp(-rate * dt));

/** Signal-scaled dither (no seams where a glow quad adds nothing). */
const DITHER = /* glsl */ `
  vec3 dithered(vec3 c) {
    float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    float amount = smoothstep(0.0, 0.5 / 255.0, max(c.r, max(c.g, c.b)));
    return max(c + n * (1.5 / 255.0) * amount, 0.0);
  }
`;
const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** Shared, frame-rate-independent state the scene derives from the props. */
interface Derived {
  lit: number;
  grow: number;
  frame: number;
  compare: number;
  keyAz: number;
  yaw: number;
  lift: number;
  /** 0 = warm standard glow, 1 = neutral full-colour glow. */
  color: number;
}

function Rig({
  live,
  derived,
  plate,
  plateSize,
  keyLight,
  props,
}: {
  live: React.MutableRefObject<StageLive>;
  derived: React.MutableRefObject<Derived>;
  plate: React.RefObject<THREE.Group>;
  plateSize: React.MutableRefObject<{ w: number; h: number }>;
  keyLight: THREE.Vector3;
  props: React.MutableRefObject<StageSceneProps>;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  const corners = useMemo(
    () => [0, 1, 2, 3].map(() => new THREE.Vector3()),
    [],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const p = props.current;
    const L = live.current;
    const d = derived.current;
    const cam = state.camera as THREE.PerspectiveCamera;
    const { size } = state;

    // --- Evolve (the plate being made) ---------------------------------
    let evolveTurn = 0;
    if (L.evolveT >= 0) {
      L.evolveT += dt;
      const e = evolvePose(L.evolveT, p.reduced);
      d.grow = e.grow;
      evolveTurn = e.turn;
      d.lit = e.lit;
      d.keyAz = e.keyAz;
      if (e.done) {
        // Hand control to the customer, keeping the plate exactly where it is.
        L.spin = { ...L.spin, yaw: L.spin.yaw + evolveTurn, vYaw: 0, idle: 0 };
        evolveTurn = 0;
        L.evolveT = -1;
        p.onEvolveDone?.();
      }
    } else {
      d.grow = damp(d.grow, 1, 6, dt);
      d.lit = p.blank || L.waiting ? 0 : p.lightOn ? 1 : 0;
      d.keyAz = damp(d.keyAz, 0.6, 2, dt);
    }

    // --- Spin --------------------------------------------------------------
    if (p.compare) {
      // Comparing: hold the plate square to the viewer (nearest front).
      const front = Math.round(L.spin.yaw / (2 * Math.PI)) * 2 * Math.PI;
      L.spin = {
        ...L.spin,
        yaw: damp(L.spin.yaw, front, 7, dt),
        pitch: damp(L.spin.pitch, 0, 7, dt),
        vYaw: 0,
        vPitch: 0,
        idle: 0,
      };
    } else if (L.evolveT < 0) {
      L.spin = stepSpin(L.spin, dt, !p.reduced && !p.blank);
    }
    d.yaw = L.spin.yaw + evolveTurn;
    if (p.blank && !L.spin.dragging) {
      // Empty stage: a calm, nearly front-on sway instead of full turns.
      const t = state.clock.elapsedTime;
      d.yaw =
        L.spin.yaw + (p.reduced ? 0.12 : 0.22 * Math.sin(t * 0.35) + 0.08);
    }
    // The evolve always plays as a bare plate (so the light-on at the back is
    // never hidden); the frame closes in around it as it lands, like the hero.
    const evolvingBare = L.evolveT >= 0 && L.evolveT < EVOLVE.turnEnd - 0.45;
    const frameTarget = p.frameOn && !p.blank && !evolvingBare && !L.waiting ? 1 : 0;
    d.frame = damp(d.frame, frameTarget, p.reduced ? 7 : 4, dt);
    d.compare = p.compare ? 1 : 0;
    d.color = damp(
      d.color,
      p.compare ? 0.5 : p.colorMode === "full" ? 1 : 0,
      4,
      dt,
    );

    const g = plate.current;
    if (g) {
      g.rotation.set(L.spin.pitch, d.yaw, 0);
    }

    // --- Camera: fit the framed plate to the stage -----------------------
    const { w, h } = plateSize.current;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const aspect = size.width / size.height;
    const outerW = w + 0.4;
    const outerH = h + 0.4;
    // Empty stage: the blank plate sits smaller and higher, clear of the
    // invitation text below it.
    d.lift = damp(d.lift, p.blank ? 1 : 0, 4, dt);
    const fitH = outerH / (0.7 - 0.22 * d.lift) / (2 * tanH);
    const fitW = outerW / (0.78 - 0.22 * d.lift) / (2 * tanH * aspect);
    const dist = Math.max(fitH, fitW) * L.spin.zoom;
    cam.position.set(0, 0, dist);
    cam.lookAt(0, 0, 0);
    cam.setViewOffset(
      size.width,
      size.height,
      0,
      0.16 * size.height * d.lift,
      size.width,
      size.height,
    );
    cam.updateProjectionMatrix();

    keyLight
      .set(Math.sin(d.keyAz) * 0.85, 0.5, Math.cos(d.keyAz) * 0.7 + 0.15)
      .normalize();

    // --- Compare overlay: pin it over the plate's projected front face ----
    const el = L.compareEl;
    if (el && p.compare && g) {
      g.updateMatrixWorld();
      corners[0].set(-w / 2, h / 2, 0.11);
      corners[1].set(w / 2, h / 2, 0.11);
      corners[2].set(w / 2, -h / 2, 0.11);
      corners[3].set(-w / 2, -h / 2, 0.11);
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const c of corners) {
        v.copy(c).applyMatrix4(g.matrixWorld).project(cam);
        const sx = (v.x * 0.5 + 0.5) * size.width;
        const sy = (-v.y * 0.5 + 0.5) * size.height;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      el.style.left = `${minX}px`;
      el.style.top = `${minY}px`;
      el.style.width = `${maxX - minX}px`;
      el.style.height = `${maxY - minY}px`;
    }
  });
  return null;
}

/** Warm light spilling around the plate's edges; follows its silhouette as it turns. */
function EdgeGlow({
  derived,
  plateSize,
  strength,
}: {
  derived: React.MutableRefObject<Derived>;
  plateSize: React.MutableRefObject<{ w: number; h: number }>;
  strength: number;
}) {
  const pad = 1.6;
  const mesh = useRef<THREE.Mesh>(null);
  const camera = useThree((s) => s.camera);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: false,
        // Opaque pass (additive blending still applies), drawn first and never
        // depth-tested: the plate and frame always paint
        // over it. (Depth-tested, the camera-facing quad sat in front of the
        // far half of a turned plate and washed out the far frame rail.)
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uI: { value: 0 },
          uHalf: { value: new THREE.Vector2(1, 1) },
          uSize: { value: new THREE.Vector2(4, 4) },
          uColor: { value: WARM.clone() },
        },
        vertexShader: QUAD_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uI; uniform vec2 uHalf; uniform vec2 uSize; uniform vec3 uColor; varying vec2 vUv;
          ${DITHER}
          void main() {
            vec2 p = (vUv - 0.5) * uSize;
            vec2 q = abs(p) - uHalf;
            float d = max(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), 0.0);
            // Hugs the silhouette, then falls smoothly to exactly zero well
            // inside the quad (and inside the stage), so there is no edge.
            float f = 1.0 - smoothstep(0.0, 0.62, d);
            float a = f * f * (0.25 + 0.75 * exp(-d * 5.0));
            gl_FragColor = vec4(dithered(uColor * a * uI), 1.0);
          }
        `,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const { w, h } = plateSize.current;
    const d = derived.current;
    m.quaternion.copy(camera.quaternion);
    dir.copy(camera.position).normalize();
    m.position.copy(dir).multiplyScalar(-0.35);
    m.scale.set((w + pad * 2) / 4, (h + pad * 2) / 4, 1);
    // Projected silhouette of the plate (or light box) turned by yaw.
    const c = Math.abs(Math.cos(d.yaw));
    const sn = Math.abs(Math.sin(d.yaw));
    const border = 0.13 * d.frame;
    const depth = 0.12 + 0.34 * d.frame;
    material.uniforms.uSize.value.set(w + pad * 2, h + pad * 2);
    material.uniforms.uHalf.value.set((w / 2 + border) * c + (depth / 2) * sn, h / 2 + border);
    // In the frame, the closed light box hides the glow from behind.
    const facing = Math.max(Math.cos(d.yaw), 0);
    material.uniforms.uI.value =
      Math.min(d.lit, 1.3) *
      strength *
      (1 - 0.45 * d.frame) *
      (1 - d.frame * (1 - facing));
    material.uniforms.uColor.value.copy(WARM).lerp(NEUTRAL, d.color);
  });
  return (
    <mesh ref={mesh} material={material} renderOrder={-10}>
      <planeGeometry args={[4, 4]} />
    </mesh>
  );
}

/** A few warm motes in the light (kept off the plate itself). */
function Dust({
  derived,
  count,
}: {
  derived: React.MutableRefObject<Derived>;
  count: number;
}) {
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    let s = 4242;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 9;
      pos[i * 3 + 1] = (rand() - 0.5) * 7;
      pos[i * 3 + 2] = -3 + rand() * 4.2;
      seed[i] = rand();
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uLit: { value: 0 },
          uDpr: { value: 1 },
        },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime; uniform float uDpr; uniform float uLit;
          varying float vB;
          void main() {
            vec3 p = position;
            p.y = mod(p.y + 3.5 + uTime * (0.02 + aSeed * 0.035), 7.0) - 3.5;
            p.x += sin(uTime * 0.17 + aSeed * 6.283) * 0.2;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float beam = exp(-dot(p.xy, p.xy) * 0.14);
            vB = (0.3 + 0.7 * beam) * (0.3 + 1.3 * uLit * beam + 0.35 * uLit);
            vB *= 0.65 + 0.35 * sin(uTime * (0.7 + aSeed) + aSeed * 20.0);
            gl_PointSize = (1.1 + aSeed * 2.0) * uDpr * (9.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vB;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * smoothstep(0.5, 0.0, d) * vB * 0.6, 1.0);
          }
        `,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uLit.value = Math.min(derived.current.lit, 1.2);
    material.uniforms.uDpr.value = dpr;
  });
  return (
    <points geometry={geometry} material={material} frustumCulled={false} />
  );
}

/** Dev-only hook for leak checks: window.__createStageMemory(). */
function DevMemoryProbe() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as { __createStageMemory?: () => unknown };
    w.__createStageMemory = () => ({
      ...gl.info.memory,
      programs: gl.info.programs?.length,
    });
    return () => {
      delete w.__createStageMemory;
    };
  }, [gl]);
  return null;
}

function Scene(p: StageSceneProps) {
  const props = useRef(p);
  props.current = p;
  const plate = useRef<THREE.Group>(null);
  const keyLight = useMemo(() => new THREE.Vector3(-0.55, 0.62, 0.56), []);
  const derived = useRef<Derived>({
    lit: 0,
    grow: 1,
    frame: 0,
    compare: 0,
    keyAz: 0.6,
    yaw: 0,
    lift: 0,
    color: 0,
  });
  const plateSize = useRef({ w: PLATE_LONG * 0.75, h: PLATE_LONG });

  const lit = useMemo(() => ({ get: () => derived.current.lit }), []);
  const grow = useMemo(() => ({ get: () => derived.current.grow }), []);
  const frame = useMemo(() => ({ get: () => derived.current.frame }), []);
  const compare = useMemo(() => ({ get: () => derived.current.compare }), []);
  const split = useMemo(() => ({ get: () => p.live.current.split }), [p.live]);

  return (
    <>
      <color attach="background" args={[BG]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-4, 5, 6]} intensity={1.4} />
      <directionalLight position={[4, 5, -2]} intensity={0.9} color="#fff4e6" />
      <directionalLight position={[-3, 3, 3]} intensity={1.2} />
      {/* Top light: catches the frame's top bevel so it reads when unlit. */}
      <directionalLight position={[0, 6, 4]} intensity={0.8} />
      {/* Rim lights that trace the black frame's edges even when the plate is off. */}
      <directionalLight
        position={[-5, 2.5, -3]}
        intensity={1.1}
        color="#ffe9cc"
      />
      <directionalLight position={[0, -4, 3]} intensity={0.35} color="#ffd9a8" />
      <Rig
        live={p.live}
        derived={derived}
        plate={plate}
        plateSize={plateSize}
        keyLight={keyLight}
        props={props}
      />
      <EdgeGlow
        derived={derived}
        plateSize={plateSize}
        strength={p.mobile ? 0.42 : 0.26}
      />
      <Dust derived={derived} count={p.mobile ? 60 : 110} />
      <DevMemoryProbe />
      <group ref={plate}>
        <Lithophane
          key={p.imageKey}
          image={p.image}
          lit={lit}
          grow={grow}
          compare={compare}
          split={split}
          frame={frame}
          colorMode={p.colorMode}
          keyLight={keyLight}
          plateHeight={p.landscape ? PLATE_LONG * 0.75 : PLATE_LONG}
          resolution={p.mobile ? 180 : 300}
          border={p.blank ? 0 : 0.01}
          frameLightBox
          print={p.blank ? undefined : p.print}
          frameMotion={!p.reduced}
          response={7}
          position={[0, 0, -0.05]}
          onReady={({ width, height }) => {
            plateSize.current = { w: width, h: height };
            props.current.onPlateReady?.();
          }}
        />
      </group>
    </>
  );
}

export default function StageScene(props: StageSceneProps) {
  const bloom = !props.mobile;
  return (
    <Canvas
      flat
      frameloop={props.active ? "always" : "never"}
      dpr={props.mobile ? [1, 1.5] : [1, 1.75]}
      camera={{ fov: FOV, near: 0.1, far: 80, position: [0, 0, 10] }}
      gl={{
        antialias: !bloom,
        powerPreference: "high-performance",
        alpha: false,
      }}
      aria-hidden
    >
      <Scene {...props} />
      {bloom ? (
        <EffectComposer multisampling={4}>
          <Bloom
            mipmapBlur
            luminanceThreshold={1.0}
            luminanceSmoothing={0.1}
            intensity={0.4}
            radius={0.55}
          />
        </EffectComposer>
      ) : null}
    </Canvas>
  );
}
