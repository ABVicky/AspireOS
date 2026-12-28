const read = async (file: File): Promise<{ img: CanvasImageSource; w: number; h: number; free: () => void }> => {
  try { const b = await createImageBitmap(file); return { img: b, w: b.width, h: b.height, free: () => b.close() }; } catch { /* SVG files need the slower way below. */ }
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('That file could not be read as a picture. Try a JPG or PNG.'); }
  return { img, w: img.naturalWidth || 300, h: img.naturalHeight || 300, free: () => URL.revokeObjectURL(url) };
};
const SIDE = 176;
const square = () => { const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; return { c, g }; };

/** Crops a picture of a person to a small square, so it loads fast and fits the free plan. */
export async function shrinkPhoto(file: File) {
  const { img, w, h, free } = await read(file), { c, g } = square(), side = Math.min(w, h);
  g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE); g.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIDE, SIDE); free();
  return c.toDataURL('image/jpeg', .82);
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
