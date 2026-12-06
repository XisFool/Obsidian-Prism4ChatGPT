import water from '../vendor/prism/vial-core.js';

export function createWaterPopover() {
  const popup = document.createElement('section');
  popup.popover = 'auto';
  popup.setAttribute('aria-label', '上下文窗口');
  Object.assign(popup.style, { position:'fixed', inset:'auto', margin:'0', padding:'8px', borderRadius:'12px',
    border:'1px solid color-mix(in srgb, currentColor 25%, transparent)', color:'CanvasText', background:'Canvas',
    boxShadow:'0 12px 30px #0004', font:'13px system-ui', textAlign:'center' });
  const caption = document.createElement('div');
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 220;
  canvas.setAttribute('aria-label', '点击水面产生波动');
  canvas.style.display = 'block';
  popup.append(caption, canvas);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const events = new AbortController();
  const listener = { signal:events.signal };
  let anchor, placement, preferences, column, columnReduced, frame = 0, last = 0, key = '';

  function read() {
    const usage = placement?.usage;
    const ratio = usage && usage.limit > 0 ? usage.used / usage.limit : null;
    const palette = preferences.theme === 'auto' ? (dark.matches ? 'obsidian' : 'crystal') : preferences.theme;
    return { fill: Math.min(1, ratio || 0), maxTokens: usage?.limit, critical: (ratio || 0) >= .85,
      palette, isDark: palette === 'obsidian' || palette === 'warm', lightPreset: palette === 'alabaster' ? 'alabaster' : 'crystal',
      accentTone: preferences.accent, camp:'gpt', hoveredSlice:-1,
      streaming: !!placement?.composer?.querySelector('button[data-testid="stop-button"]'), ratio };
  }

  function place() {
    if (!anchor?.isConnected || !popup.matches(':popover-open')) return;
    const reference = anchor.getBoundingClientRect();
    const size = popup.getBoundingClientRect();
    const above = reference.top - size.height - 7;
    popup.style.left = `${Math.max(6, Math.min(reference.left, innerWidth - size.width - 6))}px`;
    popup.style.top = `${Math.max(6, above >= 6 ? above : Math.min(reference.bottom + 7, innerHeight - size.height - 6))}px`;
  }

  function draw(now) {
    frame = 0;
    if (!column || document.hidden) return;
    const fps = Number(preferences.targetFps);
    if (last && fps > 0 && now - last < 1000 / fps - 1) { wake(); return; }
    column.step(last ? Math.min(.05, (now - last) / 1000) : 1/60);
    last = now;
    if (!column.isSettled()) wake();
  }
  function wake() { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); }

  function stopColumn() {
    if (frame) cancelAnimationFrame(frame);
    frame = last = 0;
    column?.dispose();
    column = null;
    key = '';
  }

  function updateColumn() {
    if (!popup.matches(':popover-open')) return;
    const info = read();
    const label = info.ratio === null ? '暂无上下文读数' : `${placement.usage.used} / ${placement.usage.limit}`;
    if (caption.textContent !== label) caption.textContent = label;
    canvas.hidden = info.ratio === null;
    if (info.ratio === null) stopColumn();
    else {
      const reduced = preferences.reducedMotion || motion.matches;
      const appearance = JSON.stringify([info, reduced]);
      if (!column || columnReduced !== reduced) {
        stopColumn();
        columnReduced = reduced;
        try { column = water.mountPhysicalWaterVial(canvas, { ...info, getState:read, reduceMotion:reduced, onWake:wake }); }
        catch { canvas.hidden = true; return; }
      }
      if (appearance !== key) { key = appearance; column?.wake(); wake(); }
    }
    place();
  }

  function toggle() {
    if (popup.matches(':popover-open')) { close(); return; }
    if (!anchor || !preferences.vial) return;
    if (!popup.isConnected) document.body.append(popup);
    popup.showPopover();
    anchor.setAttribute('aria-expanded', 'true');
    updateColumn();
  }
  function activate(event) {
    if (event.type === 'keydown' && event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    toggle();
  }
  function close() {
    if (popup.matches(':popover-open')) popup.hidePopover();
    stopColumn();
    anchor?.setAttribute('aria-expanded', 'false');
  }

  function attach(next) {
    if (anchor === next) return;
    close();
    if (anchor) {
      anchor.removeEventListener('click', activate);
      anchor.removeEventListener('keydown', activate);
      anchor.removeAttribute('tabindex');
      anchor.removeAttribute('aria-expanded');
      anchor.setAttribute('role', 'img');
      anchor.style.pointerEvents = 'none';
      anchor.style.display = 'flex';
      anchor.hidden = false;
    }
    anchor = next;
    if (!anchor) return;
    anchor.setAttribute('role', 'button');
    anchor.setAttribute('aria-expanded', 'false');
    anchor.tabIndex = 0;
    anchor.style.pointerEvents = 'auto';
    anchor.style.cursor = 'pointer';
    anchor.addEventListener('click', activate);
    anchor.addEventListener('keydown', activate);
  }

  popup.addEventListener('toggle', event => { if (event.newState === 'closed') close(); }, listener);
  window.addEventListener('resize', place, listener);
  window.addEventListener('scroll', place, { ...listener, capture:true, passive:true });
  motion.addEventListener('change', updateColumn, listener);
  dark.addEventListener('change', updateColumn, listener);
  document.addEventListener('visibilitychange', wake, listener);

  return {
    update(state, nextPlacement) {
      if (placement?.activeId !== nextPlacement?.activeId) close();
      placement = nextPlacement;
      preferences = state;
      attach(placement?.vial);
      if (anchor) anchor.style.display = state.vial === false ? 'none' : 'flex';
      if (state.vial === false) close();
      else updateColumn();
    },
    close,
    dispose() { events.abort(); attach(null); popup.remove(); },
  };
}
