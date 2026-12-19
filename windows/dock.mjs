import { createDockView } from './dock-view.mjs';

const layoutKey = 'prism.windows.dock.v1';
const clamp = value => Math.min(560, Math.max(380, value));
const nativePanel = 'aside:is([data-app-shell-focus-area="right-panel"], [data-app-shell-right-panel], [data-app-shell-right-panel-full-width="true"])';
const hidden = '[hidden], [inert], [aria-hidden="true"]';

function occupiesSpace(panel) {
  if (panel.closest(hidden)) return false;
  const box = panel.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && box.right > 0 && box.left < innerWidth &&
    box.bottom > 0 && box.top < innerHeight && getComputedStyle(panel).visibility === 'visible';
}

function titleSlot(bar) {
  if (!bar) return null;
  const box = bar.getBoundingClientRect();
  if (box.top < 0 || box.top > 70 || box.height < 24 || box.height > 90) return null;
  const overlay = navigator.windowControlsOverlay;
  const cap = overlay?.visible && overlay.getTitlebarAreaRect();
  const scale = box.width / (bar.offsetWidth || box.width);
  const inset = parseFloat(getComputedStyle(bar).getPropertyValue('--spacing-token-safe-header-right')) * scale;
  const limit = cap?.width > 0 ? cap.right : inset > 0 ? innerWidth - inset : 0;
  if (!limit) return null;
  const size = Math.min(30, box.height);
  const top = box.top + (box.height - size) / 2;
  const right = Math.min(box.right, limit);
  let left = right - size - 5;
  const controls = [...bar.querySelectorAll('button,a,input,select,[tabindex]:not([tabindex="-1"]),[role="button"],[role="menuitem"]')]
    .map(node => node.getBoundingClientRect()).filter(r => r.width && r.height && r.bottom > top && r.top < top + size);
  for (const rect of controls.sort((a, b) => b.right - a.right)) {
    if (rect.right > left - 3 && rect.left < left + size + 3) left = rect.left - size - 4;
  }
  return left >= Math.max(box.left, right - 340) ? { left, top, size } : null;
}

