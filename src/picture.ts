const read = async (file: File): Promise<{ img: CanvasImageSource; w: number; h: number; free: () => void }> => {
  try { const b = await createImageBitmap(file); return { img: b, w: b.width, h: b.height, free: () => b.close() }; } catch { /* SVG files need the slower way below. */ }
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('That file could not be read as a picture. Try a JPG or PNG.'); }
  return { img, w: img.naturalWidth || 300, h: img.naturalHeight || 300, free: () => URL.revokeObjectURL(url) };
};
const SIDE = 176;
const square = () => { const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; return { c, g }; };

/** A chosen picture, ready to be framed. `url` must be given back with URL.revokeObjectURL. */
export interface Opened { url: string; w: number; h: number }
/** The square part to keep, in the picture's own pixels. */
export interface Cut { x: number; y: number; side: number }
/** Opens a picture at a size every phone can move around smoothly. */
export async function openPhoto(file: File): Promise<Opened> {
  const { img, w, h, free } = await read(file), k = Math.min(1, 2000 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); free();
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', .93)); if (!b) throw new Error('That picture could not be opened. Try another one.');
  return { url: URL.createObjectURL(b), w: c.width, h: c.height };
}
/** Cuts out the chosen square twice: small for every list, so it loads fast, and large for looking at it up close. Both fit the free plan. */
export async function cutPhoto({ url }: Opened, { x, y, side }: Cut) {
  const img = new Image(); img.src = url; await img.decode();
  const at = (size: number, most: number) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, x, y, side, side, 0, 0, size, size); let out = ''; for (const q of [.86, .78, .66, .5, .35]) { out = c.toDataURL('image/jpeg', q); if (out.length <= most) break; } return out; };
  return { small: at(SIDE, 40_000), large: at(640, 150_000) };
}
/** Fits a whole logo into a small square, with nothing cut off. The space around it matches the logo's own background. */
export async function shrinkLogo(file: File) {
  const { img, w, h, free } = await read(file), { c, g } = square(), seen = square();
  seen.g.drawImage(img, 0, 0, SIDE, SIDE); const px = seen.g.getImageData(0, 0, SIDE, SIDE).data;
  let clear = 0, n = 0, light = 0; for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) clear++; else { n++; light += .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2]; } }
  if (!n) { free(); throw new Error('That picture is empty. Choose another one.'); }
  // A see-through logo sits on white, or on dark when the logo itself is white.
  const open = clear > SIDE * SIDE * .02, pad = open ? .08 : w === h ? 0 : .04;
  g.fillStyle = open ? light / n > 215 ? '#22101c' : '#fff' : `rgb(${px[0]},${px[1]},${px[2]})`; g.fillRect(0, 0, SIDE, SIDE);
  const room = SIDE * (1 - pad * 2), k = room / Math.max(w, h); g.drawImage(img, (SIDE - w * k) / 2, (SIDE - h * k) / 2, w * k, h * k); free();
  let out = ''; for (const q of [.88, .75, .55, .35]) { out = c.toDataURL('image/jpeg', q); if (out.length <= 24000) break; }
  return out;
}
