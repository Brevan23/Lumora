import { encode } from "jpeg-js";

/**
 * A small, deterministic, colourful JPEG (64 x 48): hue sweep across, value
 * sweep down, plus pure primaries, white, black and a skin tone in the corners.
 */
export function fixtureJpeg(width = 64, height = 48): Buffer {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const h = (x / width) * 6;
      const v = 1 - (y / height) * 0.85;
      const c = v;
      const xx = c * (1 - Math.abs((h % 2) - 1));
      const [r, g, b] =
        h < 1 ? [c, xx, 0] : h < 2 ? [xx, c, 0] : h < 3 ? [0, c, xx] : h < 4 ? [0, xx, c] : h < 5 ? [xx, 0, c] : [c, 0, xx];
      const o = (y * width + x) * 4;
      data[o] = Math.round(r * 255);
      data[o + 1] = Math.round(g * 255);
      data[o + 2] = Math.round(b * 255);
      data[o + 3] = 255;
    }
  }
  const patch = (x0: number, y0: number, rgb: [number, number, number]) => {
    for (let y = y0; y < y0 + 6; y++)
      for (let x = x0; x < x0 + 6; x++) {
        const o = (y * width + x) * 4;
        data[o] = rgb[0];
        data[o + 1] = rgb[1];
        data[o + 2] = rgb[2];
      }
  };
  patch(0, 0, [255, 255, 255]);
  patch(width - 6, 0, [0, 0, 0]);
  patch(0, height - 6, [224, 172, 140]);
  patch(width - 6, height - 6, [128, 128, 128]);
  return encode({ data, width, height }, 92).data;
}
