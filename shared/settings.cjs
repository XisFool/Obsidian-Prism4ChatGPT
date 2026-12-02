const actors = require('../vendor/prism/dual-mascot-rig.js');

const themes = ['auto', 'obsidian', 'warm', 'crystal', 'alabaster'];
const defaults = Object.freeze({ version: 1, roster: 'quad', theme: 'auto', enabled: true, reducedMotion: false });

function validateSnapshot(value) {
  if (value?.version !== defaults.version || !actors.isValidMascotValue(value.roster) ||
      !themes.includes(value.theme) || typeof value.enabled !== 'boolean' || typeof value.reducedMotion !== 'boolean') {
    return null;
  }
  return {
    version: defaults.version,
    roster: actors.normalizeMascotValue(value.roster),
    theme: value.theme,
    enabled: value.enabled,
    reducedMotion: value.reducedMotion,
  };
}

module.exports = { defaults, themes, validateSnapshot };
