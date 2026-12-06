import actors from '../vendor/prism/dual-mascot-rig.js';
import tavernWebgl from '../vendor/prism/octopath-stage-webgl.js';
import { createTavernStage } from '../vendor/prism/panel-stage.mjs';
import { applyPreferencePatch, defaults, validateSnapshot } from '../shared/settings.cjs';

const labels = {
  mascotStageTitle: '桌宠选角舞台',
  mascotStageBackBtn: '返回设置',
  mascotStageHint: '点击角色或下方名牌切换上场状态，移动鼠标体验舞台视差。',
  mascotRosterCount: '主宠 {n}/4',
  mascotRosterMinis: '+3 迷你蟹',
  mascotSpeciesCrab: 'Claude 蟹',
  mascotSpeciesCat: 'Gemini 猫',
  mascotSpeciesDragon: 'GPT 白龙',
  mascotSpeciesWhale: 'Deepy 蓝鲸',
  mascotStageMinisSlot: '迷你蟹',
  mascotStageActiveOn: '上场',
  mascotStageActiveOff: '休息',
  mascotStagePresetDual: '双宠经典',
  mascotStagePresetQuad: '四宠同台',
  optMascotQuadMinis: '全员上场',
  mascotStagePresetOff: '全员休息',
};

const localTavernWebgl = {
  ...tavernWebgl,
  createStage: options => tavernWebgl.createStage({ ...options, allowExternalAtlas: false }),
};

