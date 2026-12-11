#!/usr/bin/env node
// image-tools optimize [--dry-run] [--replace] [files...]   convert JPEG/PNG to WebP in this project
// image-tools precommit                                    the git pre-commit step
// image-tools sizes <image> --out <base> --widths 800,1600 [--quality 80] [--force]
//                                                          write <base>-800.webp, <base>-1600.webp, …

const { optimizeImages, precommit, makeSizes } = require('..');
const { PrecommitError } = require('../lib/precommit');
const { loadConfig } = require('../lib/config');

const [command, ...args] = process.argv.slice(2);
const WITH_VALUE = new Set(['--out', '--widths', '--quality']);
const flags = new Set();
const options = {};
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (WITH_VALUE.has(args[i])) options[args[i]] = args[++i];
  else if (args[i].startsWith('--')) flags.add(args[i]);
  else positional.push(args[i]);
}
const flag = (name) => flags.has(name);
const option = (name) => options[name];

async function main() {
  const root = process.cwd();
  switch (command) {
    case 'optimize':
      await optimizeImages({ root, only: positional.length ? positional : undefined, dryRun: flag('--dry-run'), replace: flag('--replace') });
      break;
    case 'precommit':
      await precommit(root);
      break;
    case 'sizes': {
      const [src] = positional;
      const out = option('--out');
      const widths = (option('--widths') || '').split(',').map(Number).filter(Boolean);
      if (!src || !out || !widths.length) throw new Error('Usage: image-tools sizes <image> --out <base> --widths 800,1600');
      const quality = Number(option('--quality')) || loadConfig(root).quality;
      for (const s of await makeSizes(src, out, widths, { quality, force: flag('--force') })) {
        console.log(`  ${s.made ? 'made' : 'kept'} ${s.file}  ${s.width}×${s.height}  ${(s.size / 1024).toFixed(0)}KB`);
      }
      break;
    }
    default:
      console.log('Usage: image-tools optimize [--dry-run] [--replace] [files...]\n' +
        '       image-tools precommit\n' +
        '       image-tools sizes <image> --out <base> --widths 800,1600 [--quality 80] [--force]');
      process.exit(command ? 1 : 0);
  }
}

main().catch((err) => {
  if (command === 'precommit') {
    console.error(`\n[pre-commit] ${err instanceof PrecommitError ? err.message : err.stack}\n` +
      '[pre-commit] Commit aborted. (Bypass once with: git commit --no-verify)\n');
  } else {
    console.error(err instanceof PrecommitError ? err.message : err.stack);
  }
  process.exit(1);
});
