// Reading the photographer's credit, and writing WebP files that keep only that credit.
// Nothing is ever added: an original without a credit gives a WebP without one.

const sharp = require('sharp');
const exifReader = require('exif-reader');

const clean = (v) => (typeof v === 'string' && v.replace(/\0/g, '').trim()) || null;

// The original's own credit, from EXIF (Copyright, Artist) or XMP (dc:rights, dc:creator).
// Takes sharp metadata; returns { copyright, artist } with whichever were found, or null if neither.
function findCredit(meta) {
  let copyright = null;
  let artist = null;
  if (meta.exif) {
    try {
      const { Image = {} } = exifReader(meta.exif);
      copyright = clean(Image.Copyright);
      artist = clean(Image.Artist);
    } catch { /* unreadable EXIF: fall through to XMP */ }
  }
  if (meta.xmp) {
    const xmp = Buffer.from(meta.xmp).toString('utf8');
    const first = (tag) => clean((xmp.match(new RegExp(`<dc:${tag}>[\\s\\S]*?<rdf:li[^>]*>([^<]+)</rdf:li>`)) || [])[1]);
    copyright = copyright || first('rights');
    artist = artist || first('creator');
  }
  return copyright || artist ? { copyright, artist } : null;
}

const creditLabel = (credit) =>
  credit ? `© kept: "${[credit.copyright, credit.artist].filter(Boolean).join('" / "')}"` : 'no credit in original';

// Writes `src` as a WebP at `dest`. Orientation is baked in, the colour profile kept, and of all the
// metadata only the original's own credit is written back (camera, GPS, dates, … are dropped).
// Options (all optional):
//   quality        WebP quality, 1–100 (default 80)
//   maxEdge        longest side in pixels, never enlarged
//   width          width in pixels; the height follows the shape; never enlarged
//   height         height in pixels; the width follows the shape; never enlarged
//   width + height an exact box: the picture is cropped to that shape and scaled to fill it.
//                  `focus` says which part to keep: { x, y } from 0 to 1, like CSS object-position
//                  percentages. Without it the centre is kept.
// Returns { size, width, height, credit }.
async function encodeWebp(src, dest, { quality = 80, maxEdge = null, width = null, height = null, focus = null } = {}) {
  const meta = await sharp(src).metadata();
  const credit = findCredit(meta);
  let pipeline;
  if (width && height && !focus) {
    // Centred: sharp's own cover crop.
    pipeline = sharp(src).rotate().resize(width, height, { fit: 'cover' }).keepIccProfile();
  } else if (width && height) {
    // Turn the picture upright first, so the crop is measured on what people see.
    const upright = await sharp(src).rotate().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = upright.info;
    const scale = Math.max(width / w, height / h);
    const cw = Math.min(w, Math.round(width / scale)), ch = Math.min(h, Math.round(height / scale));
    const { x = 0.5, y = 0.5 } = focus || {};
    const crop = { left: Math.round((w - cw) * x), top: Math.round((h - ch) * y), width: cw, height: ch };
    pipeline = sharp(upright.data).extract(crop).resize(width, height).keepIccProfile();
  } else {
    pipeline = sharp(src).rotate().keepIccProfile();
    if (width || height) pipeline = pipeline.resize({ width: width || undefined, height: height || undefined, withoutEnlargement: true });
    else if (maxEdge) pipeline = pipeline.resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true });
  }
  if (credit) {
    const IFD0 = {};
    if (credit.copyright) IFD0.Copyright = credit.copyright;
    if (credit.artist) IFD0.Artist = credit.artist;
    pipeline = pipeline.withExif({ IFD0 });
  }
  const info = await pipeline.webp({ quality }).toFile(dest);
  return { size: info.size, width: info.width, height: info.height, credit };
}

module.exports = { findCredit, creditLabel, encodeWebp };
