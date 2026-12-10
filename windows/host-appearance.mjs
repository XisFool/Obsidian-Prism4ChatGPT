const colorModes = ['system', 'light', 'dark'];

export async function hostAppearance(mode) {
  if (mode !== undefined && !colorModes.includes(mode)) return null;
  if (window.top !== window || !window.electronBridge) return null;

  // This Store desktop entry exports the app's already-running module loader.
  const entry = document.querySelector('script[type="module"][src^="/assets/348410."]');
  if (!entry) return null;
  const url = new URL(entry.src, location.href);
  if (url.protocol !== 'app:' || url.hostname !== '-' || !/^\/assets\/348410\.[a-f0-9]+\.js$/.test(url.pathname)) return null;

  try {
    const { __webpack_require__: desktopModule } = await import(url.href);
    const settings = desktopModule('GaA7').appServices?.settings;
    const theme = desktopModule('J6j4').oKj?.theme;
    if (!settings || typeof theme?.key !== 'string') return null;
    // Use the same setting as the native Color mode radios, including their System value.
    if (mode !== undefined) await settings.write(theme.key, mode);
    const { configured, effective } = await settings.read(theme.key);
    const selected = configured ?? effective;
    return colorModes.includes(selected) ? selected : null;
  } catch {
    return null;
  }
}
