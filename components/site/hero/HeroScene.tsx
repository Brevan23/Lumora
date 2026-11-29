"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { Lithophane } from "@/components/three/lithophane";
import { poseAt, type HeroPose } from "./timeline";

export interface HeroSceneProps {
  /** Photo for the plate. */
  image: string;
  /** Scroll progress source, 0..1 (anything with get(), e.g. a MotionValue). */
  progress: { get(): number };
  /** Render frames at all (false while the hero is offscreen). */
  active: boolean;
  /** Phone-sized layout: coarser grid, lower dpr, no bloom. */
  mobile: boolean;
  /** prefers-reduced-motion: no scroll-scrubbed motion, just a lit plate. */
  reduced: boolean;
  /** Camera follows the mouse by a few degrees (desktop pointers only). */
  pointerParallax: boolean;
  onReady?: () => void;
}

const FOV = 30;
const PLATE_H = 3.2;
const BG = "#0b0907";
const WARM = new THREE.Color().setRGB(1.0, 0.62, 0.32);

const damp = (a: number, b: number, rate: number, dt: number) =>
  a + (b - a) * (1 - Math.exp(-rate * dt));

/**
 * Glow quads dither their own light so gradients never band. The noise is
 * scaled by the glow itself: where a quad adds nothing it adds no noise either,
 * otherwise the quad's outline shows up as a faint seam in the flat background.
 */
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

/** Pose to use when motion is reduced: lit, framed, front-facing, still. */
const REDUCED_POSE: HeroPose = {
  ...poseAt(0),
  lit: 1,
  frame: 1,
  yaw: 0,
  idle: 0,
  dust: 0.5,
};

/**
 * Drives camera + plate from scroll each frame. Owns the "live pose" that the
 * plate, halos and dust read, so React never re-renders during scroll.
 */
function Rig({
  progress,
  reduced,
  pointerParallax,
  pose,
  plate,
  aspect,
  keyLight,
}: {
  progress: { get(): number };
  reduced: boolean;
  pointerParallax: boolean;
  pose: React.MutableRefObject<HeroPose>;
  plate: React.RefObject<THREE.Group>;
  aspect: React.MutableRefObject<number>;
  keyLight: THREE.Vector3;
}) {
  const smoothed = useRef(reduced ? 0 : progress.get());
  const target = useMemo(() => new THREE.Vector3(), []);
  // Pointer position (-1..1), raw and smoothed, for a few degrees of parallax.
  const pointer = useRef({ x: 0, y: 0, sx: 0, sy: 0 });

  useEffect(() => {
    if (!pointerParallax) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [pointerParallax]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const { camera, size, clock } = state;
    const cam = camera as THREE.PerspectiveCamera;

    // Lerp toward the scroll target: wheel steps glide instead of jumping.
    smoothed.current = damp(smoothed.current, progress.get(), 4.5, dt);
    pose.current = reduced ? REDUCED_POSE : poseAt(smoothed.current);
    const p = pose.current;

    // Fit the framed plate to the viewport.
    const viewAspect = size.width / size.height;
    const portrait = viewAspect < 0.85;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const outerH = PLATE_H + 0.34;
    const outerW = PLATE_H * aspect.current + 0.34;
    const fitH = outerH / (portrait ? 0.5 : 0.7) / (2 * tanH);
    const fitW = outerW / (portrait ? 0.72 : 0.42) / (2 * tanH * viewAspect);
    const distance = Math.max(fitH, fitW) * p.zoom;

    const ptr = pointer.current;
    ptr.sx = damp(ptr.sx, pointerParallax ? ptr.x : 0, 3, dt);
    ptr.sy = damp(ptr.sy, pointerParallax ? ptr.y : 0, 3, dt);

    const az = ptr.sx * 0.05;
    const el = -ptr.sy * 0.035;
    cam.position.set(
      Math.sin(az) * Math.cos(el) * distance,
      Math.sin(el) * distance,
      Math.cos(az) * Math.cos(el) * distance,
    );
    cam.lookAt(target);

    // Slide the plate beside the copy by shifting the view window (keeps the
    // camera centred on the plate). Desktop: plate right. Portrait: plate up.
    const shiftX = portrait ? 0 : -0.24 * size.width;
    const shiftY = portrait ? 0.17 * size.height : 0;
    cam.setViewOffset(size.width, size.height, shiftX, shiftY, size.width, size.height);
    cam.updateProjectionMatrix();

    // Raking key light: sweeps across the relief while the plate turns.
    keyLight.set(Math.sin(p.keyAz) * 0.85, 0.5, Math.cos(p.keyAz) * 0.7 + 0.15).normalize();

    // The plate turns about its own vertical axis; idle drift only at rest.
    const g = plate.current;
    if (g) {
      const t = clock.elapsedTime;
      g.rotation.y = p.yaw + Math.sin(t * 0.38) * 0.12 * p.idle;
      g.rotation.x = Math.sin(t * 0.29) * 0.04 * p.idle;
      g.position.y = Math.sin(t * 0.62) * 0.05 * p.idle;
    }
  });
  return null;
}

