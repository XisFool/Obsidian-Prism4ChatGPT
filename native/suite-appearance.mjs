// Palette values follow Prism4DSH 0.3.4's GPL-3.0-only appearance; this
// adapter owns only its marked nodes and never edits the host's input value.
const palettes = Object.freeze({
  obsidian: { scheme: 'dark', surface: '#0E0E11', secondary: '#141418', tertiary: '#1C1C22', elevated: '#17181E',
    text: '#F2F2F5', muted: '#C4C4CE', faint: '#8A8A98', border: 'rgba(218,228,255,.12)', accent: '#669DF6',
    card: '#14151AF7', cardBorder: '#DAE4FF0D', sheen: 'linear-gradient(172deg,#FFFFFF0C,#A0B9F504 36%,#0A0B1033)',
    shadow: 'inset 0 1px 0 #FFFFFF18,0 1px 2px #00000070,0 8px 20px -6px #0000007A,0 20px 44px -14px #0000009E', ink: [146,148,156] },
  warm: { scheme: 'dark', surface: '#141413', secondary: '#1B1A18', tertiary: '#22201D', elevated: '#201E1B',
    text: '#F2EFE9', muted: '#CEC8BC', faint: '#A39E93', border: 'rgba(245,240,230,.13)', accent: '#D97757',
    card: '#1C1B19F7', cardBorder: '#F5F0E60E', sheen: 'linear-gradient(172deg,#FFF8EC0B,#D9775704 38%,#100F0D33)',
    shadow: 'inset 0 1px 0 #FFFFFF18,0 1px 2px #00000070,0 10px 28px -6px #00000080', ink: [180,174,162] },
  crystal: { scheme: 'light', surface: '#F4F7FB', secondary: '#E8EEF6', tertiary: '#E9EFF8', elevated: '#FFFFFF',
    text: '#0F172A', muted: '#334155', faint: '#4B5B73', border: 'rgba(15,23,42,.15)', accent: '#2563EB',
    card: '#FFFFFF', cardBorder: '#0F172A1C', sheen: 'linear-gradient(176deg,#FFFFFFF5,#F1F6FF8C)',
    shadow: 'inset 0 1px 0 #FFFFFFF0,0 1px 3px #0F172A0F,0 10px 28px -6px #1E3A8A1A,0 0 0 1px #0F172A14', ink: [85,102,130] },
  alabaster: { scheme: 'light', surface: '#F6F4EE', secondary: '#EBE6DC', tertiary: '#EFECE3', elevated: '#FFFFFF',
    text: '#1C1814', muted: '#3F3830', faint: '#574F45', border: 'rgba(42,32,20,.16)', accent: '#C25934',
    card: '#FFFFFF', cardBorder: '#2A20141D', sheen: 'linear-gradient(176deg,#FFFFFFF7,#FAF6EE94)',
    shadow: 'inset 0 1px 0 #FFFFFFF0,0 1px 3px #2A20140F,0 10px 26px -6px #4434201A,0 0 0 1px #2A201413', ink: [102,92,78] },
});

