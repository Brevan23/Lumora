import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySessionCookieValue } from "@/lib/auth";
import { SESSION_COOKIE, MAX_UPLOAD_BYTES, MIN_SOURCE_LONG_EDGE } from "@/lib/constants";
import { generateColorLithophane } from "@/lib/lithophane/color";
import { COLOR_DIMS } from "@/lib/lithophane/color/params";
import { makeZip, type ZipEntry } from "@/lib/lithophane/color/threemf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Vercel caps a Function response body at 4.5 MB (FUNCTION_PAYLOAD_TOO_LARGE).
// The 3MF is the primary deliverable and (re-compressed in the zip) is small; the
// per-part STLs are a bulky bonus, so we include them only when the whole package
// still fits under this safe margin, otherwise ship the 3MF alone.
const MAX_RESPONSE_BYTES = 4.0 * 1024 * 1024;

const PRINTING = `Illuminate Memories — Colour Lithophane (CMY + White)

PRIMARY FILE: color-lithophane.3mf — open it in Bambu Studio / OrcaSlicer. It is
one file with FOUR pre-aligned, pre-coloured parts. Map them to your AMS:
  White  ·  Cyan  ·  Magenta  ·  Yellow
Slice at 0.10 mm layer height, leave the prime/purge tower on, and print.

The colour is SANDWICHED in white: a flat white base, the fine Cyan/Magenta/Yellow
stack (which carries both hue AND brightness), then a thin white cap that blends
the colours and reads near-white when unlit. The flat base sits flush on an LED
panel; the capped side is the nicer viewer face.

OPTIONAL (only included when the file size allows): white.stl / cyan.stl /
magenta.stl / yellow.stl are the same model as separate per-filament parts —
import all together, keep them aligned, and assign each to its filament by name
(white.stl is the base AND the top cap → Warm White).

preview.png shows the predicted lit result (computed from the real print optics,
so it should match closely). Colours are "good out of the box"; we can fine-tune
to your exact filaments + LED with a calibration print later.
`;

/**
 * Ad-hoc colour-lithophane generation from an uploaded image — no order
 * required. Returns a ZIP containing the single-file 3MF (primary), plus the
 * per-part STLs when they fit under the response-body limit, a preview, and
 * instructions. Auth-gated by the admin session cookie.
 */
export async function POST(req: Request) {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!verifySessionCookieValue(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected an uploaded image (multipart form data)." },
      { status: 400 },
    );
  }

  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No image provided." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Image too large (max 20MB)." }, { status: 413 });
  }

  const orientation =
    form.get("orientation") === "landscape" ? "landscape" : "portrait";

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { threemf, stls, previewPng, stats } = generateColorLithophane(
      buffer,
      COLOR_DIMS[orientation],
    );

    const printing = { name: "PRINTING.txt", data: Buffer.from(PRINTING, "utf8") };
    const preview = { name: "preview.png", data: previewPng };
    const threemfEntry = { name: "color-lithophane.3mf", data: threemf };
    const stlEntries: ZipEntry[] = [
      { name: "white.stl", data: stls.white },
      { name: "cyan.stl", data: stls.cyan },
      { name: "magenta.stl", data: stls.magenta },
      { name: "yellow.stl", data: stls.yellow },
    ];

    // 3MF is the primary deliverable. Add the per-part STLs only if the whole
    // package still fits under the response-body limit; otherwise ship 3MF-only.
    let zip = makeZip([threemfEntry, ...stlEntries, preview, printing]);
    if (zip.length > MAX_RESPONSE_BYTES) {
      zip = makeZip([threemfEntry, preview, printing]);
    }

    const headers: Record<string, string> = {
      "Content-Disposition": `attachment; filename="color-lithophane-${orientation}.zip"`,
    };
    // Non-blocking low-resolution notice (parity with the monochrome generator).
    if (stats.sourceLongEdge < MIN_SOURCE_LONG_EDGE) {
      headers["X-Litho-Warning"] = `Low source resolution (${stats.sourceLongEdge}px long edge; recommend >= ${MIN_SOURCE_LONG_EDGE}px). The plate may look soft.`;
    }

    const blob = new Blob([new Uint8Array(zip)], { type: "application/zip" });
    return new NextResponse(blob, { status: 200, headers });
  } catch (err) {
    console.error("/api/admin/generate-color-upload failed", err);
    const message =
      err instanceof Error ? err.message : "Could not generate the colour file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