const markup = `
<style>
  :host { all: initial; }
  *, *::before, *::after { box-sizing: border-box; }
  dialog {
    --base: #101420; --ink: #eeecf5; --muted: #b8bbd0; --accent: #b9b5ff;
    --aurora: #46598a; --secondary-glow: #683c66; --surface: #1c2234;
    --line: #4e566e; --ag-cs-accent: var(--accent); --ag-cs-border: var(--line);
    --ag-cs-surface-2: var(--surface); --foreground: var(--ink); --muted-foreground: var(--muted);
    color-scheme: dark; color: var(--ink); background: var(--base);
    font: 14px/1.5 "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif;
    width: min(860px, calc(100vw - 32px)); max-width: none;
    max-height: min(900px, calc(100vh - 32px)); margin: auto; padding: 0;
    border: 1px solid var(--line); border-radius: 18px;
    box-shadow: 0 24px 80px #0008; overflow: hidden;
  }
  dialog[data-theme="warm"] {
    --base: #201813; --ink: #f8ecdf; --muted: #d1b9a5; --accent: #f0bc83;
    --aurora: #834231; --secondary-glow: #76522b; --surface: #30241e; --line: #695144;
  }
  dialog[data-theme="crystal"] {
    color-scheme: light; --base: #eaf1f7; --ink: #1d303f; --muted: #405569; --accent: #2e5086;
    --aurora: #a1c7e7; --secondary-glow: #c4c7ef; --surface: #f5f9fc; --line: #9baec0;
  }
  dialog[data-theme="alabaster"] {
    color-scheme: light; --base: #f5ece1; --ink: #362723; --muted: #634d42; --accent: #8b4939;
    --aurora: #e6bda5; --secondary-glow: #e7d3a2; --surface: #fff7ee; --line: #bca796;
  }
  dialog::backdrop { background: rgba(8, 10, 17, .56); }
  .shell { display: flex; flex-direction: column; max-height: min(900px, calc(100vh - 32px)); }
  .header {
    flex: none; display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 18px 22px 14px; border-bottom: 1px solid var(--line);
    background: radial-gradient(ellipse at top left, var(--aurora), transparent 72%), var(--base);
  }
  .eyebrow { margin: 0 0 2px; color: var(--muted); font-size: 10px; font-weight: 700; letter-spacing: .16em; }
  h1 { margin: 0; font-size: 21px; line-height: 1.25; letter-spacing: -.02em; }
  button, select, input { font: inherit; }
  button, select { color: inherit; }
  button { cursor: pointer; }
  button:disabled { opacity: .5; cursor: default; }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .close {
    display: grid; place-items: center; flex: none; width: 34px; height: 34px;
    border: 1px solid var(--line); border-radius: 10px; background: var(--surface); font-size: 21px; line-height: 1;
  }
  .body { min-height: 0; overflow: auto; padding: 18px 22px 22px; }
  [hidden] { display: none !important; }
  .stage-entrance {
    display: flex; align-items: center; justify-content: space-between; gap: 18px;
    width: 100%; min-height: 104px; padding: 17px 19px; text-align: left;
    border: 1px solid var(--line); border-radius: 14px; color: var(--ink);
    background: radial-gradient(ellipse at 92% 12%, var(--secondary-glow), transparent 58%),
      radial-gradient(ellipse at 5% 85%, var(--aurora), transparent 52%), var(--surface);
  }
  .stage-entrance strong { display: block; font-size: 18px; margin-bottom: 3px; }
  .stage-entrance small { display: block; color: var(--muted); font-size: 12px; }
  .stage-arrow { flex: none; color: var(--accent); font-size: 23px; }
  .prism-panel-section, fieldset {
    min-width: 0; margin: 16px 0 0; padding: 14px 15px;
    border: 1px solid var(--line); border-radius: 13px; background: var(--surface);
  }
  fieldset { display: grid; gap: 14px; }
  legend { padding: 0 5px; color: var(--muted); font-size: 12px; font-weight: 700; }
  .prism-panel-row, .setting-row {
    display: flex; align-items: center; justify-content: space-between; gap: 16px; min-width: 0;
  }
  .setting-row strong { display: block; font-weight: 600; }
  .setting-row small, .prism-panel-subtle { display: block; color: var(--muted); font-size: 12px; }
  .prism-panel-input, select {
    min-height: 34px; max-width: 50%; padding: 4px 9px; color: var(--ink);
    border: 1px solid var(--line); border-radius: 8px; background: var(--base);
  }
  input[type="checkbox"] { flex: none; width: 17px; height: 17px; margin: 0; accent-color: var(--accent); }
  .prism-panel-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .prism-panel-button, .prism-stage-button {
    border: 1px solid var(--line); border-radius: 8px; color: var(--ink); background: var(--surface);
  }
  .prism-panel-button { min-height: 34px; padding: 5px 12px; }
  #tavern [data-ag-stage-hint] { color: var(--muted); }
  #tavern [data-ag-stage-dock] button { min-width: 0; }
  #tavern [data-ag-stage-dock] button span { overflow-wrap: anywhere; }
  .status { min-height: 1.5em; margin: 12px 0 0; color: var(--muted); font-size: 12px; }
  @media (max-width: 480px) {
    dialog { width: calc(100vw - 20px); max-height: calc(100vh - 20px); }
    .shell { max-height: calc(100vh - 20px); }
    .header { padding: 14px 16px 11px; }
    .body { padding: 14px 16px 18px; }
    #tavern [data-ag-stage-dock] { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  }
  @media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; } }
</style>
<dialog aria-labelledby="prism-title">
  <div class="shell">
    <header class="header">
      <div><p class="eyebrow">PRISM</p><h1 id="prism-title">设置</h1></div>
      <button class="close" type="button" aria-label="关闭 Prism 设置">×</button>
    </header>
    <main class="body">
      <section id="settings" aria-label="Prism 设置">
        <button id="open-stage" class="stage-entrance" type="button">
          <span><strong>桌宠酒馆</strong><small>进入选角舞台，挑选你的输入框伙伴</small></span>
          <span class="stage-arrow" aria-hidden="true">→</span>
        </button>
        <fieldset id="basic-preferences">
          <legend>外观与桌宠</legend>
          <label class="setting-row">
            <span><strong>酒馆主题</strong><small>选择酒馆和设置面板的配色</small></span>
            <select id="theme">
              <option value="auto">随系统</option>
              <option value="obsidian">深空黑曜</option>
              <option value="warm">暖炭玄岩</option>
              <option value="crystal">白昼冷晶</option>
              <option value="alabaster">暖白画册</option>
            </select>
          </label>
          <label class="setting-row">
            <span><strong>输入框桌宠</strong><small>在输入框上显示已选角色</small></span>
            <input id="enabled" type="checkbox">
          </label>
          <label class="setting-row">
            <span><strong>减少动态效果</strong><small>停用酒馆中的连续动画</small></span>
            <input id="motion" type="checkbox">
          </label>
        </fieldset>
        <div id="extra-settings"></div>
      </section>
      <section id="tavern" aria-label="桌宠选角舞台"></section>
      <p class="status" role="status" aria-live="polite"></p>
    </main>
  </div>
</dialog>
`;

