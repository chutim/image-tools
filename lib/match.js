// Finds the original a website image was made from, by comparing the pictures themselves: useful
// when originals were renamed on the way in (IMG_2867 Final.jpg -> project-04.webp).
// Each picture is shrunk to a tiny greyscale grid; the same photo resized and re-encoded scores
// well under 100, a different photo in the thousands. Pictures of a different shape never match.

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const IMAGE = /\.(jpe?g|png|tiff?|webp|heic|avif)$/i;

async function fingerprint(file) {
  const m = await sharp(file, { failOn: 'none' }).metadata();
  const [w, h] = (m.orientation || 1) >= 5 ? [m.height, m.width] : [m.width, m.height];
  const data = await sharp(file, { failOn: 'none' }).rotate().resize(24, 24, { fit: 'fill' }).greyscale().raw().toBuffer();
  return { ratio: w / h, data };
}

function distance(a, b) {
  if (Math.abs(a.ratio - b.ratio) > 0.02) return Infinity;
  let d = 0;
  for (let i = 0; i < a.data.length; i++) d += (a.data[i] - b.data[i]) ** 2;
  return d / a.data.length;
}

function listImages(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listImages(p, out);
    else if (IMAGE.test(e.name)) out.push(p);
  }
  return out;
}

// Matches each of `images` (file paths) to a file in `originalsDir`.
// `known` holds earlier answers ({ image: original }); images already matched to an existing file are
// not looked at again. Returns a new { image: original } with every match found (old and new); paths
// are kept as given. Images with no match are left out, and reported through `onMissing`.
async function matchOriginals(images, originalsDir, { known = {}, threshold = 150, onMissing = () => {} } = {}) {
  const result = { ...known };
  const todo = images.filter((i) => !result[i] || !fs.existsSync(result[i]));
  if (!todo.length || !fs.existsSync(originalsDir)) return result;
  const originals = [];
  for (const f of listImages(originalsDir)) {
    try { originals.push({ f, fp: await fingerprint(f) }); } catch { /* not a readable image */ }
  }
  for (const image of todo) {
    const fp = await fingerprint(image);
    let best = null, bestD = Infinity;
    for (const o of originals) { const d = distance(fp, o.fp); if (d < bestD) { bestD = d; best = o.f; } }
    if (best && bestD < threshold) result[image] = best;
    else { delete result[image]; onMissing(image); }
  }
  return result;
}

module.exports = { matchOriginals, fingerprint, distance };
