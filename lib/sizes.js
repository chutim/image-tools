// The resize step: one image in, several widths out, for a srcset.
//   makeSizes('originals/photo.jpg', 'site/img/photo', [800, 1600, 2400])
//   -> site/img/photo-800.webp, photo-1600.webp, photo-2400.webp
// A width larger than the original is left out (nothing is enlarged); the original's own width is
// added instead, so the largest file is always the full picture. Each file keeps only the credit.
// With { everyWidth: true }, exactly the widths asked for are written, and one larger than the
// original is written at the original's size: a page can then list the same files for every image
// without knowing each one's size.

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { encodeWebp } = require('./encode');

// `base` is the output path without "-<width>.webp". Files already made and newer than `src` are
// kept unless `force`. Returns [{ file, width, height, size, made }], smallest first.
async function makeSizes(src, base, widths, { quality = 80, force = false, everyWidth = false } = {}) {
  const meta = await sharp(src).metadata();
  // Width once upright: EXIF orientations 5–8 turn the picture on its side.
  const full = (meta.orientation || 1) >= 5 ? meta.height : meta.width;
  const asked = widths.map(Number).filter((w) => w > 0);
  const wanted = [...new Set(everyWidth ? asked : asked.filter((w) => w < full).concat(full))].sort((a, b) => a - b);
  fs.mkdirSync(path.dirname(base), { recursive: true });
  const srcTime = fs.statSync(src).mtimeMs;
  const out = [];
  for (const width of wanted) {
    const file = `${base}-${width}.webp`;
    if (!force && fs.existsSync(file) && fs.statSync(file).mtimeMs >= srcTime) {
      const m = await sharp(file).metadata();
      out.push({ file, width: m.width, height: m.height, size: fs.statSync(file).size, made: false });
      continue;
    }
    const info = await encodeWebp(src, file, { quality, width });
    out.push({ file, width: info.width, height: info.height, size: info.size, made: true });
  }
  return out;
}

// The srcset attribute for makeSizes' result: "url-800.webp 800w, url-1600.webp 1600w".
// `toUrl` turns a file path into the address the page uses.
const srcset = (sizes, toUrl) => sizes.map((s) => `${toUrl(s.file)} ${s.width}w`).join(', ');

module.exports = { makeSizes, srcset };