function snapshot(value) {
  try {
    const base = validateSnapshot(value);
    return base ? { ...value, ...base } : null;
  } catch {
    return null;
  }
}

function activeElement(doc) {
  let current = doc.activeElement;
  while (current?.shadowRoot?.activeElement) current = current.shadowRoot.activeElement;
  return current;
}

function rememberSelection(doc, origin) {
  if (!origin) return null;
  try {
    if (origin.isContentEditable) {
      const selected = doc.getSelection();
      if (selected?.rangeCount && origin.contains(selected.anchorNode) && origin.contains(selected.focusNode)) {
        return { range: selected.getRangeAt(0).cloneRange(), anchor: selected.anchorNode,
          anchorOffset: selected.anchorOffset, focus: selected.focusNode, focusOffset: selected.focusOffset };
      }
    }
    if (typeof origin.selectionStart === 'number' && typeof origin.selectionEnd === 'number') {
      return { start: origin.selectionStart, end: origin.selectionEnd, direction: origin.selectionDirection };
    }
  } catch {}
  return null;
}

function restoreFocus(doc, origin, selection) {
  if (!origin?.isConnected || typeof origin.focus !== 'function') return;
  try {
    origin.focus({ preventScroll: true });
    if (selection?.range && origin.contains(selection.anchor) && origin.contains(selection.focus)) {
      const selected = doc.getSelection();
      if (selected?.setBaseAndExtent) {
        selected.setBaseAndExtent(selection.anchor, selection.anchorOffset, selection.focus, selection.focusOffset);
      } else if (selected) {
        selected.removeAllRanges();
        selected.addRange(selection.range);
      }
    } else if (selection && typeof origin.setSelectionRange === 'function') {
      origin.setSelectionRange(selection.start, selection.end, selection.direction || 'none');
    }
  } catch {}
}

