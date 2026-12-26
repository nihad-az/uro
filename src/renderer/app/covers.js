/* Windows gets the cover from Spotify shrunk into a square with Spotify's logo printed underneath. When a picture
   has that frame (plain strips left and right, plain corners below), only the cover inside it is shown. */
const covers = new Map();
export function plainCover(src) {
  if (!src.startsWith('data:')) return Promise.resolve(src);
  if (!covers.has(src)) {
    if (covers.size > 12) covers.delete(covers.keys().next().value);
    covers.set(src, new Promise(done => {
      const im = new Image(); im.onerror = () => done(src);
      im.onload = () => {
        try {
          const w = im.naturalWidth, h = im.naturalHeight; if (w !== h || w < 100) return done(src);
          const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 100; x.drawImage(im, 0, 0, 100, 100);
          const px = x.getImageData(0, 0, 100, 100).data, at = (i, j) => (j * 100 + i) * 4, z = at(1, 1);
          const plain = (x0, x1, y0, y1) => { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = at(i, j); if (px[p + 3] < 12 && px[z + 3] < 12) continue; for (let k = 0; k < 4; k++) if (Math.abs(px[p + k] - px[z + k]) > 10) return false; } return true; };
          if (!plain(0, 10, 0, 100) || !plain(90, 100, 0, 100) || plain(11, 89, 0, 100) || plain(11, 89, 80, 100)) return done(src); // no frame, or nothing printed below
          const side = Math.round(w * .78); c.width = c.height = side; x.drawImage(im, Math.round(w * .11), 0, side, side, 0, 0, side, side); done(c.toDataURL('image/png'));
        } catch (_) { done(src); }
      };
      im.src = src;
    }));
  }
  return covers.get(src);
}
