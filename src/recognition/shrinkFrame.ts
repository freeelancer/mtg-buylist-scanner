import type { Bitmap } from './artMatch';

/** Copies a small upright version out of a camera frame. Runs on the camera thread. */
export function shrinkFrame(
  pixels: Uint8Array,
  width: number,
  height: number,
  bytesPerRow: number,
  orientation: string,
  isBgra: boolean,
  outWidth: number,
): Bitmap {
  'worklet';
  const sideways = orientation === 'left' || orientation === 'right';
  const uprightWidth = sideways ? height : width;
  const uprightHeight = sideways ? width : height;
  const step = uprightWidth / outWidth;
  const outHeight = Math.floor(uprightHeight / step);
  const data = new Uint8Array(outWidth * outHeight * 4);
  let o = 0;
  for (let oy = 0; oy < outHeight; oy++) {
    const uy = Math.floor((oy + 0.5) * step);
    for (let ox = 0; ox < outWidth; ox++) {
      const ux = Math.floor((ox + 0.5) * step);
      let x = ux;
      let y = uy;
      if (orientation === 'right') {
        x = width - 1 - uy;
        y = ux;
      } else if (orientation === 'left') {
        x = uy;
        y = height - 1 - ux;
      } else if (orientation === 'down') {
        x = width - 1 - ux;
        y = height - 1 - uy;
      }
      const i = y * bytesPerRow + x * 4;
      data[o] = pixels[isBgra ? i + 2 : i];
      data[o + 1] = pixels[i + 1];
      data[o + 2] = pixels[isBgra ? i : i + 2];
      data[o + 3] = 255;
      o += 4;
    }
  }
  return { width: outWidth, height: outHeight, data };
}