/** Soft warm light pooling behind the plate. A camera-facing billboard. */
function Halo({ pose }: { pose: React.MutableRefObject<HeroPose> }) {
  const mesh = useRef<THREE.Mesh>(null);
  const camera = useThree((s) => s.camera);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uI: { value: 0 }, uColor: { value: WARM } },
        vertexShader: QUAD_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uI; uniform vec3 uColor; varying vec2 vUv;
          ${DITHER}
          void main() {
            vec2 d = (vUv - 0.5) * vec2(1.0, 1.15);
            float r2 = dot(d, d);
            float a = exp(-r2 * 14.0) * 0.7 + exp(-r2 * 40.0) * 0.5;
            // Fade to exactly zero before the quad's edge: no hard seams.
            a *= 1.0 - smoothstep(0.12, 0.5, length(vUv - 0.5));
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
    m.quaternion.copy(camera.quaternion);
    dir.copy(camera.position).normalize();
    m.position.copy(dir).multiplyScalar(-1.4);
    material.uniforms.uI.value = 0.012 + Math.min(pose.current.lit, 1.3) * 0.055;
  });

  return (
    <mesh ref={mesh} material={material}>
      <planeGeometry args={[10, 10]} />
    </mesh>
  );
}

/**
 * Light spilling around the plate's edges: a rounded-rectangle falloff behind
 * the plate that faces the camera and narrows as the plate turns edge-on, so it
 * hugs the silhouette instead of tinting the room. Stands in for bloom on phones.
 */
