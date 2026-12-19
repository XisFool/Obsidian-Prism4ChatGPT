import ripple from '../vendor/prism/ripple-core.js';

const surfaceMarker = 'data-prism-windows-background';
const topMarker = 'data-prism-windows-top-band';
const footerMarker = 'data-prism-windows-thread-footer';
const baseColor = '--prism-windows-base';
const topHeight = '--prism-windows-top-height';
const blockedClick = 'button, a, input, select, textarea, label, [contenteditable], aside, summary, code, li, [role="button"], [role="menuitem"], [role="dialog"], [role="menu"], [role="listbox"], [role="tab"], [role="switch"], [data-prism-native-pets]';
const { cellWidth, cellHeight } = ripple.RIPPLE;
const darkGlowScales = { narrow: 0.72, standard: 1, wide: 1.28 };
const darkHorizonReaches = { narrow: 0.52, standard: 0.78, wide: 1.0 };
const targetFpsGaps = { '60': 15.2, '120': 7.5, '180': 4.8, native: 0 };
const strengthParams = {
  off: { alphaScale: 0.6, nebulaLiftScale: 0.4, auraLiftScale: 0.45, prismStrength: 0.62, radiusScale: 0.874, amplitudeScale: 0.55, duration: 0.28, loadWeight: 0.72, auraRadius: 196, skimmerGapMs: 32, skimmerMinSpeed: 340 },
  subtle: { alphaScale: 0.6, nebulaLiftScale: 0.4, auraLiftScale: 0.45, prismStrength: 0.62, radiusScale: 0.874, amplitudeScale: 0.55, duration: 0.28, loadWeight: 0.72, auraRadius: 196, skimmerGapMs: 32, skimmerMinSpeed: 340 },
  medium: { alphaScale: 0.85, nebulaLiftScale: 0.75, auraLiftScale: 0.75, prismStrength: 0.85, radiusScale: 0.95, amplitudeScale: 0.82, duration: 0.34, loadWeight: 0.88, auraRadius: 215, skimmerGapMs: 22, skimmerMinSpeed: 270 },
  full: { alphaScale: 1, nebulaLiftScale: 1, auraLiftScale: 1, prismStrength: 1, radiusScale: 1, amplitudeScale: 1, duration: 0.4, loadWeight: 1, auraRadius: 230, skimmerGapMs: 16, skimmerMinSpeed: 220 },
};

// Match the Prism4DSH conversation colors for the native scheme. The other
// scheme keeps the preset's tint while matching the host's text polarity.
const themes = {
  obsidian: {
    spectrum: 'default',
    dark: { base: '#0e0e11', ink: [146, 148, 156], wave: [214, 218, 228], glow: ['#316fb082', '#5a507958'] },
    light: { base: '#f4f3f7', ink: [91, 93, 111], wave: [101, 111, 154], glow: ['#6d7aaf75', '#8a72ab45'] },
  },
  warm: {
    spectrum: 'warm',
    dark: { base: '#141413', ink: [180, 174, 162], wave: [217, 119, 87], glow: ['#b6754e83', '#d6a25350'] },
    light: { base: '#f8f0e8', ink: [115, 86, 74], wave: [182, 82, 52], glow: ['#bf79477d', '#d5a16b50'] },
  },
  crystal: {
    spectrum: 'default',
    dark: { base: '#111925', ink: [121, 146, 181], wave: [103, 161, 255], glow: ['#426bbb8c', '#37aec257'] },
    light: { base: '#f4f7fb', ink: [85, 102, 130], wave: [37, 99, 235], glow: ['#5183df9c', '#5ebad968'] },
  },
  alabaster: {
    spectrum: 'warm',
    dark: { base: '#201915', ink: [171, 148, 129], wave: [227, 151, 112], glow: ['#b6563c83', '#ca936553'] },
    light: { base: '#f6f4ee', ink: [102, 92, 78], wave: [194, 89, 52], glow: ['#bd705686', '#d5a27c61'] },
  },
};

