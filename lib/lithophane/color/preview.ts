import { encodeRgbPng } from "../png";
import type { ColorFields } from "./pipeline";
import type { ColorLithophaneParams } from "./params";
import { renderColorPreviewRgb } from "./preview-core";

// HONEST lit-appearance preview: the pure optics live in preview-core.ts (shared
// with the browser preview); this file only encodes them as a PNG.

export function renderColorPreview(
  fields: ColorFields,
  p: ColorLithophaneParams,
): Buffer {
  return encodeRgbPng(fields.nxv, fields.nyv, renderColorPreviewRgb(fields, p));
}
