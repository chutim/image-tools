const { findCredit, creditLabel, encodeWebp } = require('./lib/encode');
const { makeSizes, srcset } = require('./lib/sizes');
const { optimizeImages, isConvertible } = require('./lib/optimize');
const { precommit } = require('./lib/precommit');
const { loadConfig } = require('./lib/config');

module.exports = { findCredit, creditLabel, encodeWebp, makeSizes, srcset, optimizeImages, isConvertible, precommit, loadConfig };