// Adapted 2026-12-12 from RMvdesi/obsidian-prism src/runtime/visual-accents.js
// (GPL-3.0-only). Use the host's own radius, padding and text layout.
const bubbleTones = {
  default: {
    dark: ['#c4deff6b, #8ebcf62e 12%, #dce6f813 36%, #dce6f808 70%, #e8b88624 90%, #f4ca9842',
      '#d6e6ff0c, #9ac2f805 26%, transparent 56%, #eeba8405'],
    light: ['#2563eb5c, #6366f126 14%, #0f172a0f 42%, #0f172a09 72%, #d9770626 90%, #e0823442',
      '#3b82f608, transparent 52%, #d9770605'],
  },
  warm: {
    dark: ['#f8e8d261, #e4ae8430 12%, #f5e8d612 36%, #f5e8d608 70%, #e2926629 90%, #f0a87847',
      '#fff0dc0b, #e0986c05 26%, transparent 56%, #d9775706'],
    light: ['#40668a52, #907a6224 14%, #2a20140f 42%, #2a201409 72%, #c2593429 90%, #c2593447',
      '#40668a07, transparent 52%, #c2593406'],
  },
  cobalt: {
    dark: ['#93c5fd70, #669df638 14%, #60a5fa16 38%, #3b82f60a 72%, #5cc6fc2e 90%, #93c5fd4a',
      '#93c5fd0e, #669df606 28%, transparent 58%, #5cc6fc06'],
    light: ['#2563eb66, #3b82f630 14%, #2563eb14 42%, #0f172a09 72%, #0284c72b 90%, #2563eb4a',
      '#2563eb0a, transparent 52%, #0284c706'],
  },
  iris: {
    dark: ['#ddd6fe70, #a58af838 14%, #a78bfa16 38%, #8b5cf60a 72%, #c084fc2e 90%, #ddd6fe4a',
      '#ddd6fe0e, #a58af806 28%, transparent 58%, #c084fc06'],
    light: ['#7c3aed66, #8b5cf630 14%, #7c3aed14 42%, #0f172a09 72%, #9333ea2b 90%, #7c3aed4a',
      '#7c3aed0a, transparent 52%, #9333ea06'],
  },
  amber: {
    dark: ['#fde68a6e, #f2b84b38 14%, #fbbf2416 38%, #f59e0b0a 72%, #ea580c2e 90%, #f6cb754a',
      '#fde68a0e, #f2b84b06 28%, transparent 58%, #f59e0b06'],
    light: ['#d9770666, #f59e0b30 14%, #d9770614 42%, #2a201409 72%, #ea580c2b 90%, #d977064a',
      '#d977060a, transparent 52%, #ea580c06'],
  },
  mono: {
    dark: ['#f4f6fa61, #d2d8e226 14%, #ffffff11 40%, #ffffff06 74%, #e2e6ee2e',
      '#f5f7fc0b, transparent 56%, #dce0e805'],
    light: ['#0f172a47, #4755691f 16%, #0f172a0e 44%, #0f172a08 76%, #0f172a38',
      '#0f172a07, transparent 56%, #0f172a05'],
  },
};

// Keep the middle stop on background-color so native message navigation
// can still animate its highlight through the transparent gradient center.
const bubbleFills = {
  default: { dark: ['#0f1015', '#121318, transparent 56%, #0e0f13'], light: ['#fafbfd', '#fff, transparent 60%, #f7f9fd'] },
  warm: { dark: ['#171614', '#1a1816, transparent 58%, #161513'], light: ['#fbf8f1', '#fffdf9, transparent 60%, #f8f5ec'] },
  mono: { dark: ['#0f1013', '#121316, transparent 58%, #0e0f12'], light: ['#fafbfd', '#fff, transparent 60%, #f6f7fa'] },
};

