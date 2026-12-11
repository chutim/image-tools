# image-tools

Website image helpers, shared by several static sites:

- **Convert** JPEG/PNG to WebP, fix the orientation, keep the colour profile.
- **Strip metadata** (camera, GPS location, dates, software) **except the photographer's own credit**:
  the EXIF Copyright/Artist or XMP rights/creator the original already carries. Nothing is ever
  added: an image without a credit stays without one.
- **Resize** to several widths for `srcset`, never enlarging, or **crop** to an exact box around a chosen point.
- **Match** a website image back to its original by comparing the pictures (for renamed originals).
- **Pre-commit hook**: images staged in git are converted automatically, and references to them in
  HTML/CSS/JS/JSON are rewritten.

## Install in a site

```sh
npm install --save-dev github:chutim/image-tools#v1.1.0
```

Pin a tag (`#v1.1.0`) so a change here never surprises a site; move each site to a new tag on purpose.

Turn on the hook: add `"prepare": "git config core.hooksPath .githooks"` to the site's package.json
scripts, and create `.githooks/pre-commit`:

```sh
#!/bin/sh
exec node "$(git rev-parse --show-toplevel)/node_modules/image-tools/bin/image-tools.js" precommit
```

## Commands

```sh
npx image-tools optimize [--dry-run] [--replace] [files...]   # every JPEG/PNG in the site, or just these
npx image-tools sizes photo.jpg --out img/photo --widths 800,1600,2400
#   -> img/photo-800.webp, img/photo-1600.webp, img/photo-2400.webp (and the full width if smaller)
```

## Settings

Optional `image-tools.config.json` in the site's root:

```json
{
  "quality": 80,
  "maxEdge": 2400,
  "ignoreDirs": ["dist", "design"],
  "skipFiles": "^(favicon.*|og-.*)\\.(png|jpe?g)$",
  "backupDir": "../originals-backup"
}
```

- `maxEdge`: longest side of converted images. Leave it out for no limit.
- `ignoreDirs`: folders never searched (`node_modules` and `.git` always are).
- `skipFiles`: file names left alone. The default skips icons and sharing cards.
- `backupDir`: where originals go after conversion. The default is the system's temporary folder,
  which the system may empty, so keep your own originals elsewhere.

## From code

```js
const { encodeWebp, makeSizes, srcset, matchOriginals, findCredit } = require('image-tools');

await encodeWebp('photo.jpg', 'photo.webp', { quality: 80, maxEdge: 2400 });   // long edge at most 2400px
await encodeWebp('photo.jpg', 'phone.webp', { height: 1200 });                  // 1200px tall
await encodeWebp('photo.jpg', 'square.webp', { width: 1600, height: 1600, focus: { x: 0.5, y: 0.3 } });
//   cropped to a 1600px square, keeping the part 30% from the top (like CSS object-position: 50% 30%)

const sizes = await makeSizes('photo.jpg', 'img/photo', [800, 1600]);
srcset(sizes, (file) => '/' + file);  // "/img/photo-800.webp 800w, /img/photo-1600.webp 1600w"
await makeSizes('photo.jpg', 'img/photo', [800, 1600], { everyWidth: true });
//   always writes both files (one wider than the photo is written at the photo's size), so a page can
//   list the same widths for every image

const found = await matchOriginals(['site/img/look-04.webp'], 'originals/', { known: {} });
//   { 'site/img/look-04.webp': 'originals/Shoot/IMG_2867 Final.jpg' }
```
