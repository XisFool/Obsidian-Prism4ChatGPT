import crystalEngine from '../vendor/prism/model-crystal.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EFFORTS = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent']);
const storageKey = 'prism-native-effort-v1';

function visible(element) {
  if (!element?.isConnected || element.getClientRects().length === 0) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || rect.right <= 0 || rect.bottom <= 0 ||
      rect.left >= innerWidth || rect.top >= innerHeight) return false;
  for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
    if (node.hidden || node.hasAttribute('inert') || node.getAttribute('aria-hidden') === 'true') return false;
    const css = getComputedStyle(node);
    if (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse' || Number(css.opacity) === 0) return false;
  }
  return true;
}

function samePlacement(candidate) {
  if (!candidate?.composer?.isConnected || !candidate?.editor?.isConnected ||
      !candidate.composer.contains(candidate.editor) || !candidate.editor.matches?.('.ProseMirror') ||
      !candidate.editor.isContentEditable || !visible(candidate.composer)) return false;
  if (candidate.activeId !== null && (typeof candidate.activeId !== 'string' || !UUID.test(candidate.activeId))) return false;
  try {
    const live = globalThis.__prismNativeVialV1?.readPlacement?.();
    return !!live && live.composer === candidate.composer && live.editor === candidate.editor &&
      live.activeId === candidate.activeId;
  } catch {
    return false;
  }
}

export function createModelTools() {
  let placement = null;
  let disposed = false;
  let observeUntil = 0;
  let observedThread;
  let crystal;
  const events = new AbortController();
  let memory = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    for (const row of Array.isArray(saved) ? saved.slice(-100) : []) {
      if (Array.isArray(row) && typeof row[0] === 'string' && row[0].length <= 200 && EFFORTS.has(row[1])) memory.set(row[0], row[1]);
    }
  } catch { memory = new Map(); }

  function beginObservation(event) {
    if (!event.isTrusted || !(event.target instanceof Element) ||
        !event.target.closest('[data-model-picker-view], [data-reasoning-slider]') || !placement) return;
    if (event.type === 'keydown' && !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(event.key)) return;
    observedThread = placement.activeId;
    observeUntil = performance.now() + 1600;
  }

  document.addEventListener('pointerup', beginObservation, {capture:true,signal:events.signal});
  document.addEventListener('keydown', beginObservation, {capture:true,signal:events.signal});

  function readTrigger() {
    if (disposed || !samePlacement(placement)) return null;
    const triggers = [...placement.composer.querySelectorAll(
      'button[data-composer-navigation-target="reasoning"][data-selected-reasoning-effort]'
    )].filter(visible);
    return triggers.length === 1 ? triggers[0] : null;
  }

  function selectionFor(trigger) {
    if (!trigger) return null;
    const effort = trigger.getAttribute('data-selected-reasoning-effort');
    if (!EFFORTS.has(effort)) return null;

    const labels = [...trigger.querySelectorAll('[data-model-selection-label]')].filter(visible);
    const models = [...new Set(labels.map(label => label.getAttribute('data-model-selection-label')).filter(Boolean))];
    if (models.length !== 1 || models[0].length > 200) return null;
    const names = [...new Set(labels.map(label => label.innerText?.trim()).filter(Boolean))];
    return {
      model: models[0],
      modelLabel: names.length === 1 ? names[0].slice(0, 120) : null,
      effort,
      rememberedEffort: memory.get(models[0]) || null,
    };
  }

  function readSelection() { return selectionFor(readTrigger()); }

  function displayCrystal(trigger, selection, state) {
    const isOrchestrator = !!selection && /\borchestrator\b/i.test(`${selection.model} ${selection.modelLabel || ''}`);
    const controls = isOrchestrator && trigger.getAttribute('aria-expanded') === 'true' && trigger.getAttribute('aria-controls');
    const menu = controls && document.getElementById(controls);
    const views = menu && (menu.matches('[data-model-picker-view]') ? [menu] : [...menu.querySelectorAll('[data-model-picker-view]')]).filter(visible);
    const view = views?.length === 1 ? views[0] : null;
    if (crystal?.view !== view) {
      crystal?.dispose();
      crystal = null;
    }
    if (!view) return;
    if (!crystal) crystal = createCrystal(view);
    crystal?.update(state);
  }

  function update(state, nextPlacement) {
    if (disposed) return;
    placement = nextPlacement || null;
    const trigger = readTrigger();
    const selection = selectionFor(trigger);
    displayCrystal(trigger, selection, state);
    if (!state.effortMemory || !placement || observedThread !== placement.activeId || performance.now() >= observeUntil) return;
    if (!selection || memory.get(selection.model) === selection.effort) return;
    memory.delete(selection.model);
    memory.set(selection.model, selection.effort);
    while (memory.size > 100) memory.delete(memory.keys().next().value);
    try { localStorage.setItem(storageKey, JSON.stringify([...memory])); } catch { /* keep the in-memory value */ }
  }

  function dispose() {
    disposed = true;
    events.abort();
    crystal?.dispose();
    placement = null;
  }

  return Object.freeze({ update, readSelection, dispose });
}