function bubbleCss(dark, base, spectrum, quiet) {
  const scheme = dark ? 'dark' : 'light';
  const [rim, sheen] = bubbleTones[spectrum][scheme];
  const [color, fill] = bubbleFills[spectrum === 'mono' ? 'mono' : base][scheme];
  return `
    @media screen and (forced-colors: none) {
      [${surfaceMarker}] [data-user-message-bubble][data-user-message-has-prompt]:not([class*="otherUserMessage-"]) {
        --user-message-background-luminance: initial;
        --color-text-user-message: var(--color-text, ${dark ? '#f2f2f5' : '#0f172a'});
        position: relative;
        isolation: isolate;
        background-color: ${color};
        background-image: linear-gradient(180deg, ${fill});
        box-shadow: ${dark ? 'inset 0 1px #ffffff0b, 0 6px 18px -12px #000000b8'
          : 'inset 0 1px #fff, 0 4px 14px -10px #1e3a8a14'};
        &::before, &::after {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          opacity: 0;
          transition: ${quiet ? 'none' : 'opacity 240ms cubic-bezier(.22,1,.36,1)'};
        }
        &::before {
          padding: 1px;
          background: linear-gradient(142deg, ${rim});
          mask: linear-gradient(black 0 0) content-box, linear-gradient(black 0 0);
          mask-composite: exclude;
        }
        &::after { background: linear-gradient(150deg, ${sheen}); }
        &:hover::before, &:hover::after { opacity: 1; }
      }
    }`;
}

