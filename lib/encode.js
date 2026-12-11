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
// Options:
//   quality   WebP quality, 1–100 (default 80)
//   maxEdge   longest side in pixels, never enlarged (default: no limit)
//   width     exact width in pixels, height follows the shape, never enlarged (used for srcset sizes)
// Returns { size, width, height, credit }.
async function encodeWebp(src, dest, { quality = 80, maxEdge = null, width = null } = {}) {
  const credit = findCredit(await sharp(src).metadata());
  let pipeline = sharp(src).rotate().keepIccProfile();
  if (width) pipeline = pipeline.resize({ width, withoutEnlargement: true });
  else if (maxEdge) pipeline = pipeline.resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true });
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
