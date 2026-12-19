import { createPets } from '../native/suite-pets.mjs';
import { createBackground } from './background.mjs';
import { hostAppearance } from './host-appearance.mjs';
import { createDock } from './dock.mjs';
import { hostModes, windowsDefaults, validateWindowsSnapshot } from '../shared/settings.cjs';

const instanceKey = '__prismChatGptWindows';
const tavernView = 'webview[title="打开酒馆"]';
const floatingSurface = '[data-floating-chat-surface][data-floating-chat-dock-position]';
const hostDialogs = '[role="dialog"], [role="alertdialog"], dialog[open]';
const auxiliaryComposer = `${floatingSurface}, ${hostDialogs}, [data-work-side-chat], [data-composer-placement="side"], ` +
  '[data-app-shell-right-panel], [data-app-shell-focus-area="right-panel"], [data-app-shell-tab-panel-controller="right"], ' +
  '[data-app-shell-active-page="false"]';

function visible(node) {
  if (!node?.isConnected || node.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const rect = node.getBoundingClientRect();
  const style = getComputedStyle(node);
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 &&
    rect.left < innerWidth && rect.top < innerHeight && style.visibility === 'visible';
}

function findComposer(root = document) {
  const selector = root === document ? '[data-composer-placement]' : '[data-composer-placement], [data-chatgpt-composer]';
  const composers = [...root.querySelectorAll(selector)].filter(node => {
    const enclosingComposer = node.parentElement.closest(selector);
    return visible(node) && (root !== document || !node.closest(auxiliaryComposer)) &&
      (!enclosingComposer || !root.contains(enclosingComposer));
  });
  if (composers.length !== 1) return null;
  const composer = composers[0];
  const editors = [...composer.querySelectorAll('.ProseMirror[contenteditable="true"]')].filter(visible);
  if (editors.length !== 1) return null;
  const editor = editors[0];
  const layout = editor.closest('[data-composer-body], [class*="ComposerLayoutBody"]');
  if (!layout || !composer.contains(layout) || !visible(layout)) return null;
  const float = composer.closest(floatingSurface);
  const surface = layout.closest('[data-composer-layout][data-composer-surface-variant]');
  const card = surface && composer.contains(surface) && visible(surface) ? surface : null;
  // Home paints its rounded surface on the body, except for joined cards.
  const rimOnBody = !float && composer.dataset.composerPlacement === 'home' &&
    layout.matches('[data-composer-body][data-composer-layout]') && card?.dataset.composerRadiusVariant !== 'joined';
  const petAnchor = !float && composer.matches('[data-codex-composer-root]') ? card : null;
  const rails = petAnchor ? [...composer.querySelectorAll('[data-composer-rail][data-composer-rail-placement="above"]')]
    .filter(visible) : [];
  return { composer, editor, layout, card: rimOnBody ? layout : card ?? layout, floating: float,
    petAnchor: rails.length > 1 ? null : petAnchor,
    petRail: rails.length === 1 ? rails[0] : null,
    activeId: `${location.pathname}${location.search}${location.hash}` };
}

function isCodex(placement, previous) {
  const shell = placement?.composer.closest('[data-app-shell-frame]');
  const sidebar = shell?.querySelector('#app-shell-sidebar');
  // A collapsed sidebar can unmount. Only reuse Codex for the same editor and route.
  if (!sidebar) return shell?.dataset.appShellSidebarOpen === 'false' &&
    placement.editor === previous?.editor && placement.activeId === previous.activeId;
  const wordmark = sidebar.querySelector('button[aria-haspopup="menu"] .sr-only + svg[data-no-autosize]');
  const brand = wordmark?.previousElementSibling.textContent.trim();
  return brand ? brand === 'Codex' : !!sidebar.querySelector('svg[data-no-autosize][viewBox="0 0 322 80"]');
}

function findSurface(placement) {
  const login = document.querySelector('[data-desktop-login-surface]');
  if (visible(login)) return login;
  const anchor = placement?.composer ?? [...document.querySelectorAll('[data-composer-placement], [data-conversation-content]')]
    .find(node => visible(node) && !node.closest(auxiliaryComposer));
  if (!anchor) return null;
  for (let parent = anchor.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const rect = parent.getBoundingClientRect();
    if (rect.width < 300 || rect.height < innerHeight * 0.55) continue;
    // A thread can contain an inline status aside, such as the Windows setup notice.
    if (parent.matches('.thread-scroll-container, main, [role="main"], [data-conversation-content]') ||
        (parent.clientHeight >= innerHeight * 0.72 && !parent.querySelector('nav, aside, [role="navigation"]')))
      return parent;
  }
  return null;
}

function coversWorkspace(view) {
  if (!visible(view) || view.closest(hostDialogs) || getComputedStyle(view.parentElement).position !== 'fixed') {
    return false;
  }
  const { left, right } = view.getBoundingClientRect();
  return left <= innerWidth * 0.2 && right >= innerWidth - 1;
}

// On a cold profile the host can time out before the Tavern frame runs any code.
// Only retry its own initial load failure, once per plugin details dialog.
function recoverTavern(dialog, views, attempts) {
  const portal = dialog.querySelector('[data-mcp-app-portal-target]');
  if (!portal || dialog.querySelector('h2')?.textContent.trim() !== '打开酒馆' ||
      ![...document.querySelectorAll('h1')].some(h => h.textContent.trim() === 'Prism Tavern Preview')) return;
  const started = attempts.get(dialog);
  if (started === null) return;
  if (portal.querySelector('[data-mcp-app-inline-surface="standalone"]') && views.length === 1) {
    if (started === undefined) attempts.set(dialog, Date.now());
    if (!portal.querySelector('[data-loading-indicator]') && getComputedStyle(views[0]).opacity === '1') {
      attempts.set(dialog, null);
    }
    return;
  }
  if (started === undefined || Date.now() - started < 15000) return;
  const recovery = portal.querySelector('.bg-surface-recovery');
  const actions = recovery?.querySelectorAll('button');
  if (actions?.length !== 1 || !visible(actions[0]) || actions[0].disabled ||
      actions[0].getAttribute('aria-disabled') === 'true' || !/^(重试|Retry|Try again)$/i.test(actions[0].textContent.trim())) return;
  attempts.set(dialog, null);
  actions[0].click();
}

// Adapted 2026-12-12 from RMvdesi/obsidian-prism's prism-rim-canvas.js (GPL-3.0-only).
// Dark and light stops, painted only on the edge of the native composer.
const rimStops = {
  default: ['#fffffff5, #4285f4 24%, #9b72cb 50%, #ea4335 74%, #fbbc04 92%, #fbbc0400',
    '#0ea5e9, #2563eb 24%, #7c3aed 50%, #e11d48 76%, #d97706 92%, #d9770600'],
  warm: ['#fff6eef2, #f6bd60 26%, #f0a37e 54%, #d97757 82%, #d9775700',
    '#f59e0b, #d97706 26%, #ea580c 56%, #c25934 84%, #c2593400'],
  cobalt: ['#f0f9fff5, #7ce2ff 26%, #4285f4 56%, #1b49b2 86%, #1b49b200',
    '#0ea5e9, #0284c7 26%, #2563eb 56%, #4f46e5 86%, #4f46e500'],
  iris: ['#f5f3fff5, #ddd6fe 26%, #a58af8 56%, #6d28d9 86%, #6d28d900',
    '#8b5cf6, #7c3aed 26%, #9333ea 56%, #db2777 86%, #db277700'],
  amber: ['#fffbebf2, #fde68a 26%, #f2b84b 56%, #d97706 86%, #d9770600',
    '#f59e0b, #d97706 26%, #ea580c 56%, #b45309 86%, #b4530900'],
  mono: ['#f8fafceb, #e2e8f0 28%, #94a3b8 60%, #64748b 88%, #64748b00',
    '#334155, #475569 28%, #64748b 60%, #94a3b8 88%, #94a3b800'],
};

function createComposerRim(signal, setPetLight) {
  const rim = document.createElement('div');
  rim.dataset.prismComposerRim = '';
  rim.setAttribute('aria-hidden', 'true');
  rim.style.cssText = `
    position:absolute; inset:0; z-index:2; pointer-events:none; border-radius:inherit;
    padding:1.5px; mask:linear-gradient(black 0 0) content-box,linear-gradient(black 0 0);
    mask-composite:exclude; opacity:0; transition:opacity 150ms ease-out;
  `;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  let card, state, pointer, frame = 0;

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    pointer = null;
    setPetLight(null);
    rim.style.opacity = '0';
  }

  function draw() {
    frame = 0;
    const box = rim.getBoundingClientRect();
    const x = pointer.clientX - box.left, y = pointer.clientY - box.top;
    if (x < 0 || x > box.width || y < 0 || y > box.height) return clear();
    const root = document.documentElement;
    const dark = root.matches('.dark, [data-theme="dark"]') ||
      (!root.matches('.light, [data-theme="light"]') && scheme.matches);
    const tone = state.accentTone === 'follow'
      ? (['warm', 'alabaster'].includes(state.theme) ? 'warm' : 'default') : state.accentTone;
    setPetLight({ clientX: pointer.clientX, clientY: pointer.clientY, dark, toneKey: tone,
      strength: state.ambientGlow / 100 * (tone === 'mono' ? 0.62 : 1) });
    rim.style.backgroundImage = `radial-gradient(${dark ? 240 : 220}px circle at ${x}px ${y}px, ${rimStops[tone][dark ? 0 : 1]})`;
    rim.style.opacity = String(state.ambientGlow / 100 * (tone === 'mono' ? 0.58 : 1));
  }

  function refresh() {
    if (!pointer) return;
    if (document.hidden || state.reducedMotion || (reduced.matches && !state.ignoreReducedMotion)) return clear();
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function move(event) {
    if (event.pointerType === 'touch') return;
    pointer = event;
    refresh();
  }

  const resize = new ResizeObserver(refresh);
  function detach() {
    clear();
    resize.disconnect();
    card?.removeEventListener('pointermove', move, true);
    card?.removeEventListener('pointerleave', clear);
    card?.removeEventListener('pointercancel', clear);
    rim.remove();
    card = null;
  }
  signal.addEventListener('abort', detach, { once: true });
  window.addEventListener('blur', clear, { signal });
  document.addEventListener('visibilitychange', clear, { signal });
  reduced.addEventListener('change', refresh, { signal });
  scheme.addEventListener('change', refresh, { signal });

  return (placement, preferences) => {
    state = preferences;
    const next = state.backgroundRipples && state.ambientGlow > 0 ? placement?.card : null;
    if (card === next && rim.isConnected) return refresh();
    if (card) detach();
    // Never change the containing block of the host's controls.
    if (!next || getComputedStyle(next).position === 'static') return;
    card = next;
    card.append(rim);
    resize.observe(card);
    card.addEventListener('pointermove', move, { capture: true, passive: true });
    card.addEventListener('pointerleave', clear);
    card.addEventListener('pointercancel', clear);
  };
}

export function mount() {
  if (!document.body) return null;
  if (globalThis[instanceKey]) return globalThis[instanceKey];
  const pets = createPets();
  const background = createBackground();
  const events = new AbortController();
  const { signal } = events;
  const updateRim = createComposerRim(signal, pets.setRimLight);
  let preferences = windowsDefaults;
  let paintedTheme = preferences.theme, appearanceId, waitingForMode, modeTimer;
  let dock, snapshot = null, dockFailed = false;
  let confirmedCodex;
  let disposed = false, frame = 0, lease;
  let taverns = [];
  const tavernAttempts = new WeakMap();
  const tavernResize = new ResizeObserver(schedule);

  function displayPreferences() {
    const mode = background.isDark() ? 'dark' : 'light';
    const preview = dock?.previewTheme;
    if (waitingForMode === mode) {
      clearTimeout(modeTimer);
      waitingForMode = null;
    }
    // Never put a light background behind light host text (or vice versa).
    // Keep the previous palette while the native appearance change is in flight.
    if (preview && (!hostModes[preview] || hostModes[preview] === 'restore' || hostModes[preview] === mode))
      paintedTheme = preview;
    // An older save can arrive while the latest preview needs the other mode.
    else if (!waitingForMode && (!preview || preview === preferences.theme)) paintedTheme = preferences.theme;
    return paintedTheme === preferences.theme ? preferences : { ...preferences, theme: paintedTheme };
  }

  function reconcile() {
    frame = 0;
    if (disposed || document.hidden) return;
    const floats = [...document.querySelectorAll(floatingSurface)].filter(visible);
    const floatingPlacement = floats.length === 1 ? findComposer(floats[0]) : null;
    const placement = findComposer();
    pets.update({ ...preferences, enabled: preferences.desktopPets }, floatingPlacement ?? placement);
    const views = [...document.querySelectorAll(tavernView)];
    if (views.length !== taverns.length || views.some((view, index) => view !== taverns[index])) {
      tavernResize.disconnect();
      for (const view of views) tavernResize.observe(view);
      taverns = views;
    }
    const covered = taverns.some(coversWorkspace);
    const display = displayPreferences();
    updateRim(floatingPlacement ?? (covered ? null : placement), display);
    background.update(covered ? null : findSurface(placement), placement, display);
    const composer = placement?.composer;
    confirmedCodex = isCodex(placement, confirmedCodex) ? placement : null;
    const dialogs = [...document.querySelectorAll(hostDialogs)].filter(visible);
    if (dialogs.length === 1) recoverTavern(dialogs[0], views, tavernAttempts);
    const codex = confirmedCodex && !covered && !dialogs.length &&
      composer.matches('[data-codex-composer-root]:not([data-dot-composer="true"])') &&
      composer.closest('[data-app-shell-main-pane]') && composer.closest('[data-app-shell-workspace]') &&
      !composer.closest('[data-chatgpt-composer]');
    if (!dockFailed && (codex || dock)) {
      try {
        dock ??= createDock(schedule);
        dock.reconcile(codex ? composer : null, snapshot);
      } catch {
        dockFailed = true;
        dock?.dispose();
        dock = null;
      }
    }
  }

  function schedule() {
    if (!disposed && !document.hidden && !frame) frame = requestAnimationFrame(reconcile);
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true,
    attributeFilter: ['hidden', 'aria-hidden', 'inert', 'role', 'open', 'data-state', 'data-app-shell-active-page',
      'data-codex-composer-root', 'data-composer-placement', 'data-composer-rail-placement', 'data-composer-layout',
      'data-composer-radius-variant', 'data-app-shell-sidebar-open', 'viewBox', 'aria-label'] });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  document.addEventListener('visibilitychange', schedule, { signal });
  window.addEventListener('resize', schedule, { signal });
  window.addEventListener('popstate', schedule, { signal });
  window.addEventListener('pagehide', dispose, { signal });

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(lease);
    clearTimeout(modeTimer);
    cancelAnimationFrame(frame);
    events.abort();
    observer.disconnect();
    tavernResize.disconnect();
    dock?.dispose();
    background.dispose();
    pets.dispose();
    if (globalThis[instanceKey] === api) delete globalThis[instanceKey];
  }

  const api = {
    dockRequest: reply => dock?.exchange(reply) ?? null,
    async hostAppearance(mode) {
      if (disposed) return null;
      const id = appearanceId;
      const result = await hostAppearance(mode);
      if (waitingForMode && id === appearanceId && (!result || (mode && result !== mode))) {
        clearTimeout(modeTimer);
        waitingForMode = null;
        schedule();
      }
      return result;
    },
    refresh(value) {
      if (disposed) return false;
      snapshot = validateWindowsSnapshot(value);
      if (snapshot) {
        preferences = snapshot;
        const request = value.hostAppearanceRequest;
        if (request?.id !== appearanceId) {
          appearanceId = request?.id;
          clearTimeout(modeTimer);
          waitingForMode = null;
          if (request?.expiresAt > Date.now() && request.mode === hostModes[snapshot.theme] &&
              (request.mode === 'dark' || request.mode === 'light')) {
            waitingForMode = request.mode;
            // A successful settings write can precede the host's DOM change.
            modeTimer = setTimeout(() => { waitingForMode = null; schedule(); }, request.expiresAt - Date.now());
          }
        }
      }
      clearTimeout(lease);
      lease = setTimeout(dispose, 6500);
      schedule();
      return true;
    },
    dispose,
  };
  globalThis[instanceKey] = api;
  api.refresh(null);
  return api;
}
