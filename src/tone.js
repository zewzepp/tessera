// Luminance of whatever the background image/video shows behind a screen rectangle.
const W = 96, H = 54;
const cv = document.createElement('canvas');
cv.width = W; cv.height = H;
const g = cv.getContext('2d', { willReadFrequently: true });

// returns (rect) => 0..1, or null until the media has pixels
export function sampler(el) {
  const nw = el.videoWidth || el.naturalWidth, nh = el.videoHeight || el.naturalHeight;
  if (!nw || (el.tagName === 'VIDEO' && el.readyState < 2)) return null;
  const s = Math.max(innerWidth / nw, innerHeight / nh) * 1.06; // object-fit: cover + the CSS scale
  const kx = W / innerWidth, ky = H / innerHeight;
  let px;
  try {
    g.drawImage(el, (innerWidth - nw * s) / 2 * kx, (innerHeight - nh * s) / 2 * ky, nw * s * kx, nh * s * ky);
    px = g.getImageData(0, 0, W, H).data;
  } catch { return null; }
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  return (r) => {
    const x0 = clamp(Math.floor(r.left * kx), W - 1), y0 = clamp(Math.floor(r.top * ky), H - 1);
    const x1 = clamp(Math.ceil(r.right * kx), W), y1 = clamp(Math.ceil(r.bottom * ky), H);
    let sum = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) {
      const i = (y * W + x) * 4;
      sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    }
    return n ? sum / n / 255 : null;
  };
}
