import { createPets } from '../native/suite-pets.mjs';
import { createBackground } from './background.mjs';
import { hostAppearance } from './host-appearance.mjs';
import { windowsDefaults, validateWindowsSnapshot } from '../shared/settings.cjs';

const instanceKey = '__prismChatGptWindows';
const tavernView = 'webview[title="打开酒馆"]';
const floatingSurface = '[data-floating-chat-surface][data-floating-chat-dock-position]';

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
    return visible(node) && (root !== document || !node.closest(floatingSurface)) &&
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
  const card = !float && composer.matches('[data-codex-composer-root]')
    ? layout.closest('[data-composer-layout][data-composer-surface-variant]') : null;
  const petAnchor = card && composer.contains(card) && visible(card) ? card : null;
  const rails = petAnchor ? [...composer.querySelectorAll('[data-composer-rail][data-composer-rail-placement="above"]')]
    .filter(visible) : [];
  return { composer, editor, layout, floating: float, petAnchor: rails.length > 1 ? null : petAnchor,
    petRail: rails.length === 1 ? rails[0] : null,
    activeId: `${location.pathname}${location.search}${location.hash}` };
}

function findSurface(placement) {
  const login = document.querySelector('[data-desktop-login-surface]');
  if (visible(login)) return login;
  const anchor = placement?.composer ?? [...document.querySelectorAll('[data-composer-placement], [data-conversation-content]')]
    .find(node => visible(node) && !node.closest(floatingSurface));
  if (!anchor) return null;
  for (let parent = anchor.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const rect = parent.getBoundingClientRect();
    if (rect.width < 300 || rect.height < innerHeight * 0.55) continue;
    if (parent.matches('main, [role="main"], [data-conversation-content]') ||
        (parent.clientHeight >= innerHeight * 0.72 && !parent.querySelector('nav, aside, [role="navigation"]')))
      return parent;
  }
  return null;
}

function coversWorkspace(view) {
  if (!visible(view) || view.closest('[role="dialog"]') || getComputedStyle(view.parentElement).position !== 'fixed') {
    return false;
  }
  const { left, right } = view.getBoundingClientRect();
  return left <= innerWidth * 0.2 && right >= innerWidth - 1;
}

export function mount() {
  if (!document.body) return null;
  if (globalThis[instanceKey]) return globalThis[instanceKey];
  const pets = createPets();
  const background = createBackground();
  const events = new AbortController();
  const { signal } = events;
  let preferences = windowsDefaults;
  let disposed = false, frame = 0, lease;
  let taverns = [];
  const tavernResize = new ResizeObserver(schedule);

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
    background.update(taverns.some(coversWorkspace) ? null : findSurface(placement), placement, preferences);
  }

  function schedule() {
    if (!disposed && !document.hidden && !frame) frame = requestAnimationFrame(reconcile);
  }

  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true,
    attributeFilter: ['hidden', 'aria-hidden', 'inert', 'data-composer-placement', 'data-composer-rail-placement'] });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  document.addEventListener('visibilitychange', schedule, { signal });
  window.addEventListener('resize', schedule, { signal });
  window.addEventListener('popstate', schedule, { signal });
  window.addEventListener('pagehide', dispose, { signal });

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(lease);
    cancelAnimationFrame(frame);
    events.abort();
    observer.disconnect();
    tavernResize.disconnect();
    background.dispose();
    pets.dispose();
    if (globalThis[instanceKey] === api) delete globalThis[instanceKey];
  }

  const api = {
    hostAppearance: mode => disposed ? null : hostAppearance(mode),
    refresh(snapshot) {
      if (disposed) return false;
      preferences = validateWindowsSnapshot(snapshot) ?? preferences;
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
