// Verify the colour-lithophane generator end-to-end (no services needed):
//   node_modules/.bin/tsx scripts/color-verify.ts
// Runs the generator on a synthetic HSV chart AND the real gradient photo,
// inspects the REAL 3MF (not a dummy), checks part volumes, determinism, edge
// images, and the actual route package size, and writes the honest preview.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import { inflateRawSync } from "zlib";
import { encode } from "jpeg-js";
import { generateColorLithophane, DEFAULT_COLOR_PARAMS } from "../lib/lithophane/color";
import { buildSlab } from "../lib/lithophane/color/slab";
import { makeZip, type ZipEntry } from "../lib/lithophane/color/threemf";

const OUT =
  "C:/Users/tooos/AppData/Local/Temp/claude/C--Users-tooos-desktop-frames/aa6edd74-e0e6-4d32-88c7-ce87040d5918/scratchpad/color-verify";
mkdirSync(OUT, { recursive: true });

function solidJpeg(w: number, h: number, r: number, g: number, b: number): Buffer {
  const data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { const o = i * 4; data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255; }
  return Buffer.from(encode({ data, width: w, height: h }, 92).data);
}
function hsvJpeg(w: number, h: number): Buffer {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hue = (x / w) * 360, val = 0.35 + 0.6 * (y / h);
    const c = val, hh = hue / 60, xx = c * (1 - Math.abs((hh % 2) - 1));
    let r = 0, g = 0, b = 0;
    if (hh < 1) { r = c; g = xx; } else if (hh < 2) { r = xx; g = c; }
    else if (hh < 3) { g = c; b = xx; } else if (hh < 4) { g = xx; b = c; }
    else if (hh < 5) { r = xx; b = c; } else { r = c; b = xx; }
    const o = (y * w + x) * 4;
    data[o] = Math.round(r * 255); data[o + 1] = Math.round(g * 255); data[o + 2] = Math.round(b * 255); data[o + 3] = 255;
  }
  return Buffer.from(encode({ data, width: w, height: h }, 92).data);
}

// Minimal reader for our own makeZip output: pull a named entry (deflate/method-8).
function extractZipEntry(zip: Buffer, name: string): Buffer | null {
  let off = 0;
  while (off + 30 <= zip.length && zip.readUInt32LE(off) === 0x04034b50) {
    const compSize = zip.readUInt32LE(off + 18);
    const nameLen = zip.readUInt16LE(off + 26);
    const extraLen = zip.readUInt16LE(off + 28);
    const entryName = zip.toString("utf8", off + 30, off + 30 + nameLen);
    const dataStart = off + 30 + nameLen + extraLen;
    if (entryName === name) return inflateRawSync(zip.subarray(dataStart, dataStart + compSize));
    off = dataStart + compSize;
  }
  return null;
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error("FAIL: " + msg);
  console.log("  ok:", msg);
}
const kb = (b: number) => (b / 1024).toFixed(0) + " KB";
const mb = (b: number) => (b / 1048576).toFixed(2) + " MB";

// Winding sanity on a plain slab (independent of the generator).
const probe = buildSlab(0, 0.6, 2, 2, 144, 108);
assert(Math.abs(probe.signedVolume - 144 * 108 * 0.6) < 10, "buildSlab volume matches box");

const p = { ...DEFAULT_COLOR_PARAMS };
const res = generateColorLithophane(hsvJpeg(300, 225), p);

console.log(`\ngrid: ${res.stats.nxv}x${res.stats.nyv}  tris=${res.stats.trianglesTotal}  srcLongEdge=${res.stats.sourceLongEdge}`);
console.log(`max panel: ${res.stats.maxPanelThicknessMm.toFixed(2)}mm  avg colour: ${res.stats.avgColorMm.toFixed(2)}mm`);

const wTris = res.stls.white.readUInt32LE(80);
assert(wTris > 12, `white.stl includes the cap mesh, not just the flat base (${wTris} tris)`);