function EdgeHalo({
  pose,
  width,
  height,
  strength,
}: {
  pose: React.MutableRefObject<HeroPose>;
  width: number;
  height: number;
  strength: number;
}) {
  const pad = 1.6;
  const mesh = useRef<THREE.Mesh>(null);
  const camera = useThree((s) => s.camera);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uI: { value: 0 },
          uHalf: { value: new THREE.Vector2(width / 2, height / 2) },
          uSize: { value: new THREE.Vector2(width + pad * 2, height + pad * 2) },
        },
        vertexShader: QUAD_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uI; uniform vec2 uHalf; uniform vec2 uSize; varying vec2 vUv;
          ${DITHER}
          void main() {
            vec2 p = (vUv - 0.5) * uSize;
            vec2 q = abs(p) - uHalf;
            float d = max(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), 0.0);
            float a = exp(-d * 6.0) * 0.9 + exp(-d * 2.4) * 0.12;
            vec2 m = 0.5 - abs(vUv - 0.5);
            a *= smoothstep(0.0, 0.12, min(m.x, m.y));
            gl_FragColor = vec4(dithered(vec3(1.0, 0.64, 0.32) * a * uI), 1.0);
          }
        `,
      }),
    [width, height],
  );
  useEffect(() => () => material.dispose(), [material]);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const p = pose.current;
    const m = mesh.current;
    if (!m) return;
    m.quaternion.copy(camera.quaternion);
    dir.copy(camera.position).normalize();
    // Behind the plate from wherever the camera is.
    m.position.copy(dir).multiplyScalar(-0.35);
    // Projected half-width of a plate turned by yaw (plus its thickness).
    const c = Math.abs(Math.cos(p.yaw));
    material.uniforms.uHalf.value.set((width / 2) * c + 0.07 * (1 - c), height / 2);
    material.uniforms.uI.value = p.lit * strength * (1 - 0.45 * p.frame);
  });
  return (
    <mesh ref={mesh} material={material}>
      <planeGeometry args={[width + pad * 2, height + pad * 2]} />
    </mesh>
  );
}

/** A soft warm wash on the "floor" beneath the plate when the light comes on. */
function FloorWash({ pose }: { pose: React.MutableRefObject<HeroPose> }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uI: { value: 0 } },
        vertexShader: QUAD_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uI; varying vec2 vUv;
          ${DITHER}
          void main() {
            vec2 d = (vUv - vec2(0.5, 0.6)) * vec2(1.5, 2.2);
            float a = exp(-dot(d, d) * 2.0);
            a *= 1.0 - smoothstep(0.3, 0.5, length(vUv - 0.5));
            gl_FragColor = vec4(dithered(vec3(1.0, 0.6, 0.3) * a * uI), 1.0);
          }
        `,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const p = pose.current;
    material.uniforms.uI.value = Math.min(p.lit, 1.2) * 0.045 * (1 - 0.5 * p.frame);
  });
  return (
    <mesh
      material={material}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -PLATE_H / 2 - 0.5, 0.2]}
    >
      <planeGeometry args={[10, 6]} />
    </mesh>
  );
}

/**
 * Warm dust with depth: a field behind and around the plate plus a few large,
 * soft out-of-focus motes close to the camera. All of it catches the light
 * when the plate switches on.
 */