export function createBackground() {
  const style = document.createElement('style');
  const baseStyle = `
    [${surfaceMarker}] { isolation: isolate; }
    [${topMarker}] {
      background-image: linear-gradient(var(${baseColor}) var(${topHeight}), transparent var(${topHeight})) !important;
      --app-shell-content-fade: linear-gradient(to bottom, var(${baseColor}), transparent);
    }
    [${footerMarker}], [${footerMarker}]::before, [${footerMarker}]::after,
    [${footerMarker}] > [aria-hidden="true"].absolute.pointer-events-none:is(.bg-surface, .from-surface) {
      background: transparent !important;
    }
  `;
  const layer = document.createElement('div');
  layer.dataset.prismWindowsRipples = '';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'absolute', inset: '0', zIndex: '-1', pointerEvents: 'none', overflow: 'hidden' });
  const glow = document.createElement('div');
  Object.assign(glow.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  layer.append(glow);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const events = new AbortController();
  const { signal } = events;
  let surface, placement, state, canvas, field, waves, horizonCanvas, horizon, palette, pointerState;
  let topBands = new Map();
  let threadFooter;
  let columns = 0, rows = 0, density = 0, frame = 0, lastFrame = 0, waveUntil = 0, lastInput = -Infinity, lastSkim = -Infinity;
  let force2d = false, horizon2d = false, quiet, sleepDirty = false, fixed = false, paletteKey = '';
  let canvasSize;
  let composingInput, lastPointer;

  function isDark() {
    const root = document.documentElement;
    if (root.classList.contains('dark') || root.dataset.theme === 'dark') return true;
    if (root.classList.contains('light') || root.dataset.theme === 'light') return false;
    return scheme.matches;
  }

  function updateTopBand(base, surfaceBox) {
    const workspace = base && surface.closest('[data-app-shell-workspace]');
    const titlebars = workspace?.querySelectorAll('[data-app-shell-titlebar]:has([data-app-shell-main-titlebar])') ?? [];
    const titlebar = [...titlebars].find(node => node.nextElementSibling?.contains(surface));
    const content = titlebar?.nextElementSibling;
    const next = new Map();
    function add(node, box) {
      const height = surfaceBox.top - box.top;
      if (height > 0 && height <= 120) next.set(node, height);
    }
    if (content) {
      const contentBox = content.getBoundingClientRect();
      add(content, contentBox);
      const main = surface.closest('[data-codex-history-swipe-page][data-app-shell-main-surface]');
      if (next.has(content) && main && main !== surface && content.contains(main)) {
        // The Codex main surface can paint over the content gradient. Its
        // separate backing also fills the strip above the main surface.
        add(main, main.getBoundingClientRect());
        const backings = workspace.querySelectorAll(':scope > [data-app-shell-surface-backing]');
        if (backings.length === 1) {
          const box = backings[0].getBoundingClientRect();
          if (Math.abs(box.left - contentBox.left) <= 1 && Math.abs(box.right - contentBox.right) <= 1) {
            add(backings[0], box);
          }
        }
      }
    }
    for (const node of topBands.keys()) {
      if (next.has(node)) continue;
      node.removeAttribute(topMarker);
      node.style.removeProperty(baseColor);
      node.style.removeProperty(topHeight);
    }
    for (const [node, height] of next) {
      node.setAttribute(topMarker, '');
      node.style.setProperty(baseColor, base);
      node.style.setProperty(topHeight, `${height}px`);
    }
    topBands = next;
  }

  function updateThreadFooter(enabled) {
    const contents = enabled && surface.matches('.thread-scroll-container') ? [...surface.children] : [];
    const footer = placement?.composer.closest('[data-thread-scroll-footer]');
    const column = contents.find(node => node.querySelector('[data-thread-user-message-navigation-content]'));
    const backdrop = column && footer?.querySelector('[data-thread-composer-backdrop]') &&
      contents.find(node => node.contains(footer) && node !== column);
    if (threadFooter && threadFooter !== backdrop) threadFooter.removeAttribute(footerMarker);
    threadFooter = backdrop || null;
    // Let the background show through the footer without masking the host's scroll column.
    if (threadFooter && !threadFooter.hasAttribute(footerMarker)) threadFooter.setAttribute(footerMarker, '');
  }

  function disposeField() {
    cancelAnimationFrame(frame);
    frame = lastFrame = waveUntil = 0;
    field?.dispose();
    canvas?.remove();
    canvas = field = waves = null;
  }

  function newField() {
    disposeField();
    canvas = document.createElement('canvas');
    canvas.dataset.prismGlyphField = '';
    canvas.width = Math.max(1, Math.round(columns * cellWidth * density));
    canvas.height = Math.max(1, Math.round(rows * cellHeight * density));
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    layer.append(canvas);
    waves = ripple.createWaveField(columns, rows);
    field = ripple.createGlyphField(canvas, columns, rows, waves, {
      prefer2D: force2d,
      onContextLost: () => { force2d = true; sleepDirty = true; refresh(); },
    });
  }

  function disposeHorizon() {
    horizon?.dispose();
    horizonCanvas?.remove();
    horizon = horizonCanvas = null;
  }

  function newHorizon() {
    horizonCanvas = document.createElement('canvas');
    horizonCanvas.dataset.prismHorizon = '';
    Object.assign(horizonCanvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    glow.append(horizonCanvas);
    horizon = ripple.mountBrandHorizonGlow(horizonCanvas, {
      prefer2D: horizon2d,
      onContextLost: () => {
        horizon2d = true;
        disposeHorizon();
        refresh();
      },
    });
  }

  function horizonOptions(now, dark, still) {
    const baseSpectrum = state.accentTone === 'follow'
      ? (dark && state.darkAuraStyle === 'neon' ? 'neon' : palette.spectrum)
      : state.accentTone;
    const reach = dark ? (darkHorizonReaches[state.darkGlowRange] ?? 0.78) : 0.65;
    const strength = state.ambientGlow / 100;
    return {
      dark: dark && state.darkAuraStyle === 'neon' && state.accentTone === 'follow' ? 2 : dark,
      strength: quiet ? Math.min(0.65, strength) : strength,
      ambientIntensity: strength,
      reach,
      spectrum: baseSpectrum,
      still,
      time: now,
    };
  }

  function refresh() {
    if (!surface?.isConnected || document.hidden) return;
    const box = surface.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;
    if (fixed) {
      Object.assign(layer.style, { left: `${box.left}px`, top: `${box.top}px`,
        width: `${box.width}px`, height: `${box.height}px` });
    }
    const nextColumns = Math.ceil(box.width / cellWidth);
    const nextRows = Math.ceil(box.height / cellHeight);
    const nextDensity = Math.max(0.75, Math.min(devicePixelRatio, 1.5, 1700 / box.width, 1050 / box.height));
    const nextQuiet = state.reducedMotion || (!state.ignoreReducedMotion && reduced.matches) || state.rippleStrength === 'off';
    const dark = isDark();
    const resolvedTheme = state.theme === 'auto' || state.theme === 'host'
      ? (dark ? 'obsidian' : 'crystal')
      : state.theme;
    const theme = themes[resolvedTheme];
    const paint = dark ? theme.dark : theme.light;
    const themed = state.theme !== 'host';
    updateTopBand(themed ? paint.base : null, box);
    updateThreadFooter(themed);
    const card = placement?.layout.getBoundingClientRect();
    const x = Math.round(card ? card.left + card.width / 2 - box.left : box.width / 2);
    const height = Math.round(Math.min(box.height * 0.32, Math.max(140, card ? box.bottom - card.top + 65 : 190)));
    const range = dark ? darkGlowScales[state.darkGlowRange] : 1;
    const [horizonColor, edge] = paint.glow;
    glow.style.opacity = state.ambientGlow / 100;
    glow.style.background = `radial-gradient(ellipse ${27 * range}% ${height}px at ${x}px 106%, ${edge}, transparent), radial-gradient(ellipse ${61 * range}% ${height}px at ${x}px 102%, ${horizonColor}, transparent)`;

    const geometryChanged = columns !== nextColumns || rows !== nextRows || density !== nextDensity;
    const motionChanged = quiet !== nextQuiet;
    const spectrum = state.accentTone === 'follow' ? theme.spectrum : state.accentTone;
    const params = strengthParams[state.rippleStrength] ?? strengthParams.medium;
    const nextPaletteKey = [
      state.theme === 'host' ? 'host' : 'themed',
      dark,
      paint.base,
      spectrum,
      state.ambientGlow,
      state.rippleStrength,
      state.darkAuraStyle,
      state.darkGlowRange,
    ].join(':');
    columns = nextColumns;
    rows = nextRows;
    density = nextDensity;
    quiet = nextQuiet;
    const hadPointer = Boolean(pointerState);
    if (quiet || !state.pointerAura || state.rippleTrigger === 'typing') clearPointer();
    const paletteChanged = motionChanged || nextPaletteKey !== paletteKey;
    if (paletteChanged) {
      style.textContent = baseStyle + (themed && state.ambientGlow > 0
        ? bubbleCss(dark, theme.spectrum, spectrum, quiet) : '');
      paletteKey = nextPaletteKey;
      layer.style.backgroundColor = state.theme === 'host' ? 'transparent' : paint.base;
      const spectrumCode = ripple.resolveHorizonSpectrumCode(spectrum);
      const wave = state.accentTone === 'follow'
        ? paint.wave
        : ripple.spectrumRgb(0.55, [0, 0, 0], dark, spectrumCode).map(Math.round);
      palette = {
        dark,
        ink: paint.ink,
        wave,
        spectrum,
        spectrumCode,
        conv: true,
        ambientIntensity: state.ambientGlow / 100,
        alphaScale: params.alphaScale,
        nebulaLiftScale: params.nebulaLiftScale,
        auraLiftScale: params.auraLiftScale,
        prismStrength: params.prismStrength,
        aura: pointerState ?? null,
      };
    }
    // The preview, file notification and acknowledgment can describe the same
    // frame. Layout above still follows the host, even when neither canvas changes.
    const horizonDpr = ripple.resolveHorizonDpr(devicePixelRatio, 0.72, document);
    const size = [box.width, box.height, horizonDpr].join(':');
    if (field && horizon && !sleepDirty && !geometryChanged && !paletteChanged &&
        !hadPointer && !frame && !lastFrame && size === canvasSize) return;
    canvasSize = size;
    // A new palette is draw data. Keep the existing GPU resources and live waves.
    if (!field || geometryChanged || motionChanged || sleepDirty) {
      sleepDirty = false;
      newField();
    }
    if (!horizon) newHorizon();
    horizon.resize(box.width, box.height, horizonDpr);
    const now = performance.now();
    const still = !lastFrame;
    field.invalidate();
    field.draw(now, palette, still);
    if (state.ambientGlow === 0) horizon.clear();
    else if (still) horizon.drawStaticSnapshot(now, horizonOptions(now, dark, true));
    else horizon.draw(now, horizonOptions(now, dark, false));
  }

  function advance(now) {
    frame = 0;
    if (!field || quiet || document.hidden || !surface?.isConnected) return;
    const gap = targetFpsGaps[state.targetFps] ?? 0;
    if (gap > 0 && lastFrame && now - lastFrame < gap) {
      frame = requestAnimationFrame(advance);
      return;
    }
    if (now >= waveUntil && !field.busy()) {
      const settling = Boolean(lastFrame);
      lastFrame = 0;
      field.invalidate();
      field.draw(now, palette, true);
      if (settling && state.ambientGlow > 0) horizon?.drawStaticSnapshot(now, horizonOptions(now, palette.dark, true));
      return;
    }
    waves.advance(lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 1 / 60, 12);
    lastFrame = now;
    field.draw(now, palette, false);
    if (state.ambientGlow > 0) horizon?.draw(now, horizonOptions(now, palette.dark, false));
    frame = requestAnimationFrame(advance);
  }

  function disturb(x, y, typing) {
    if (!field || quiet || document.hidden) return;
    const box = surface.getBoundingClientRect();
    if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return;
    const params = strengthParams[state.rippleStrength] ?? strengthParams.medium;
    waveUntil = performance.now() + 3800;
    const pulse = typing
      ? { radiusScale: 0.56, amplitudeScale: (palette.dark ? 0.28 : 0.40) * params.amplitudeScale, duration: 0.24, frequency: 6, loadWeight: 0.32 }
      : { radiusScale: params.radiusScale, amplitudeScale: params.amplitudeScale, duration: params.duration, loadWeight: params.loadWeight };
    waves.disturb((x - box.left) * columns / box.width, (y - box.top) * rows / box.height, pulse);
    if (!frame) frame = requestAnimationFrame(advance);
  }

  function move(event) {
    if (!field || quiet || document.hidden || !state?.pointerAura || state?.rippleTrigger === 'typing') return;
    const target = event.target;
    if (!(target instanceof Element) || !surface?.contains(target) || target.closest(blockedClick) || placement?.layout.contains(target)) {
      leavePointer();
      return;
    }
    const box = surface.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    if (x < 0 || x >= box.width || y < 0 || y >= box.height) {
      leavePointer();
      return;
    }
    const params = strengthParams[state.rippleStrength] ?? strengthParams.medium;
    const now = performance.now();
    pointerState = { active: true, x, y, radius: params.auraRadius, strength: 1 };
    palette.aura = pointerState;
    let speed = 0;
    if (lastPointer && now > lastPointer.time) {
      const dist = Math.hypot(event.clientX - lastPointer.x, event.clientY - lastPointer.y);
      speed = (dist * 1000) / Math.max(4, now - lastPointer.time);
    }
    lastPointer = { x: event.clientX, y: event.clientY, time: now };
    if (speed >= params.skimmerMinSpeed && now - lastSkim >= params.skimmerGapMs) {
      lastSkim = now;
      const speedNorm = Math.min(1, (speed - params.skimmerMinSpeed) / 900);
      waves.skimmer(x * columns / box.width, y * rows / box.height, speedNorm);
      waveUntil = Math.max(waveUntil, now + 2600);
    }
    if (!frame) frame = requestAnimationFrame(advance);
  }

  function click(event) {
    if (state?.rippleTrigger === 'typing') return;
    const target = event.target;
    if (event.isTrusted && event.button === 0 && target instanceof Element && surface?.contains(target) &&
        !target.closest(blockedClick) && !placement?.layout.contains(target) &&
        !target.closest('p, h1, h2, h3, pre, [data-message-author-role]')) disturb(event.clientX, event.clientY, false);
  }

  function type(event) {
    const editor = placement?.editor;
    if (state?.rippleTrigger === 'click' || !editor?.contains(event.target)) return;
    if (event.type === 'compositionend') {
      // Chromium can report an untrusted compositionend after trusted IME input.
      const matchesInput = composingInput?.editor === editor && composingInput.data === event.data;
      composingInput = null;
      if (!event.data || (!event.isTrusted && !matchesInput)) return;
    } else {
      if (!event.isTrusted) return;
      if (event.inputType?.startsWith('delete')) return;
      composingInput = event.isComposing ? { editor, data: event.data } : null;
      if (event.isComposing) return;
    }
    const now = performance.now();
    if (now - lastInput < 95) return;
    lastInput = now;
    const selection = getSelection();
    const caret = selection?.rangeCount && editor.contains(selection.anchorNode)
      ? selection.getRangeAt(0).getBoundingClientRect() : null;
    const rect = editor.getBoundingClientRect();
    disturb(caret?.height ? caret.left : rect.left + 18, placement.layout.getBoundingClientRect().top - 5, true);
  }

  function clearPointer() {
    pointerState = null;
    lastPointer = null;
    if (palette) palette.aura = null;
  }

  function leavePointer() {
    const hadPointer = Boolean(pointerState);
    clearPointer();
    if (hadPointer && !frame) frame = requestAnimationFrame(advance);
  }

  const resize = new ResizeObserver(refresh);
  window.addEventListener('scroll', event => {
    if (fixed && surface && event.target !== surface && event.target.contains?.(surface)) refresh();
  }, { capture: true, passive: true, signal });
  window.addEventListener('pointermove', move, { capture: true, passive: true, signal });
  window.addEventListener('pointerdown', click, { capture: true, passive: true, signal });
  window.addEventListener('pointerout', event => {
    if (!event.relatedTarget) leavePointer();
  }, { signal });
  window.addEventListener('blur', leavePointer, { signal });
  document.addEventListener('input', type, { capture: true, signal });
  document.addEventListener('compositionend', type, { capture: true, signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = lastFrame = 0;
      clearPointer();
      sleepDirty = true;
    } else refresh();
  }, { signal });
  reduced.addEventListener('change', refresh, { signal });
  scheme.addEventListener('change', refresh, { signal });

  function detach() {
    resize.disconnect();
    disposeField();
    disposeHorizon();
    clearPointer();
    paletteKey = '';
    layer.remove();
    style.remove();
    updateTopBand(null);
    updateThreadFooter(false);
    surface?.removeAttribute(surfaceMarker);
    surface = null;
  }

  return {
    isDark,
    update(next, nextPlacement, preferences) {
      state = preferences;
      if (!state.backgroundRipples) next = null;
      if (placement?.editor !== nextPlacement?.editor || !next || state.rippleTrigger === 'click') composingInput = null;
      if (placement?.layout !== nextPlacement?.layout) {
        if (placement?.layout) resize.unobserve(placement.layout);
        if (nextPlacement?.layout && next === surface) resize.observe(nextPlacement.layout);
      }
      placement = nextPlacement;
      if (next !== surface) {
        detach();
        surface = next;
        if (surface) {
          // A positioned native surface would change the containing block of its existing children.
          fixed = getComputedStyle(surface).position === 'static';
          Object.assign(layer.style, { position: fixed ? 'fixed' : 'absolute', inset: fixed ? 'auto' : '0', width: '', height: '' });
          surface.setAttribute(surfaceMarker, '');
          (document.head ?? document.documentElement).append(style);
          if (surface.matches('.thread-scroll-container') && surface.firstElementChild) {
            // The host's virtualized list uses its first child to calculate scroll compensation.
            surface.insertBefore(layer, surface.firstElementChild.nextSibling);
          } else {
            surface.prepend(layer);
          }
          resize.observe(surface);
          if (placement?.layout) resize.observe(placement.layout);
        }
      }
      refresh();
    },
    dispose() { events.abort(); detach(); },
  };
}
