const actors = require('../vendor/prism/dual-mascot-rig.js');

const themes = ['auto', 'obsidian', 'warm', 'crystal', 'alabaster'];
const ambientGlowLevels = [0, 35, 70, 100];
const darkGlowRanges = ['narrow', 'standard', 'wide'];
const rippleStrengths = ['off', 'subtle', 'medium', 'full'];
const rippleTriggers = ['both', 'click', 'typing'];
const defaults = Object.freeze({ version: 1, roster: 'quad', theme: 'auto', enabled: true, reducedMotion: false });
const windowsDefaults = Object.freeze({
  ...defaults,
  backgroundRipples: true,
  desktopPets: true,
  ambientGlow: 100,
  darkGlowRange: 'standard',
  rippleStrength: 'medium',
  rippleTrigger: 'both',
});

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

function validateWindowsSnapshot(value) {
  const base = validateSnapshot(value);
  if (!base || typeof value.backgroundRipples !== 'boolean' || typeof value.desktopPets !== 'boolean') return null;
  const {
    backgroundRipples,
    desktopPets,
    ambientGlow = windowsDefaults.ambientGlow,
    darkGlowRange = windowsDefaults.darkGlowRange,
    rippleStrength = windowsDefaults.rippleStrength,
    rippleTrigger = windowsDefaults.rippleTrigger,
  } = value;
  if (!ambientGlowLevels.includes(ambientGlow) || !darkGlowRanges.includes(darkGlowRange) ||
      !rippleStrengths.includes(rippleStrength) || !rippleTriggers.includes(rippleTrigger)) return null;
  return { ...base, backgroundRipples, desktopPets, ambientGlow, darkGlowRange, rippleStrength, rippleTrigger };
}

function applyPreferencePatch(state, patch) {
  const { rosterSlots, ...fields } = patch;
  const next = { ...state, ...fields };
  if (!rosterSlots) return next;

  const roster = actors.parseMascotSpec(next.roster);
  if (!roster) return next;

  let changed = false;
  for (const [slot, active] of Object.entries(rosterSlots)) {
    const key = slot === 'm' ? 'minis' : slot;
    if (Boolean(roster[key]) === active) continue;
    roster[key] = key === 'minis' ? active : Number(active);
    changed = true;
  }
  if (changed) next.roster = actors.encodeMascotSpec(roster);
  return next;
}

module.exports = {
  defaults, themes, validateSnapshot, applyPreferencePatch, windowsDefaults, validateWindowsSnapshot,
  ambientGlowLevels, darkGlowRanges, rippleStrengths, rippleTriggers,
};