export function openPanel({ getState, patch, host = {} }) {
  if (typeof getState !== 'function' || typeof patch !== 'function') {
    throw new TypeError('Prism panel requires getState and patch functions');
  }
  const doc = document;
  const origin = activeElement(doc);
  const selection = rememberSelection(doc, origin);
  const mount = host.mount || doc.body;
  if (!mount || mount.isContentEditable || mount.closest?.('.ProseMirror,[contenteditable="true"],[role="textbox"]')) {
    throw new Error('Prism panel requires a non-editable mount');
  }

  const shell = doc.createElement('div');
  shell.setAttribute('data-prism-suite-panel', 'v1');
  const shadow = shell.attachShadow({ mode: 'open' });
  shadow.innerHTML = markup;
  const dialog = shadow.querySelector('dialog');
  const settings = shadow.querySelector('#settings');
  const stageContainer = shadow.querySelector('#tavern');
  const openStage = shadow.querySelector('#open-stage');
  const closeButton = shadow.querySelector('.close');
  const controls = shadow.querySelector('#basic-preferences');
  const theme = shadow.querySelector('#theme');
  const enabled = shadow.querySelector('#enabled');
  const motion = shadow.querySelector('#motion');
  const status = shadow.querySelector('.status');
  const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  const queued = [];
  let activePatch = null;
  let saving = false;
  let disposed = false;
  let closing = false;
  let writeFailed = false;
  let extensionFailed = false;
  let detachObserver = null;
  let extension = null;
  let confirmed = null;
  let state = { ...defaults };
  try { confirmed = snapshot(getState()); } catch {}
  if (confirmed) state = confirmed;

  const displayTheme = () => state.theme === 'auto'
    ? systemTheme.matches ? 'obsidian' : 'crystal'
    : state.theme;
  const isReduced = () => state.reducedMotion || systemMotion.matches;

  const stage = createTavernStage(actors, localTavernWebgl, isReduced, {
    doc,
    sec: stageContainer,
    foldBody: stageContainer,
    getMainBlocks: () => [settings],
    getLang: () => 'zh-CN',
    uiText: () => labels,
    getCurMascot: () => state.roster,
    setMascotValue: (roster, slot) => {
      if (!slot) return save({ roster });
      const selected = actors.parseMascotSpec(roster);
      if (selected) save({ rosterSlots: { [slot]: Boolean(selected[slot === 'm' ? 'minis' : slot]) } });
    },
    isLightThemeNow: () => ['crystal', 'alabaster'].includes(displayTheme()),
    syncRoot: () => { if (!closing && !stage.isOpen()) openStage.focus({ preventScroll: true }); },
    BTN: 'prism-stage-button',
  });

  function setStatus(text) {
    if (!disposed && status.textContent !== text) status.textContent = text;
  }

  function projectedState() {
    let next = confirmed || { ...defaults };
    if (activePatch) next = applyPreferencePatch(next, activePatch);
    for (const fields of queued) next = applyPreferencePatch(next, fields);
    return next;
  }

  function render() {
    if (disposed) return;
    dialog.dataset.theme = displayTheme();
    dialog.toggleAttribute('data-reduced-motion', isReduced());
    theme.value = state.theme;
    enabled.checked = state.enabled;
    motion.checked = state.reducedMotion;
    controls.disabled = !confirmed;
    openStage.disabled = !confirmed;
    stage.sync();
    stage.renderNow();
    try { extension?.sync?.(state); } catch {
      extensionFailed = true;
      setStatus('部分设置无法更新，请重新打开面板。');
    }
  }

  function sync(next) {
    if (disposed) return;
    const valid = snapshot(next);
    if (!valid) return;
    confirmed = valid;
    state = projectedState();
    render();
    if (!saving && queued.length === 0 && !writeFailed && !extensionFailed) setStatus('偏好已载入。');
  }

  function save(fields) {
    if (disposed || !confirmed) return;
    writeFailed = false;
    queued.push(fields);
    state = projectedState();
    setStatus('正在保存偏好…');
    render();
    if (!saving) void flush();
  }

  async function flush() {
    if (saving) return;
    saving = true;
    let failed = false;
    while (queued.length) {
      activePatch = queued.shift();
      try {
        const result = snapshot(await patch(activePatch));
        if (!result) throw new Error('Invalid preference response');
        confirmed = result;
      } catch {
        failed = true;
        try { confirmed = snapshot(getState()) || confirmed; } catch {}
      } finally {
        activePatch = null;
        state = projectedState();
        render();
      }
    }
    saving = false;
    writeFailed = failed;
    setStatus(failed ? '部分更改未保存，请检查设置后重试。' : '偏好已保存。');
  }

  function onAppearanceChange() { render(); }
  systemMotion.addEventListener('change', onAppearanceChange);
  systemTheme.addEventListener('change', onAppearanceChange);

  openStage.addEventListener('click', () => {
    stage.open();
    stage.el.querySelector('[data-ag-mascot-stage-back]')?.focus({ preventScroll: true });
  });
  theme.addEventListener('change', () => save({ theme: theme.value }));
  enabled.addEventListener('change', () => save({ enabled: enabled.checked }));
  motion.addEventListener('change', () => save({ reducedMotion: motion.checked }));

  function dispose() {
    if (disposed) return;
    disposed = true;
    closing = true;
    detachObserver?.disconnect();
    systemMotion.removeEventListener('change', onAppearanceChange);
    systemTheme.removeEventListener('change', onAppearanceChange);
    try { extension?.dispose?.(); } catch {}
    stage.dispose();
    if (dialog.open) dialog.close();
    shell.remove();
    restoreFocus(doc, origin, selection);
  }

  function closeFromUser() {
    if (disposed) return;
    dispose();
    try { host.onClose?.(); } catch {}
  }

  closeButton.addEventListener('click', closeFromUser);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (stage.isOpen()) stage.close();
    else closeFromUser();
  });
  dialog.addEventListener('close', () => { if (!disposed) closeFromUser(); });
  try {
    extension = host.renderSettings?.(shadow.querySelector('#extra-settings')) || null;
  } catch {
    extensionFailed = true;
    setStatus('部分设置未能加载。');
  }

  mount.appendChild(shell);
  detachObserver = new MutationObserver(() => { if (!shell.isConnected) closeFromUser(); });
  detachObserver.observe(doc.documentElement, { childList: true, subtree: true });
  render();
  if (!confirmed) setStatus('正在读取本地偏好…');
  else if (!extensionFailed) setStatus('偏好已载入。');
  try {
    dialog.showModal();
    closeButton.focus({ preventScroll: true });
  } catch (error) {
    dispose();
    throw error;
  }
  return Object.freeze({ sync, dispose });
}