function Dust({ pose, count }: { pose: React.MutableRefObject<HeroPose>; count: number }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    // Deterministic scatter so reloads look the same.
    let s = 1337;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const near = i % 12 === 0; // ~1 in 12 motes floats close to the camera
      // Near motes keep to the periphery so they never sit over the photograph.
      const side = rand() < 0.5 ? -1 : 1;
      pos[i * 3] = near ? side * (1.9 + rand() * 1.6) : (rand() - 0.5) * 10;
      pos[i * 3 + 1] = (rand() - 0.5) * (near ? 4 : 7);
      pos[i * 3 + 2] = near ? 2.2 + rand() * 3.0 : -3 + rand() * 4.5;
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
          uOpacity: { value: 0 },
          uLit: { value: 0 },
          uDpr: { value: 1 },
          uColor: { value: new THREE.Color().setRGB(1.0, 0.72, 0.42) },
        },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime; uniform float uDpr; uniform float uLit;
          varying float vBright;
          varying float vBlur;
          void main() {
            vec3 p = position;
            p.y = mod(p.y + 3.5 + uTime * (0.02 + aSeed * 0.035), 7.0) - 3.5;
            p.x += sin(uTime * 0.17 + aSeed * 6.283) * 0.2;
            p.z += cos(uTime * 0.13 + aSeed * 4.0) * 0.12;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            // Near motes are out of focus: bigger, softer, dimmer.
            vBlur = smoothstep(1.6, 3.5, p.z);
            // Belt and braces: fade any near mote that drifts over the lit plate.
            float overPlate = (1.0 - smoothstep(1.3, 1.9, abs(p.x))) * (1.0 - smoothstep(1.7, 2.3, abs(p.y)));
            float keepClear = 1.0 - vBlur * overPlate * clamp(uLit, 0.0, 1.0);
            // Motes catch the light near the plate's beam.
            float beam = exp(-dot(p.xy, p.xy) * 0.14);
            vBright = (0.3 + 0.7 * beam) * (0.35 + 1.4 * uLit * beam + 0.4 * uLit);
            vBright *= 0.65 + 0.35 * sin(uTime * (0.7 + aSeed) + aSeed * 20.0);
            vBright *= keepClear;
            float size = mix(1.1 + aSeed * 2.0, 10.0 + aSeed * 14.0, vBlur);
            gl_PointSize = size * uDpr * (9.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity; uniform vec3 uColor;
          varying float vBright;
          varying float vBlur;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            // Sharp specks in focus; soft discs (bokeh) up close.
            float sharp = smoothstep(0.5, 0.0, d);
            // Out-of-focus motes: a gaussian falloff, no hard rim.
            float soft = exp(-d * d * 18.0) * (1.0 - smoothstep(0.4, 0.5, d));
            float a = mix(sharp, soft * 0.07, vBlur);
            gl_FragColor = vec4(uColor * a * vBright * uOpacity * 1.5, 1.0);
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
    const p = pose.current;
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uOpacity.value = p.dust;
    material.uniforms.uLit.value = Math.min(p.lit, 1.2);
    material.uniforms.uDpr.value = dpr;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

function Scene({
  image,
  progress,
  mobile,
  reduced,
  pointerParallax,
  onReady,
}: Omit<HeroSceneProps, "active">) {
  const pose = useRef<HeroPose>(reduced ? REDUCED_POSE : poseAt(progress.get()));
  const plate = useRef<THREE.Group>(null);
  const keyLight = useMemo(() => new THREE.Vector3(-0.55, 0.62, 0.56), []);
  // Plate aspect is known once the photo loads; start from the hero photo's.
  const aspect = useRef(3 / 4);

  const lit = useMemo(() => ({ get: () => pose.current.lit }), []);
  const frame = useMemo(() => ({ get: () => pose.current.frame }), []);

  return (
    <>
      <color attach="background" args={[BG]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-4, 5, 6]} intensity={1.4} />
      <directionalLight position={[3, -1, 4]} intensity={0.35} />
      {/* Rim from above-right-behind: draws the frame's specular edges. */}
      <directionalLight position={[4, 5, -2]} intensity={2.2} color="#fff4e6" />
      <directionalLight position={[-3, 3, 3]} intensity={1.2} color="#ffffff" />

      <Rig
        progress={progress}
        reduced={reduced}
        pointerParallax={pointerParallax && !reduced}
        pose={pose}
        plate={plate}
        aspect={aspect}
        keyLight={keyLight}
      />
      <Halo pose={pose} />
      <FloorWash pose={pose} />
      <EdgeHalo pose={pose} width={PLATE_H * 0.75} height={PLATE_H} strength={mobile ? 0.45 : 0.28} />
      <Dust pose={pose} count={mobile ? 110 : 200} />

      <group ref={plate}>
        <Lithophane
          image={image}
          lit={lit}
          frame={frame}
          keyLight={keyLight}
          plateHeight={PLATE_H}
          resolution={mobile ? 160 : 320}
          response={reduced ? 1.6 : 7}
          position={[0, 0, -0.05]}
          onReady={({ width, height }) => {
            aspect.current = width / height;
            onReady?.();
          }}
        />
      </group>
    </>
  );
}

/** The hero's WebGL canvas. Client-only; import with next/dynamic, ssr: false. */
export default function HeroScene({ active, mobile, ...props }: HeroSceneProps) {
  const bloom = !mobile;
  return (
    <Canvas
      flat
      frameloop={active ? "always" : "never"}
      dpr={mobile ? [1, 1.5] : [1, 2]}
      camera={{ fov: FOV, near: 0.1, far: 80, position: [0, 0, 10] }}
      gl={{ antialias: !bloom, powerPreference: "high-performance", alpha: false }}
      aria-hidden
    >
      <Scene mobile={mobile} {...props} />
      {bloom ? (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1.0} luminanceSmoothing={0.1} intensity={0.45} />
        </EffectComposer>
      ) : null}
    </Canvas>
  );
}