export function createDock(schedule) {
  const host = document.createElement('div');
  host.dataset.prismDock = '';
  const shadow = host.attachShadow({ mode: 'open' });
  const view = createDockView(shadow, schedule);
  const { root, find } = view;
  const drawer = find('#drawer'), trigger = find('#trigger'), pin = find('#pin'), grip = find('#resize');
  let saved;
  try { saved = JSON.parse(localStorage.getItem(layoutKey)); } catch { /* optional layout preference */ }
  let width = Number.isFinite(saved?.width) ? clamp(saved.width) : 424;
  let pinned = saved?.pinned === true;
  let active = false, open = false, priorFocus, drag, bar, row, split, unsupportedRow;
  let panels = [], reservedWidth = 0;
  const resize = new ResizeObserver(schedule);
  const events = new AbortController();
  const { signal } = events;
  const layout = document.createElement('style');
  const overlay = navigator.windowControlsOverlay;
  const remember = () => {
    try { localStorage.setItem(layoutKey, JSON.stringify({ width, pinned })); } catch { /* session only */ }
  };

  function position() {
    const bounds = bar?.getBoundingClientRect();
    const slot = titleSlot(bar);
    trigger.hidden = !slot;
    if (slot) Object.assign(trigger.style, {
      top: slot.top + 'px', left: slot.left + 'px', width: slot.size + 'px', height: slot.size + 'px',
    });
    const top = bounds?.bottom > 0 && bounds.bottom < 150 ? bounds.bottom : 40;
    root.style.setProperty('--top', top + 'px');

    // A scoped rule leaves host inline styles intact, including changes while pinned.
    const box = row?.getBoundingClientRect();
    const rowWidth = row?.offsetWidth;
    const scale = rowWidth ? box.width / rowWidth : 0;
    const available = box && innerWidth - box.left - 680;
    const reserved = split === row ? reservedWidth * scale : 0;
    const aligned = box && Math.abs(box.right + reserved - innerWidth) < 3;
    const eligible = open && pinned && scale > 0 && available >= 380 && !panels.some(occupiesSpace);
    // If the shell cannot yield the requested space, avoid a ResizeObserver feedback loop.
    if (eligible && reserved && !aligned) unsupportedRow = row;
    const canSplit = eligible && aligned && unsupportedRow !== row;
    const maximum = canSplit ? Math.min(560, available) : Math.min(560, innerWidth);
    const actual = Math.min(maximum, width);
    root.style.setProperty('--width', actual + 'px');
    grip.setAttribute('aria-valuemin', Math.min(380, maximum));
    grip.setAttribute('aria-valuemax', Math.round(maximum));
    grip.setAttribute('aria-valuenow', Math.round(actual));
    if (split && (!canSplit || split !== row)) {
      split.removeAttribute('data-prism-split');
      layout.remove();
      split = null;
    }
    if (canSplit) {
      reservedWidth = Math.round(actual / scale);
      const css = '[data-prism-split] { max-width: calc(100% - ' + reservedWidth + 'px) !important; }';
      if (layout.textContent !== css) layout.textContent = css;
      if (!layout.isConnected) document.head.append(layout);
      if (split !== row) row.dataset.prismSplit = '';
      split = row;
    }
    pin.setAttribute('aria-pressed', String(pinned));
    pin.title = pinned ? '取消固定' : '固定面板';
  }
  function focusToRestore() {
    if (drawer.contains(shadow.activeElement) && priorFocus?.isConnected && !priorFocus.closest(hidden)) return priorFocus;
  }
  function toggle(next, restore = true) {
    if (open === next || (next && !active)) return;
    const restoreTo = !next && restore ? focusToRestore() : null;
    priorFocus = next ? shadow.activeElement ?? document.activeElement : null;
    open = next;
    trigger.setAttribute('aria-expanded', String(open));
    drawer.inert = !open;
    position();
    if (open) {
      drawer.focus({ preventScroll: true });
      void view.opened();
    } else {
      drag = null;
      restoreTo?.focus({ preventScroll: true });
    }
  }
  trigger.onmousedown = e => e.preventDefault();
  trigger.onclick = () => toggle(!open);
  find('#close').onclick = () => toggle(false);
  pin.onclick = () => { pinned = !pinned; unsupportedRow = null; position(); remember(); };
  grip.onpointerdown = event => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, width: drawer.offsetWidth };
    grip.setPointerCapture(event.pointerId);
  };
  grip.onpointermove = event => {
    if (!drag || !grip.hasPointerCapture(event.pointerId)) return;
    width = clamp(drag.width + drag.x - event.clientX);
    position();
  };
  grip.onlostpointercapture = () => { drag = null; remember(); };
  grip.ondblclick = () => { width = 424; position(); remember(); };
  grip.onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    width = clamp(drawer.offsetWidth + (e.key === 'ArrowLeft' ? 10 : -10));
    position();
    remember();
  };
  window.addEventListener('keydown', e => {
    if (!active || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyP') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) toggle(!open);
    } else if (open && e.key === 'Escape' && e.composedPath().includes(host)) {
      e.preventDefault();
      e.stopPropagation();
      toggle(false);
    }
  }, { capture: true, signal });
  document.addEventListener('pointerdown', e => {
    if (open && !pinned && !e.composedPath().includes(host)) toggle(false, false);
  }, { capture: true, signal });
  overlay?.addEventListener('geometrychange', schedule, { signal });
  window.addEventListener('resize', () => { unsupportedRow = null; }, { signal });

  return {
    reconcile(composer, snapshot) {
      const nextRow = composer?.closest('[data-app-shell-workspace-row]');
      const workspace = composer?.closest('[data-app-shell-workspace]');
      const nextBar = workspace ? [...workspace.querySelectorAll('[data-app-shell-titlebar]:has([data-app-shell-main-titlebar])')]
        .find(candidate => !candidate.closest('[data-app-shell-active-page="false"]') && occupiesSpace(candidate)) : null;
      const nextPanels = workspace ? [...workspace.querySelectorAll(nativePanel)] : [];
      active = Boolean(composer);
      if (!active) toggle(false, false);
      if (nextBar !== bar || nextRow !== row || nextPanels.length !== panels.length ||
          nextPanels.some((panel, index) => panel !== panels[index])) {
        resize.disconnect();
        unsupportedRow = null;
        bar = nextBar;
        row = nextRow;
        panels = nextPanels;
        if (bar) resize.observe(bar);
        if (row) resize.observe(row);
        for (const panel of panels) resize.observe(panel);
      }
      if (!active) { host.remove(); return; }
      if (!host.isConnected) document.body.append(host);
      view.refresh(snapshot);
      position();
    },
    exchange: view.exchange,
    get previewTheme() { return view.previewTheme; },
    dispose() {
      const restoreTo = focusToRestore();
      priorFocus = null;
      events.abort();
      resize.disconnect();
      split?.removeAttribute('data-prism-split');
      layout.remove();
      host.remove();
      if (restoreTo?.isConnected) restoreTo.focus({ preventScroll: true });
      view.dispose();
    },
  };
}
