import * as THREE from "three";
import type { Heightfield } from "./heightfield";

/**
 * A closed, physical plate from a heightfield: the relief on the front (+z), a
 * flat back at z = 0, and side walls joining them, so it reads as a solid object
 * when orbited. Centred on x/y; the back face sits on z = 0.
 *
 * Extra attribute `aFront` marks the face: 1 = relief, 2 = flat back, 0 = side
 * walls. The photo glows through both the relief and the back (seen mirrored
 * from behind, like the real plate); only the walls get an even edge glow.
 */
export function buildPlateGeometry(
  hf: Heightfield,
  width: number,
  height: number,
  /**
   * Optional second surface on the same grid (e.g. the full-colour print's
   * stack). Stored as aHeight2 / aNormal2 so the shader can morph between the
   * two without rebuilding geometry.
   */
  hf2?: Heightfield,
): THREE.BufferGeometry {
  const geometry = buildSingle(hf, width, height);
  if (hf2) {
    if (hf2.cols !== hf.cols || hf2.rows !== hf.rows) {
      throw new Error("buildPlateGeometry: second surface must share the grid");
    }
    const alt = buildSingle(hf2, width, height);
    const z2 = new Float32Array(geometry.attributes.position.count);
    const p2 = alt.attributes.position.array as Float32Array;
    for (let i = 0; i < z2.length; i++) z2[i] = p2[i * 3 + 2];
    geometry.setAttribute("aHeight2", new THREE.Float32BufferAttribute(z2, 1));
    geometry.setAttribute("aNormal2", alt.attributes.normal.clone());
    alt.dispose();
  } else {
    const z = new Float32Array(geometry.attributes.position.count);
    const p = geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < z.length; i++) z[i] = p[i * 3 + 2];
    geometry.setAttribute("aHeight2", new THREE.Float32BufferAttribute(z, 1));
    geometry.setAttribute("aNormal2", geometry.attributes.normal.clone());
  }
  return geometry;
}

function buildSingle(hf: Heightfield, width: number, height: number): THREE.BufferGeometry {
  const { cols, rows, heights } = hf;
  const positions: number[] = [];
  const uvs: number[] = [];
  const front: number[] = [];
  const indices: number[] = [];

  const xAt = (i: number) => (i / (cols - 1) - 0.5) * width;
  const yAt = (j: number) => (0.5 - j / (rows - 1)) * height;
  const hAt = (i: number, j: number) => heights[j * cols + i];

  const push = (x: number, y: number, z: number, u: number, v: number, f: number) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    front.push(f);
    return positions.length / 3 - 1;
  };

  // Front relief grid. Row 0 is the image top.
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      push(xAt(i), yAt(j), hAt(i, j), i / (cols - 1), 1 - j / (rows - 1), 1);
    }
  }
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d); // CCW seen from +z
    }
  }

  // Side walls: walk the perimeter counter-clockwise (seen from +z) so the
  // generated quads face outward.
  const perimeter: [number, number][] = [];
  for (let i = cols - 1; i >= 0; i--) perimeter.push([i, 0]); // top, right -> left
  for (let j = 1; j < rows; j++) perimeter.push([0, j]); // left, top -> bottom
  for (let i = 1; i < cols; i++) perimeter.push([i, rows - 1]); // bottom, left -> right
  for (let j = rows - 2; j >= 0; j--) perimeter.push([cols - 1, j]); // right, bottom -> top

  for (let k = 0; k < perimeter.length - 1; k++) {
    const [i0, j0] = perimeter[k];
    const [i1, j1] = perimeter[k + 1];
    const u0 = i0 / (cols - 1);
    const v0 = 1 - j0 / (rows - 1);
    const u1 = i1 / (cols - 1);
    const v1 = 1 - j1 / (rows - 1);
    const t0 = push(xAt(i0), yAt(j0), hAt(i0, j0), u0, v0, 0);
    const b0 = push(xAt(i0), yAt(j0), 0, u0, v0, 0);
    const t1 = push(xAt(i1), yAt(j1), hAt(i1, j1), u1, v1, 0);
    const b1 = push(xAt(i1), yAt(j1), 0, u1, v1, 0);
    indices.push(t0, b0, t1, t1, b0, b1);
  }

  // Flat back, facing -z.
  const hw = width / 2;
  const hh = height / 2;
  const tl = push(-hw, hh, 0, 0, 1, 2);
  const tr = push(hw, hh, 0, 1, 1, 2);
  const bl = push(-hw, -hh, 0, 0, 0, 2);
  const br = push(hw, -hh, 0, 1, 0, 2);
  indices.push(tl, tr, bl, tr, br, bl);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("aFront", new THREE.Float32BufferAttribute(front, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