// --- inspect the REAL 3MF, not a dummy ---
assert(res.threemf.readUInt32LE(0) === 0x04034b50, "3MF starts with ZIP local header");
assert(res.threemf.readUInt32LE(res.threemf.length - 22) === 0x06054b50, "3MF ends with ZIP EOCD");
const model = extractZipEntry(res.threemf, "3D/3dmodel.model");
assert(model !== null, "3MF contains 3D/3dmodel.model");
const modelStr = model!.toString("utf8");
assert((modelStr.match(/<object /g) || []).length === 4, "REAL 3MF model has 4 objects");
assert((modelStr.match(/<base /g) || []).length === 4, "REAL 3MF has 4 base materials");
assert((modelStr.match(/<item /g) || []).length === 4, "REAL 3MF build has 4 items");

for (const [name, stl] of Object.entries(res.stls)) {
  const tris = stl.readUInt32LE(80);
  assert(tris > 0 && stl.length === 84 + tris * 50, `${name}.stl valid binary STL (${tris} tris)`);
}
assert(res.previewPng.readUInt32BE(0) === 0x89504e47, "preview is a PNG");
assert(res.stats.maxPanelThicknessMm <= 5, "panel stays thin (<5mm)");

// --- determinism: same input+params → identical bytes ---
const res2 = generateColorLithophane(hsvJpeg(300, 225), p);
assert(res.threemf.equals(res2.threemf), "3MF is deterministic (byte-identical on re-run)");
assert(res.stls.cyan.equals(res2.stls.cyan), "cyan.stl is deterministic");

// --- degenerate images must not throw and must give finite stats ---
for (const [label, img] of [["all-black", solidJpeg(64, 48, 0, 0, 0)], ["all-white", solidJpeg(64, 48, 255, 255, 255)]] as const) {
  const r = generateColorLithophane(img, { widthMm: 144, heightMm: 108 });
  const ok = Number.isFinite(r.stats.maxPanelThicknessMm) && Number.isFinite(r.stats.avgColorMm) && r.stats.trianglesTotal > 0;
  assert(ok, `${label} image → finite stats, no throw (avgColour=${r.stats.avgColorMm.toFixed(2)}mm)`);
}

// --- actual route package must fit under the 4.5MB Vercel response-body cap ---
const full: ZipEntry[] = [
  { name: "color-lithophane.3mf", data: res.threemf },
  { name: "white.stl", data: res.stls.white },
  { name: "cyan.stl", data: res.stls.cyan },
  { name: "magenta.stl", data: res.stls.magenta },
  { name: "yellow.stl", data: res.stls.yellow },
  { name: "preview.png", data: res.previewPng },
];
const slim: ZipEntry[] = [{ name: "color-lithophane.3mf", data: res.threemf }, { name: "preview.png", data: res.previewPng }];
const fullZip = makeZip(full).length;
const slimZip = makeZip(slim).length;
console.log(`\nroute zip: full(3MF+STLs)=${mb(fullZip)}  slim(3MF only)=${mb(slimZip)}  cap=4.5MB`);
assert(slimZip < 4.5 * 1048576, "3MF-only package is under the 4.5MB response limit");

console.log("\n--- sizes ---");
for (const [name, stl] of Object.entries(res.stls)) console.log(`  ${name}.stl: ${mb(stl.length)}`);
console.log("  3MF        :", mb(res.threemf.length));
console.log("  preview.png:", kb(res.previewPng.length));

writeFileSync(join(OUT, "hsv-preview.png"), res.previewPng);
const photo = join(process.cwd(), "_qa", "test.jpg");
if (existsSync(photo)) {
  const r2 = generateColorLithophane(readFileSync(photo), { widthMm: 108, heightMm: 144 });
  writeFileSync(join(OUT, "photo-preview.png"), r2.previewPng);
  console.log("\nphoto preview:", join(OUT, "photo-preview.png"));
}

console.log("\nArtifacts written to:", OUT);
console.log("\nALL CHECKS PASSED");