const styleBase = `
html[data-prism-appearance], html[data-prism-appearance] body {
  color-scheme:var(--prism-appearance-scheme) !important;
  --color-surface:var(--prism-appearance-surface) !important;
  --color-surface-secondary:var(--prism-appearance-secondary) !important;
  --color-surface-tertiary:var(--prism-appearance-tertiary) !important;
  --color-surface-elevated:var(--prism-appearance-elevated) !important;
  --color-surface-elevated-secondary:var(--prism-appearance-tertiary) !important;
  --color-text:var(--prism-appearance-text) !important;
  --color-text-primary:var(--prism-appearance-text) !important;
  --color-text-composer-primary:var(--prism-appearance-text) !important;
  --color-text-secondary:var(--prism-appearance-muted) !important;
  --color-text-tertiary:var(--prism-appearance-faint) !important;
  --color-border:var(--prism-appearance-border) !important;
  --color-border-default:var(--prism-appearance-border) !important;
  --color-border-subtle:var(--prism-appearance-border) !important;
  --color-text-accent:var(--prism-appearance-accent) !important;
}
html[data-prism-appearance] body { background-color:var(--prism-appearance-surface) !important; color:var(--prism-appearance-text); }
html[data-prism-appearance] [data-prism-appearance-composer] {
  border-radius:var(--prism-appearance-radius) !important;
  background-color:var(--prism-appearance-card) !important;
  background-image:var(--prism-appearance-sheen) !important;
  border:1px solid var(--prism-appearance-card-border) !important;
  box-shadow:var(--prism-appearance-shadow) !important;
  transition:border-color .18s ease,box-shadow .18s ease !important;
}
html[data-prism-appearance] [data-prism-appearance-composer]:focus-within {
  border-color:color-mix(in srgb,var(--prism-appearance-accent) 38%,var(--prism-appearance-card-border)) !important;
}
html[data-prism-appearance] [data-prism-appearance-editor] {
  font-size:14px !important; line-height:22px !important;
}
html[data-prism-appearance][data-prism-appearance-compact] [data-prism-appearance-editor] {
  padding-block:4px !important;
}
html[data-prism-appearance][data-prism-appearance-codefont="jetbrains"] main :is(pre,code) {
  font-family:"JetBrains Mono",monospace !important;
}
html[data-prism-appearance][data-prism-appearance-codefont="cascadia"] main :is(pre,code) {
  font-family:"Cascadia Code",monospace !important;
}
html[data-prism-appearance][data-prism-appearance-codefont="sfmono"] main :is(pre,code) {
  font-family:"SF Mono",Consolas,monospace !important;
}
html[data-prism-appearance][data-prism-appearance-ligatures] main :is(pre,code) {
  font-variant-ligatures:common-ligatures contextual !important;
}
html[data-prism-appearance] [data-prism-appearance-caret] { caret-color:transparent !important; }
[data-prism-appearance-layer], [data-prism-appearance-rim], [data-prism-appearance-caret-layer],
[data-prism-appearance-wallpaper] { position:fixed; pointer-events:none !important; user-select:none !important; }
[data-prism-appearance-layer] { z-index:2; }
[data-prism-appearance-wallpaper] { z-index:1; object-fit:cover; opacity:.12; }
[data-prism-appearance-rim] { z-index:3; box-sizing:border-box; border:1px solid transparent;
  background:radial-gradient(240px circle at var(--prism-rim-x,-9999px) var(--prism-rim-y,-9999px),
    #FFFFFFF0,var(--prism-appearance-accent) 24%,#9B72CB 50%,#EA4335 75%,#FBBC04 92%,transparent) border-box,
    linear-gradient(90deg,#4285F480,#9B72CB80 24%,#EA433580 39%,#FBBC0480 52%,transparent 70%) border-box;
  mask:linear-gradient(#000 0 0) padding-box,linear-gradient(#000 0 0); mask-composite:exclude;
  opacity:.55; transition:opacity .18s ease; }
[data-prism-appearance-caret-layer] { z-index:4; width:1.5px; background:var(--prism-appearance-accent);
  transition:left .09s ease,top .09s ease,height .09s ease; }
`;

function finite(value, fallback, min, max) {
  return Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
}

function colorChannels(value) {
  const n = Number.parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Prism's field uses a 7 x 15 grid of 10px alphanumeric glyphs.
const glyphs = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function glyphHash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function glyphAt(column, row, tick) {
  const digit = glyphHash(column * 7 + tick * 13, row * 11 + tick * 3) < .3;
  const pick = glyphHash(column * 131 + tick, row * 197 + tick * 7);
  return glyphs[digit ? Math.floor(pick * 10) : 10 + Math.floor(pick * 52)];
}

function openWallpaperStore() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('本地壁纸存储不可用'));
    const request = globalThis.indexedDB.open('prism-native-appearance', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('media');
    request.onerror = () => reject(request.error || new Error('无法打开本地壁纸存储'));
    request.onsuccess = () => resolve(request.result);
  });
}

