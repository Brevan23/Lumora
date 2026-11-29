"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { readValue, type Animatable } from "./animatable";

interface LithophaneFrameProps {
  /** Plate size the frame wraps. */
  width: number;
  height: number;
  /** 0 = hidden behind the plate, 1 = settled around it. */
  settle: Animatable;
  /** The plate's live lit uniform, so the inner bevel catches the glow. */
  glow?: THREE.IUniform<number>;
  /** Face width of the frame, equal on all four sides (the real frame is slim and even). */
  border?: number;
  depth?: number;
  /** How far the moulding overlaps the plate, hiding its flat printed rim. */
  lip?: number;
  /**
   * Closed light box: a deeper body with a matte back panel, so the frame is a
   * finished object from every angle (for free spinning). Off by default.
   */
  lightBox?: boolean;
  /** Settle with depth + scale (default) or, when false, a plain fade. */
  motion?: boolean;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function rect(path: THREE.Path, w: number, h: number) {
  path.moveTo(-w / 2, -h / 2);
  path.lineTo(w / 2, -h / 2);
  path.lineTo(w / 2, h / 2);
  path.lineTo(-w / 2, h / 2);
  path.lineTo(-w / 2, -h / 2);
}

/**
 * The product's slim black frame (the shop ships black only): one extruded,
 * bevelled moulding in glossy black lacquer, a warm light inside it that spills
 * onto the inner bevel when the plate glows, and a faint pool of reflected light
 * beneath so it sits in space. Uses physical materials, so the scene needs a key
 * and a rim light for the specular edges.
 */
export function LithophaneFrame({
  width,
  height,
  settle,
  glow,
  border = 0.11,
  depth: depthProp,
  lip = 0,
  lightBox = false,
  motion = true,
}: LithophaneFrameProps) {
  const depth = depthProp ?? (lightBox ? 0.46 : 0.26);
  const bevel = 0.022;
  const geometry = useMemo(() => {
    const outerW = width + border * 2 - bevel * 2;
    const outerH = height + border * 2 - bevel * 2;
    const shape = new THREE.Shape();
    rect(shape, outerW, outerH);
    const hole = new THREE.Path();
    // The bevel grows into the hole too, so the opening lands on the plate edge.
    rect(hole, width - lip * 2 + bevel * 2, height - lip * 2 + bevel * 2);
    shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: depth - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 4,
      curveSegments: 1,
    });
    // Extrusion runs 0..depth on +z; put the front lip proud of the relief.
    g.translate(0, 0, 0.15 - (depth - bevel));
    return g;
  }, [width, height, border, depth, lip]);

  const body = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#0a0908"),
        roughness: 0.32,
        metalness: 0.0,
        clearcoat: 1,
        clearcoatRoughness: 0.18,
        transparent: true,
      }),
    [],
  );

  const back = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color("#0b0a09"),
        roughness: 0.85,
        metalness: 0.0,
        transparent: true,
      }),
    [],
  );
  const backGeom = useMemo(
    () => new THREE.BoxGeometry(width + border * 2 - 0.01, height + border * 2 - 0.01, 0.024),
    [width, height, border],
  );

  // Warm pool of reflected light under the frame (additive, so it vanishes on black).
  const pool = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uI: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform float uI; varying vec2 vUv;
          void main() {
            // Soft ellipse just in front of the frame's base, zero at the quad edge.
            vec2 d = (vUv - vec2(0.5, 0.55)) * vec2(2.2, 4.0);
            float a = exp(-dot(d, d) * 2.2);
            a *= 1.0 - smoothstep(0.25, 0.5, length((vUv - 0.5) * vec2(1.0, 1.0)));
            float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            vec3 c = vec3(1.0, 0.6, 0.3) * a * uI;
            gl_FragColor = vec4(max(c + (n - 0.5) / 255.0 * smoothstep(0.0, 2.0 / 255.0, c.r), 0.0), 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      body.dispose();
      back.dispose();
      backGeom.dispose();
      pool.dispose();
    },
    [geometry, body, back, backGeom, pool],
  );

  const group = useRef<THREE.Group>(null);
  const spill = useRef<THREE.PointLight>(null);

  useFrame(() => {
    const s = easeOut(Math.min(1, Math.max(0, readValue(settle))));
    const lit = glow ? glow.value : 0;
    const g = group.current;
    if (g) {
      g.visible = s > 0.002;
      g.position.z = motion ? (1 - s) * -0.9 : 0;
      g.scale.setScalar(motion ? 1 + (1 - s) * 0.12 : 1);
    }
    body.opacity = s;
    back.opacity = s;
    back.transparent = s < 0.999;
    body.transparent = s < 0.999;
    body.depthWrite = s > 0.5;
    back.depthWrite = s > 0.5;
    pool.uniforms.uI.value = s * Math.min(lit, 1) * 0.12;
    if (spill.current) spill.current.intensity = s * Math.min(lit, 1) * (lightBox ? 0.9 : 2.2);
  });

  return (
    <group ref={group} visible={false}>
      <mesh geometry={geometry} material={body} />
      {lightBox ? (
        // The light box's back: a matte black panel closing the body.
        <mesh geometry={backGeom} material={back} position={[0, 0, 0.15 - depth + 0.012]} />
      ) : null}
      {/* Light from the plate spilling onto the inner bevel. */}
      <pointLight
        ref={spill}
        position={[0, 0, 0.32]}
        color="#ffb46b"
        intensity={0}
        distance={Math.max(width, height) * 1.1}
        decay={1.4}
      />
      <mesh
        material={pool}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -height / 2 - border - 0.01, 0.2]}
      >
        <planeGeometry args={[width * (lightBox ? 1.35 : 2.4), lightBox ? 1.0 : 1.6]} />
      </mesh>
    </group>
  );
}
