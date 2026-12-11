// Converts a project's .jpg/.jpeg/.png images to .webp in place, keeping only the original's own
// credit, backs up and deletes the originals, and rewrites references to them in HTML/CSS/JS/JSON.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { encodeWebp, creditLabel, findCredit } = require('./encode');
const { loadConfig } = require('./config');
const sharp = require('sharp');

const IMAGE_EXT = /\.(jpe?g|png)$/i;
const TEXT_EXT = /\.(html?|css|js|json|webmanifest)$/i;

function walk(dir, ignore, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!ignore.has(entry.name)) walk(full, ignore, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

const isConvertible = (file, config) => IMAGE_EXT.test(file) && !config.skipFiles.test(path.basename(file));

// Converts `only` (absolute or root-relative paths), or every convertible image when omitted.
// Returns root-relative paths: { converted: [{ src, dest }], updatedFiles, blocked }.
// `blocked` lists images left alone because a .webp of the same name already exists (unless `replace`).
async function optimizeImages({ root = process.cwd(), only, dryRun = false, replace = false, config = loadConfig(root) } = {}) {
  const files = walk(root, config.ignoreDirs);
  // Files named directly (the pre-commit step) still skip ignored folders, like the full search does.
  const inIgnored = (f) => path.relative(root, f).split(path.sep).slice(0, -1).some((d) => config.ignoreDirs.has(d));
  const images = only
    ? only.map((f) => path.resolve(root, f)).filter((f) => isConvertible(f, config) && !inIgnored(f))
    : files.filter((f) => isConvertible(f, config));
  const skipped = only ? [] : files.filter((f) => IMAGE_EXT.test(f) && !isConvertible(f, config));
  const backupDir = config.backupDir ||
    path.join(os.tmpdir(), `${path.basename(root)}-image-originals-${Date.now()}`);
  const result = { converted: [], updatedFiles: [], blocked: [] };

  const limit = config.maxEdge ? `, long edge at most ${config.maxEdge}px` : '';
  console.log(`${dryRun ? '[dry run] ' : ''}Converting ${images.length} image(s) at quality ${config.quality}${limit}`);
  const renames = new Map(); // photo.jpg -> photo.webp
  const noCredit = [];
  let before = 0, after = 0;

  for (const src of images) {
    const rel = path.relative(root, src);
    const dest = src.replace(IMAGE_EXT, '.webp');
    if (fs.existsSync(dest) && !replace) {
      console.warn(`  ! skip ${rel}: ${path.basename(dest)} already exists`);
      result.blocked.push(rel);
      continue;
    }
    const srcSize = fs.statSync(src).size;
    if (dryRun) {
      const credit = findCredit(await sharp(src).metadata());
      if (!credit) noCredit.push(rel);
      console.log(`  ${rel} -> ${path.basename(dest)}  [${creditLabel(credit)}]`);
    } else {
      const { size, credit } = await encodeWebp(src, dest, { quality: config.quality, maxEdge: config.maxEdge });
      if (!credit) noCredit.push(rel);
      before += srcSize;
      after += size;
      console.log(`  ${rel} -> ${path.basename(dest)}  ${(srcSize / 1024).toFixed(0)}KB -> ${(size / 1024).toFixed(0)}KB  [${creditLabel(credit)}]`);
      const backup = path.join(backupDir, rel);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(src, backup);
      fs.unlinkSync(src);
    }
    renames.set(path.basename(src), path.basename(dest));
    result.converted.push({ src: rel, dest: path.relative(root, dest) });
  }

  // Rewrite references only for the files actually converted.
  const textFiles = files.filter((f) => TEXT_EXT.test(f) && !/package(-lock)?\.json$/.test(f));
  for (const file of textFiles) {
    const original = fs.readFileSync(file, 'utf8');
    let count = 0;
    let updated = original;
    for (const [from, to] of renames) {
      const re = new RegExp(`(?<=[/"'(\\s]|^)${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[?#"')\\s]|$)`, 'gm');
      updated = updated.replace(re, () => (count++, to));
    }
    if (count) {
      console.log(`${dryRun ? '[dry run] would update' : 'Updated'} ${count} reference(s) in ${path.relative(root, file)}`);
      if (!dryRun) fs.writeFileSync(file, updated);
      result.updatedFiles.push(path.relative(root, file));
    }
  }

  if (!dryRun && renames.size) {
    console.log(`\nTotal: ${(before / 1048576).toFixed(1)}MB -> ${(after / 1048576).toFixed(1)}MB`);
    console.log(`Originals backed up to: ${backupDir}`);
  }
  if (skipped.length) console.log(`Left as they are (icons, sharing cards): ${skipped.map((f) => path.relative(root, f)).join(', ')}`);
  if (noCredit.length) console.log(`No credit in the original (none added): ${noCredit.join(', ')}`);
  return result;
}

module.exports = { optimizeImages, isConvertible };