async function wallpaperStore(action, value) {
  const db = await openWallpaperStore();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('media', action === 'get' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('media');
      const request = action === 'get' ? store.get('wallpaper') : action === 'put' ? store.put(value, 'wallpaper') : store.delete('wallpaper');
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('壁纸存储失败'));
    });
  } finally { db.close(); }
}

/** Install reversible appearance effects for one validated native composer. */
export function createAppearance() {
  const doc = document;
  const win = window;
  const root = doc.documentElement;
  const dark = win.matchMedia('(prefers-color-scheme: dark)');
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
  const style = doc.createElement('style');
  style.setAttribute('data-prism-appearance-style', '');
  doc.head.append(style);
  const layer = doc.createElement('canvas');
  layer.setAttribute('data-prism-appearance-layer', '');
  layer.setAttribute('aria-hidden', 'true');
  layer.hidden = true;
  const rim = doc.createElement('div');
  rim.setAttribute('data-prism-appearance-rim', '');
  rim.setAttribute('aria-hidden', 'true');
  rim.hidden = true;
  const caret = doc.createElement('div');
  caret.setAttribute('data-prism-appearance-caret-layer', '');
  caret.setAttribute('aria-hidden', 'true');
  caret.hidden = true;
  doc.body.append(layer, rim, caret);
  const context = layer.getContext('2d');
  const glyphLayer = doc.createElement('canvas');
  const glyphContext = glyphLayer.getContext('2d');
  let glyphKey = '';
  let settings = {}, current = null, surface = null, geometry = null, frame = 0, timer = 0, caretFrame = 0;
  let disposed = false, composing = false, waves = [], rimVisible = false, resizeObserver = null;
  let wallpaper = null, wallpaperUrl = null, wallpaperRevision = 0, wallpaperRequested = false;
  const originalRoot = new Map();
  const marks = new Map();

  function ownRoot(name, value) {
    if (!originalRoot.has(name)) originalRoot.set(name, root.getAttribute(name));
    if (value === null) root.removeAttribute(name); else if (root.getAttribute(name) !== value) root.setAttribute(name, value);
  }
  function mark(node, name, value = '') {
    if (!node) return;
    let saved = marks.get(node);
    if (!saved) marks.set(node, saved = new Map());
    if (!saved.has(name)) saved.set(name, node.getAttribute(name));
    if (value === null) node.removeAttribute(name); else if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
  function unmark(node) {
    const saved = marks.get(node);
    if (!saved) return;
    for (const [name, value] of saved) {
      if (value === null) node.removeAttribute(name); else node.setAttribute(name, value);
    }
    marks.delete(node);
  }
  function reducedMotion() { return reduced.matches || settings.reducedMotion === true || settings.motion === false; }
  function selectedPalette() {
    const requested = settings.theme === 'auto' || !palettes[settings.theme]
      ? (dark.matches ? 'obsidian' : 'crystal') : settings.theme;
    return { name: requested, ...palettes[requested] };
  }
  function accent() {
    return typeof settings.accent === 'string' && /^#[0-9a-f]{6}$/i.test(settings.accent)
      ? settings.accent : selectedPalette().accent;
  }
  function applyStyle() {
    const p = selectedPalette();
    const radius = ({ compact: '6px', standard: '10px', rounded: '14px' })[settings.radius] || '10px';
    const dynamic = `\nhtml[data-prism-appearance] { --prism-appearance-scheme:${p.scheme}; --prism-appearance-surface:${p.surface};
      --prism-appearance-secondary:${p.secondary}; --prism-appearance-tertiary:${p.tertiary}; --prism-appearance-elevated:${p.elevated};
      --prism-appearance-text:${p.text}; --prism-appearance-muted:${p.muted}; --prism-appearance-faint:${p.faint};
      --prism-appearance-border:${p.border}; --prism-appearance-accent:${accent()}; --prism-appearance-radius:${radius};
      --prism-appearance-card:${p.card}; --prism-appearance-card-border:${p.cardBorder};
      --prism-appearance-sheen:${p.sheen}; --prism-appearance-shadow:${p.shadow}; }`;
    const css = styleBase + dynamic;
    if (style.textContent !== css) style.textContent = css;
    ownRoot('data-prism-appearance', current ? p.name : null);
    ownRoot('data-prism-appearance-compact', current && settings.compactComposer ? '' : null);
    ownRoot('data-prism-appearance-codefont', current && ['jetbrains','cascadia','sfmono'].includes(settings.codeFont) ? settings.codeFont : null);
    ownRoot('data-prism-appearance-ligatures', current && settings.codeLigatures ? '' : null);
  }
  function chooseSurface(composer) {
    const candidate = composer.closest('main,[data-conversation-content],[class*="ThreadView"],[class*="ConversationView"]');
    const rect = candidate?.getBoundingClientRect();
    return rect && rect.width > 0 && rect.height >= 180 ? candidate : null;
  }
  function measure() {
    if (!current) { geometry = null; layer.hidden = true; rim.hidden = true; if (wallpaper) wallpaper.hidden = true; return; }
    const card = current.layout.getBoundingClientRect();
    let r = surface?.getBoundingClientRect();
    if (!r || r.width <= 0 || r.height <= 0) {
      const left = Math.max(0, card.left - 80), right = Math.min(win.innerWidth, card.right + 80);
      r = { left, top: 0, right, bottom: win.innerHeight };
    }
    const left = Math.max(0, r.left), top = Math.max(0, r.top);
    const right = Math.min(win.innerWidth, r.right), bottom = Math.min(win.innerHeight, r.bottom);
    if (right <= left || bottom <= top) { geometry = null; layer.hidden = true; rim.hidden = true; if (wallpaper) wallpaper.hidden = true; return; }
    const ratio = Math.min(1.5, Math.max(1, win.devicePixelRatio || 1));
    geometry = { left, top, width: right - left, height: bottom - top, card, ratio };
    Object.assign(layer.style, { left: `${left}px`, top: `${top}px`, width: `${geometry.width}px`, height: `${geometry.height}px` });
    const width = Math.ceil(geometry.width * ratio), height = Math.ceil(geometry.height * ratio);
    if (layer.width !== width || layer.height !== height) { layer.width = width; layer.height = height; glyphKey = ''; }
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    Object.assign(rim.style, { left: `${card.left}px`, top: `${card.top}px`, width: `${card.width}px`, height: `${card.height}px`,
      borderRadius: 'var(--prism-appearance-radius)' });
    rim.hidden = !settings.rim || finite(settings.ambient, 100, 0, 100) === 0;
    layer.hidden = false;
    if (wallpaper) {
      Object.assign(wallpaper.style, { left: `${left}px`, top: `${top}px`, width: `${geometry.width}px`, height: `${geometry.height}px` });
      wallpaper.hidden = false;
    }
  }
  function rippleStrength() {
    return current?.activeId ? ({ off: 0, subtle: .6, medium: .85, full: 1 })[settings.convRipple || 'subtle'] ?? .6
      : settings.homeRipple === false ? 0 : 1;
  }
  function glow(ctx, x, y, size, rgb, opacity) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, size));
    gradient.addColorStop(0, `rgba(${rgb.join(',')},${opacity})`);
    gradient.addColorStop(1, `rgba(${rgb.join(',')},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(x-size, y-size, size*2, size*2);
  }
  function drawGlyphField(now, p, strength, amount) {
    if (!glyphContext || !geometry || !amount || !strength) return;
    const { width, height, ratio } = geometry;
    const tick = reducedMotion() ? 0 : Math.floor(now / 500);
    const key = `${layer.width}/${layer.height}/${p.name}/${strength}/${amount}/${tick}`;
    if (key !== glyphKey) {
      glyphKey = key;
      glyphLayer.width = layer.width; glyphLayer.height = layer.height;
      glyphContext.setTransform(ratio, 0, 0, ratio, 0, 0);
      glyphContext.font = '10px ui-monospace,Consolas,monospace';
      glyphContext.textBaseline = 'middle';
      const advance = glyphContext.measureText('0').width || 7;
      glyphContext.scale(7 / advance, 1);
      const columns = Math.ceil(width / 7), rows = Math.ceil(height / 15);
      const alpha = (p.scheme === 'dark' ? .13 : .172 * .72) * strength * amount;
      for (let row = 0; row < rows; row++) {
        const bands = ['', '', '', ''];
        for (let column = 0; column < columns; column++) {
          const edge = Math.min(1, (column + 1) / 6, (columns - column) / 6, (row + 1) / 4, (rows - row) / 4);
          const cloud = .55 + .25 * Math.sin(column * .11 + row * .16) + .2 * Math.cos(column * .07 - row * .14);
          const band = Math.max(0, Math.min(3, Math.floor(cloud * edge * 4)));
          const char = glyphAt(column, row, tick);
          for (let i = 0; i < bands.length; i++) bands[i] += i === band ? char : ' ';
        }
        for (let i = 0; i < bands.length; i++) {
          glyphContext.fillStyle = `rgba(${p.ink.join(',')},${alpha * (.28 + i * .18)})`;
          glyphContext.fillText(bands[i], 0, row * 15 + 7.5);
        }
      }
    }
    context.drawImage(glyphLayer, 0, 0, width, height);
    if (!waves.length) return;
    context.save();
    context.font = '10px ui-monospace,Consolas,monospace';
    context.textBaseline = 'middle';
    const advance = context.measureText('0').width || 7;
    context.scale(7 / advance, 1);
    const columns = Math.ceil(width / 7), rows = Math.ceil(height / 15);
    const waveColor = p.name === 'obsidian' ? [214,218,228] : colorChannels(accent());
    for (let row = 0; row < rows; row++) {
      const y = row * 15 + 7.5, bands = ['', '', '', ''];
      for (let column = 0; column < columns; column++) {
        const x = column * 7 + 3.5;
        let power = 0;
        for (const wave of waves) {
          const age = now - wave.at, radius = age * .24;
          if (Math.abs(x - wave.x) > radius + 28 || Math.abs(y - wave.y) > radius + 28) continue;
          power = Math.max(power, Math.max(0, 1 - Math.abs(Math.hypot(x - wave.x, y - wave.y) - radius) / 28) * (1 - age / 1800));
        }
        const band = power > .05 ? Math.min(3, Math.floor(power * 4)) : -1;
        const char = band < 0 ? ' ' : glyphAt(column, row, tick);
        for (let i = 0; i < bands.length; i++) bands[i] += i === band ? char : ' ';
      }
      for (let i = 0; i < bands.length; i++) {
        context.fillStyle = `rgba(${waveColor.join(',')},${(.04 + i * .045) * amount * strength})`;
        context.fillText(bands[i], 0, y);
      }
    }
    context.restore();
  }
  function draw(now) {
    frame = 0;
    if (disposed || !current || !geometry || !context || doc.hidden) return;
    const { width, height, left, top, card } = geometry;
    context.clearRect(0, 0, width, height);
    context.save();
    context.beginPath();
    context.rect(0, 0, width, height);
    context.rect(card.left-left, card.top-top, card.width, card.height);
    context.clip('evenodd');
    const strength = finite(settings.ambient, 100, 0, 100) / 100;
    const level = ({ subtle: .45, balanced: .7, vivid: 1 })[settings.darkAura] || .7;
    const p = selectedPalette(), rgb = colorChannels(accent());
    const phase = reducedMotion() ? 0 : now / 9000;
    if (strength > 0) {
      const opacity = strength * level * (p.scheme === 'dark' ? .22 : .075);
      const horizon = current.activeId ? height * 1.01 : Math.min(height, Math.max(0, card.bottom - top + height * .07));
      context.save();
      context.translate(0, horizon);
      context.scale(1, current.activeId ? .32 : .58);
      if (settings.darkAuraStyle === 'neon') {
        glow(context, width*.25 + Math.sin(phase)*width*.04, 0, width*.46, rgb, opacity);
        glow(context, width*.73 - Math.sin(phase*.7)*width*.04, 0, width*.4, [151,87,226], opacity*.8);
      } else {
        glow(context, width*.34 + Math.sin(phase)*width*.025, 0, width*.5, rgb, opacity);
        glow(context, width*.68 - Math.sin(phase*.8)*width*.025, 0, width*.43,
          p.name === 'obsidian' ? [92,198,252] : rgb, opacity*.7);
      }
      context.restore();
    }
    const amount = rippleStrength();
    waves = strength > 0 && amount > 0 ? waves.filter(w => now - w.at < 1800) : [];
    drawGlyphField(now, p, strength, amount);
    context.restore();
    if (!reducedMotion() && strength > 0) {
      const fps = settings.targetFps === 'native' ? 0 : finite(settings.targetFps, 180, 1, 240);
      const waveGap = current.activeId ? ({ subtle: 32, medium: 22, full: 16 })[settings.convRipple || 'subtle'] || 32 : 16;
      const delay = Math.max(fps ? 1000 / fps : 0, waves.length ? waveGap : 110);
      timer = win.setTimeout(() => { timer = 0; wake(); }, delay);
    }
  }
  function wake() {
    if (disposed || !current || doc.hidden || !geometry) return;
    if (timer) { win.clearTimeout(timer); timer = 0; }
    if (!frame) frame = win.requestAnimationFrame(draw);
  }
  function pulse(clientX, clientY) {
    if (!geometry || reducedMotion() || !rippleStrength() || finite(settings.ambient, 100, 0, 100) === 0) return;
    const x = clientX - geometry.left, y = clientY - geometry.top;
    if (x < 0 || y < 0 || x > geometry.width || y > geometry.height) return;
    waves.push({ x, y, at: win.performance.now() });
    if (waves.length > 8) waves.shift();
    wake();
  }
  function hideCaret() {
    caret.hidden = true;
    if (current?.editor) mark(current.editor, 'data-prism-appearance-caret', null);
  }
  function syncCaret() {
    caretFrame = 0;
    const editor = current?.editor;
    if (!editor || !settings.smoothCaret || reducedMotion() || composing || doc.hidden ||
        !(doc.activeElement === editor || editor.contains(doc.activeElement))) return hideCaret();
    const selection = doc.getSelection();
    if (!selection?.rangeCount || !selection.isCollapsed || !selection.focusNode || !editor.contains(selection.focusNode)) return hideCaret();
    const range = selection.getRangeAt(0).cloneRange();
    range.collapse(false);
    const rect = range.getBoundingClientRect();
    if (!rect || !Number.isFinite(rect.left) || !Number.isFinite(rect.top) || rect.height < 1 || rect.left < 0 || rect.top < 0 ||
        rect.left > win.innerWidth || rect.top > win.innerHeight) return hideCaret();
    Object.assign(caret.style, { left: `${rect.left}px`, top: `${rect.top}px`, height: `${rect.height}px` });
    caret.hidden = false;
    mark(editor, 'data-prism-appearance-caret', '');
  }
  function queueCaret() {
    if (caretFrame) win.cancelAnimationFrame(caretFrame);
    caretFrame = win.requestAnimationFrame(syncCaret);
  }
  function input(event) {
    if (!current || event.isComposing || composing || event.inputType?.startsWith('delete')) return;
    const selection = doc.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    if (range && current.editor.contains(selection.focusNode)) {
      range.collapse(false);
      const rect = range.getBoundingClientRect();
      if (rect?.height > 0) pulse(rect.left, rect.top + rect.height/2);
    }
    queueCaret();
  }
  function compositionStart() { composing = true; hideCaret(); }
  function compositionEnd(event) { composing = false; input(event); queueCaret(); }
  function pointerMove(event) {
    if (!current || !settings.rim || reducedMotion()) return;
    const r = current.layout.getBoundingClientRect();
    rim.style.setProperty('--prism-rim-x', `${event.clientX-r.left}px`);
    rim.style.setProperty('--prism-rim-y', `${event.clientY-r.top}px`);
    if (!rimVisible) { rim.style.opacity = '1'; rimVisible = true; }
  }
  function pointerLeave() {
    rim.style.opacity = '.55';
    rim.style.removeProperty('--prism-rim-x'); rim.style.removeProperty('--prism-rim-y');
    rimVisible = false;
  }
  function pointerDown(event) {
    if (!current || !geometry || !event.target || current.layout.contains(event.target) ||
        event.target.closest?.('button,a,input,textarea,select,[contenteditable="true"],[role="menu"],[role="dialog"]')) return;
    pulse(event.clientX, event.clientY);
  }
  function playback() {
    if (wallpaper?.tagName !== 'VIDEO') return;
    if (doc.hidden || reducedMotion()) wallpaper.pause(); else wallpaper.play().catch(() => {});
  }
  function removeWallpaper() {
    if (wallpaper?.tagName === 'VIDEO') wallpaper.pause();
    wallpaper?.remove(); wallpaper = null;
    if (wallpaperUrl) URL.revokeObjectURL(wallpaperUrl);
    wallpaperUrl = null;
  }
  async function refreshWallpaper() {
    const revision = ++wallpaperRevision;
    removeWallpaper();
    if (disposed || !current || !settings.wallpaper) return;
    const file = await wallpaperStore('get').catch(() => null);
    if (!file || revision !== wallpaperRevision || disposed || !current) return;
    if (!/^(image|video)\//.test(file.type)) return;
    wallpaperUrl = URL.createObjectURL(file);
    wallpaper = doc.createElement(file.type.startsWith('video/') ? 'video' : 'img');
    wallpaper.setAttribute('data-prism-appearance-wallpaper', '');
    wallpaper.setAttribute('aria-hidden', 'true');
    if (wallpaper.tagName === 'VIDEO') { wallpaper.loop = true; wallpaper.muted = true; wallpaper.playsInline = true; }
    wallpaper.src = wallpaperUrl;
    doc.body.append(wallpaper);
    measure(); playback();
  }
  function detach() {
    if (!current) return;
    current.editor.removeEventListener('input', input);
    current.editor.removeEventListener('compositionstart', compositionStart);
    current.editor.removeEventListener('compositionend', compositionEnd);
    current.layout.removeEventListener('pointermove', pointerMove);
    current.layout.removeEventListener('pointerleave', pointerLeave);
    unmark(current.editor); unmark(current.layout);
    resizeObserver?.disconnect(); resizeObserver = null;
    current = null; surface = null; waves = []; composing = false;
    hideCaret(); pointerLeave();
    wallpaperRevision++; removeWallpaper(); wallpaperRequested = false;
    if (frame) win.cancelAnimationFrame(frame); frame = 0;
    if (timer) win.clearTimeout(timer); timer = 0;
    if (caretFrame) win.cancelAnimationFrame(caretFrame); caretFrame = 0;
  }
  function update(nextState = {}, nextContext = {}) {
    if (disposed) return;
    settings = nextState || {};
    const { composer, layout, editor, activeId } = nextContext || {};
    const valid = settings.enabled !== false && composer?.isConnected && layout?.isConnected && editor?.isConnected &&
      composer.contains(editor) && composer.contains(layout) && layout.contains(editor) && editor.isContentEditable;
    if (!valid) { detach(); applyStyle(); measure(); return; }
    const changed = !current || current.composer !== composer || current.layout !== layout || current.editor !== editor;
    const switched = !changed && current.activeId !== activeId;
    if (changed) {
      detach(); current = { composer, layout, editor, activeId }; surface = chooseSurface(composer);
      mark(layout, 'data-prism-appearance-composer'); mark(editor, 'data-prism-appearance-editor');
      editor.addEventListener('input', input);
      editor.addEventListener('compositionstart', compositionStart);
      editor.addEventListener('compositionend', compositionEnd);
      layout.addEventListener('pointermove', pointerMove);
      layout.addEventListener('pointerleave', pointerLeave);
      if (typeof win.ResizeObserver === 'function') {
        resizeObserver = new win.ResizeObserver(() => { measure(); queueCaret(); wake(); });
        resizeObserver.observe(layout); if (surface && surface !== layout) resizeObserver.observe(surface);
      }
    } else { current.activeId = activeId; if (switched) waves = []; }
    applyStyle(); measure(); queueCaret(); playback(); wake();
    if (!!settings.wallpaper !== wallpaperRequested) {
      wallpaperRequested = !!settings.wallpaper;
      void refreshWallpaper();
    }
  }
  function onResize() { measure(); queueCaret(); wake(); }
  function onVisibility() {
    playback(); queueCaret();
    if (doc.hidden) {
      if (frame) win.cancelAnimationFrame(frame); frame = 0;
      if (timer) win.clearTimeout(timer); timer = 0;
    } else { measure(); wake(); }
  }
  function onMedia() { if (disposed) return; if (reducedMotion()) pointerLeave(); applyStyle(); playback(); queueCaret(); wake(); }
  doc.addEventListener('selectionchange', queueCaret);
  doc.addEventListener('focusin', queueCaret, true);
  doc.addEventListener('focusout', queueCaret, true);
  doc.addEventListener('scroll', onResize, true);
  doc.addEventListener('pointerdown', pointerDown, true);
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('resize', onResize);
  dark.addEventListener('change', onMedia);
  reduced.addEventListener('change', onMedia);
  return {
    update,
    async setWallpaper(file) {
      if (disposed) throw new Error('外观层已关闭');
      if (!(file instanceof Blob) || !/^(image|video)\//.test(file.type)) throw new Error('请选择本机图片或视频');
      await wallpaperStore('put', file);
      if (!disposed && settings.wallpaper) await refreshWallpaper();
    },
    async clearWallpaper() {
      if (disposed) throw new Error('外观层已关闭');
      await wallpaperStore('delete');
      wallpaperRevision++; removeWallpaper();
    },
    dispose() {
      if (disposed) return;
      disposed = true; detach();
      doc.removeEventListener('selectionchange', queueCaret);
      doc.removeEventListener('focusin', queueCaret, true);
      doc.removeEventListener('focusout', queueCaret, true);
      doc.removeEventListener('scroll', onResize, true);
      doc.removeEventListener('pointerdown', pointerDown, true);
      doc.removeEventListener('visibilitychange', onVisibility);
      win.removeEventListener('resize', onResize);
      dark.removeEventListener('change', onMedia);
      reduced.removeEventListener('change', onMedia);
      for (const node of [...marks.keys()]) unmark(node);
      for (const [name, value] of originalRoot) { if (value === null) root.removeAttribute(name); else root.setAttribute(name, value); }
      style.remove(); layer.remove(); rim.remove(); caret.remove();
    },
  };
}
