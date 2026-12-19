const actors = require('../vendor/prism/dual-mascot-rig.js');

const themes = ['auto', 'obsidian', 'warm', 'crystal', 'alabaster'];
const windowsThemes = ['auto', 'host', 'obsidian', 'warm', 'crystal', 'alabaster'];
const hostModes = { obsidian: 'dark', warm: 'dark', crystal: 'light', alabaster: 'light', host: 'restore' };
const ambientGlowLevels = [0, 35, 70, 100];
const darkGlowRanges = ['narrow', 'standard', 'wide'];
const darkAuraStyles = ['prism', 'neon'];
const accentTones = ['follow', 'cobalt', 'iris', 'amber', 'mono'];
const rippleStrengths = ['off', 'subtle', 'medium', 'full'];
const rippleTriggers = ['both', 'click', 'typing'];
const targetFpsOptions = ['60', '120', '180', 'native'];
const defaults = Object.freeze({ version: 1, roster: 'quad', theme: 'auto', enabled: true, reducedMotion: false });
const focusScenePreset = Object.freeze({
  backgroundRipples: true,
  ambientGlow: 35,
  darkAuraStyle: 'prism',
  rippleStrength: 'subtle',
  pointerAura: false,
  reducedMotion: false,
  targetFps: '60',
});
const windowsDefaults = Object.freeze({
  ...defaults,
  ...focusScenePreset,
  focusDefaultsRevision: 1,
  desktopPets: true,
  darkGlowRange: 'standard',
  accentTone: 'follow',
  rippleTrigger: 'both',
  ignoreReducedMotion: false,
});

function validateBaseSnapshot(value, allowedThemes) {
  if (value?.version !== defaults.version || !actors.isValidMascotValue(value.roster) ||
      !allowedThemes.includes(value.theme) || typeof value.enabled !== 'boolean' || typeof value.reducedMotion !== 'boolean') {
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

function validateSnapshot(value) {
  return validateBaseSnapshot(value, themes);
}

function validateWindowsSnapshot(value) {
  const base = validateBaseSnapshot(value, windowsThemes);
  if (!base || typeof value.backgroundRipples !== 'boolean' || typeof value.desktopPets !== 'boolean') return null;
  const {
    backgroundRipples,
    desktopPets,
    focusDefaultsRevision = 0,
    ambientGlow = 100,
    darkGlowRange = windowsDefaults.darkGlowRange,
    darkAuraStyle = windowsDefaults.darkAuraStyle,
    accentTone = windowsDefaults.accentTone,
    rippleStrength = 'medium',
    rippleTrigger = windowsDefaults.rippleTrigger,
    pointerAura = true,
    ignoreReducedMotion = windowsDefaults.ignoreReducedMotion,
    targetFps = '180',
  } = value;
  if (!ambientGlowLevels.includes(ambientGlow) || !darkGlowRanges.includes(darkGlowRange) ||
      !darkAuraStyles.includes(darkAuraStyle) || !accentTones.includes(accentTone) ||
      !rippleStrengths.includes(rippleStrength) || !rippleTriggers.includes(rippleTrigger) ||
      typeof pointerAura !== 'boolean' || typeof ignoreReducedMotion !== 'boolean' ||
      !targetFpsOptions.includes(targetFps) || ![0, windowsDefaults.focusDefaultsRevision].includes(focusDefaultsRevision)) return null;
  // Older clients saved their defaults with the same shape as a custom profile.
  const useFocusDefaults = !focusDefaultsRevision && ambientGlow === 100 && rippleStrength === 'medium' &&
    pointerAura && targetFps === '180';
  return {
    ...base,
    backgroundRipples,
    desktopPets,
    focusDefaultsRevision: windowsDefaults.focusDefaultsRevision,
    ambientGlow: useFocusDefaults ? focusScenePreset.ambientGlow : ambientGlow,
    darkGlowRange,
    darkAuraStyle,
    accentTone,
    rippleStrength: useFocusDefaults ? focusScenePreset.rippleStrength : rippleStrength,
    rippleTrigger,
    pointerAura: useFocusDefaults ? focusScenePreset.pointerAura : pointerAura,
    ignoreReducedMotion,
    targetFps: useFocusDefaults ? focusScenePreset.targetFps : targetFps,
  };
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
  defaults, themes, windowsThemes, hostModes, validateSnapshot, applyPreferencePatch, windowsDefaults, validateWindowsSnapshot, focusScenePreset,
  ambientGlowLevels, darkGlowRanges, darkAuraStyles, accentTones, rippleStrengths, rippleTriggers, targetFpsOptions,
};
