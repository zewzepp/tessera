// Average brightness (0 to 1) of an <img> or <video> frame, from a 24x24 thumbnail. null until pixels exist.
const cv = document.createElement('canvas');
cv.width = cv.height = 24;
const g = cv.getContext('2d', { willReadFrequently: true });

export function brightness(el) {
  const ready = el.tagName === 'VIDEO' ? el.readyState >= 2 : el.complete && el.naturalWidth > 0;
  if (!ready) return null;
  try {
    g.drawImage(el, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4) / 255;
  } catch { return null; }
}