function createCrystal(view) {
  const element = document.createElement('canvas');
  element.dataset.prismModelCrystal = 'v1';
  element.setAttribute('aria-hidden','true');
  Object.assign(element.style,{display:'block',width:'calc(100% - 20px)',height:'18px',margin:'5px 10px',pointerEvents:'none'});
  view.append(element);
  const lifetime = new AbortController();
  const listeners = { signal:lifetime.signal };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let state = {}, frame = 0, last = 0, key;
  function read() {
    const slider = view.querySelector('[data-reasoning-slider] [role="slider"]');
    const min = Number(slider?.getAttribute('aria-valuemin'));
    const max = Number(slider?.getAttribute('aria-valuemax'));
    const current = Number(slider?.getAttribute('aria-valuenow'));
    const fillRatio = slider && Number.isFinite(current) && max > min ? Math.max(0,Math.min(1,(current-min)/(max-min))) : -1;
    return {fillRatio, hideLock:fillRatio !== -1, reduceMotion:state.reducedMotion || motion.matches,
      accentTone:state.accent, isDark:state.theme === 'warm' || state.theme === 'obsidian' || (state.theme === 'auto' && dark.matches),
      ambientIntensity:(state.ambient ?? 100)/100, prismStrength:1};
  }
  let engine;
  try { engine = crystalEngine.mountCrystalPrismBar(element, {getState:read}); }
  catch { element.remove(); return null; }
  function draw(time) {
    frame = 0;
    if (document.hidden || !element.isConnected) return;
    const rate = Number(state.targetFps);
    if (last && rate > 0 && time-last < 1000/rate-1) { wake(); return; }
    engine.step(last ? Math.min(.05,(time-last)/1000) : .016);
    last = time;
    if (!read().reduceMotion && !engine.isIdle()) wake();
  }
  function wake() { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); }
  function update(next) {
    state = next;
    const look = read();
    const signature = JSON.stringify(look);
    if (signature === key) return;
    key = signature;
    engine.setReduceMotion(look.reduceMotion);
    engine.invalidate();
    engine.wake();
    wake();
  }
  view.addEventListener('pointermove', event => { engine.setPointerClient(event.clientX,event.clientY); wake(); }, listeners);
  view.addEventListener('pointerleave', () => { engine.setPointerClient(-9999,-9999); wake(); }, listeners);
  document.addEventListener('visibilitychange',wake,listeners);
  motion.addEventListener('change',() => update(state), listeners);
  dark.addEventListener('change',() => update(state), listeners);
  const resize = new ResizeObserver(() => { engine.invalidate(); wake(); });
  resize.observe(view);
  return { view, update, dispose() { lifetime.abort(); resize.disconnect(); cancelAnimationFrame(frame); engine.dispose(); element.remove(); } };
}
