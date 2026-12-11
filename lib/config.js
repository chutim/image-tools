// Per-project settings, read from image-tools.config.json in the project's root (all optional):
// {
//   "quality": 80,                     WebP quality for converted images
//   "maxEdge": 2400,                   longest side of converted images (omit for no limit)
//   "ignoreDirs": ["dist", "design"],  folders never searched (node_modules and .git always are)
//   "skipFiles": "^(favicon.*|og-.*)\\.(png|jpe?g)$",   file names left as they are (a regex)
//   "backupDir": "../originals-backup" where originals go after conversion (default: the system's
//                                      temporary folder, which the system may empty)
// }

const fs = require('fs');
const path = require('path');

const FILE = 'image-tools.config.json';
const DEFAULTS = {
  quality: 80,
  maxEdge: null,
  ignoreDirs: [],
  // Browsers and iOS expect these icon formats, and social sites PNG/JPEG sharing cards.
  skipFiles: '^(apple-touch-icon.*|favicon.*|icon-\\d+|android-chrome.*|mstile.*|og-.*)\\.(png|jpe?g)$',
  backupDir: null,
};

function loadConfig(root) {
  const file = path.join(root, FILE);
  const own = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const config = { ...DEFAULTS, ...own };
  return {
    ...config,
    ignoreDirs: new Set(['node_modules', '.git', ...config.ignoreDirs]),
    skipFiles: new RegExp(config.skipFiles, 'i'),
    backupDir: config.backupDir && path.resolve(root, config.backupDir),
  };
}

module.exports = { loadConfig, CONFIG_FILE: FILE };
