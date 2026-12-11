// The git pre-commit step: converts staged .jpg/.jpeg/.png to .webp (keeping only the original's own
// credit), rewrites references to them, and swaps the results into the commit: the .webp files and
// updated HTML/CSS/JS are staged, the originals unstaged. Skip it once with: git commit --no-verify

const { execFileSync } = require('child_process');
const { optimizeImages, isConvertible } = require('./optimize');
const { loadConfig } = require('./config');

class PrecommitError extends Error {}

async function precommit(root = process.cwd()) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const nulList = (out) => out.split('\0').filter(Boolean);
  const config = loadConfig(root);

  const staged = nulList(git('diff', '--cached', '--name-only', '--diff-filter=AM', '-z'))
    .filter((f) => isConvertible(f, config));
  if (!staged.length) return;
  console.log(`[pre-commit] Optimizing ${staged.length} staged image(s)...`);

  // Rewritten files get re-staged whole, so refuse if that would sweep in unstaged edits.
  const preview = await optimizeImages({ root, config, only: staged, dryRun: true });
  if (preview.blocked.length) {
    throw new PrecommitError(`A .webp with the same name already exists for: ${preview.blocked.join(', ')}.\n` +
      'Rename the new image, or delete the old .webp if this is a replacement.');
  }
  const unstaged = new Set(nulList(git('diff', '--name-only', '-z')));
  const conflicts = preview.updatedFiles.filter((f) => unstaged.has(f));
  if (conflicts.length) {
    throw new PrecommitError(`These files need their image references updated but also have unstaged changes: ${conflicts.join(', ')}.\n` +
      'Stage them (git add) or stash those changes, then commit again.');
  }

  const { converted, updatedFiles } = await optimizeImages({ root, config, only: staged });
  if (converted.length) {
    git('rm', '--cached', '--quiet', '--ignore-unmatch', '--', ...converted.map((c) => c.src));
    git('add', '--', ...converted.map((c) => c.dest), ...updatedFiles);
  }
  console.log(`[pre-commit] Added ${converted.length} .webp file(s) to this commit` +
    (updatedFiles.length ? ` and updated references in ${updatedFiles.join(', ')}.` : '.'));
}

module.exports = { precommit, PrecommitError };
