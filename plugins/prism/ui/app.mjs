import { App } from '@modelcontextprotocol/ext-apps';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import tavernWebgl from '../../../vendor/prism/octopath-stage-webgl.js';
import { createTavernStage } from '../../../vendor/prism/panel-stage.mjs';
import { defaults, validateSnapshot, windowsDefaults, validateWindowsSnapshot } from '../../../shared/settings.cjs';
import { bindAppearance, preferenceQueue } from './preferences-ui.mjs';

const windowsEdition = typeof __PRISM_WINDOWS__ !== 'undefined' && __PRISM_WINDOWS__;

const i18n = {
  mascotStageTitle: '桌宠选角舞台',
  mascotStageBackBtn: '返回设置',
  mascotStageHint: '点击角色或名牌切换聚光灯。移动鼠标体验舞台视差。',
  mascotRosterCount: '主宠 {n}/4',
  mascotRosterMinis: '+3 迷你蟹',
  mascotSpeciesCrab: 'Claude 蟹',
  mascotSpeciesCat: 'Gemini 猫',
  mascotSpeciesDragon: 'GPT 白龙',
  mascotSpeciesWhale: windowsEdition ? 'DeepSeek 蓝鲸' : 'Deepy 蓝鲸',
  mascotStageMinisSlot: windowsEdition ? '迷你小蟹角' : '迷你蟹',
  mascotStageActiveOn: '上场',
  mascotStageActiveOff: '休息',
  mascotStagePresetDual: '双宠经典',
  mascotStagePresetQuad: '四宠同台',
  optMascotQuadMinis: '全员上场',
  mascotStagePresetOff: '全员休息',
};
const root = document.documentElement;
const status = document.querySelector('#preference-status');
const viewTabs = document.querySelector('#windows-view-tabs');
const tabStage = document.querySelector('#tab-stage');
const tabSettings = document.querySelector('#tab-settings');
const main = document.querySelector('main');
const panel = document.querySelector('#tavern');
const settings = document.querySelector('#prism-settings');
if (windowsEdition) {
  settings.replaceChildren(document.querySelector('#windows-settings').content);
  viewTabs.hidden = false;
}
const openStage = document.querySelector('#open-stage');
const retryPreferences = document.querySelector('#retry-preferences');
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const app = new App({ name: 'Prism Tavern', version: __PRISM_VERSION__ },
  windowsEdition ? { availableDisplayModes: ['inline', 'fullscreen'] } : {});
let state = windowsEdition ? windowsDefaults : defaults;
let hostTheme;
let connected = false;
let reading = false;
let readFailed = false;
let refreshPending = false;
const queue = preferenceQueue({
  windowsEdition,
  validate: windowsEdition ? validateWindowsSnapshot : validateSnapshot,
  submit: fields => app.callServerTool({ name: 'save_prism_preferences',
    arguments: windowsEdition && Object.hasOwn(fields, 'theme') ? { ...fields, syncHostAppearance: true } : fields }),
  render: next => { state = next; render(); },
  showPreferenceStatus,
  onIdle: () => { if (refreshPending) void refreshPreferences(); },
});
const save = fields => { if (connected) queue.save(fields); };
const renderAppearance = bindAppearance(settings, windowsEdition, save);

root.toggleAttribute('data-prism-windows', windowsEdition);

function showPreferenceStatus(message, isError = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', isError);
}

function displayTheme() {
  if (!windowsEdition && state.theme !== 'auto' && state.theme !== 'host') return state.theme;
  const dark = hostTheme === 'dark' || (hostTheme !== 'light' && systemTheme.matches);
  return dark ? 'obsidian' : 'crystal';
}
const isReduced = () => state.reducedMotion || (!state.ignoreReducedMotion && systemMotion.matches);
function syncTabs() {
  if (!windowsEdition) return;
  const open = stage.isOpen();
  tabStage.setAttribute('aria-selected', String(open));
  tabStage.tabIndex = open ? 0 : -1;
  tabSettings.setAttribute('aria-selected', String(!open));
  tabSettings.tabIndex = open ? -1 : 0;
}
const stage = createTavernStage(actors, tavernWebgl, isReduced, {
  doc: document,
  sec: panel,
  foldBody: panel,
  getMainBlocks: () => [settings],
  getLang: () => 'zh-CN',
  uiText: () => i18n,
  getCurMascot: () => state.roster,
  setMascotValue: (roster, slot) => {
    if (!slot) {
      save({ roster });
      return;
    }
    const selected = actors.parseMascotSpec(roster);
    if (selected) save({ rosterSlots: { [slot]: Boolean(selected[slot === 'm' ? 'minis' : slot]) } });
  },
  isLightThemeNow: () => ['crystal', 'alabaster'].includes(displayTheme()),
  syncRoot: () => {
    syncTabs();
    if (!stage.isOpen() && (!windowsEdition || !document.hidden)) {
      const returnFocus = windowsEdition ? tabSettings : openStage;
      returnFocus.focus();
    }
  },
  BTN: 'prism-stage-button',
});
const stageFrame = stage.el.querySelector('[data-ag-stage-frame]');
const stageControls = stage.el.querySelectorAll('[data-ag-stage-frame], [data-ag-stage-dock], [data-ag-stage-presets]');
const stageBack = stage.el.querySelector('[data-ag-mascot-stage-back]');
const stageSize = document.querySelector('#stage-size');
if (windowsEdition) {
  stage.el.id = 'prism-stage-panel';
  stage.el.setAttribute('role', 'tabpanel');
  stage.el.setAttribute('aria-labelledby', tabStage.id);
  settings.setAttribute('role', 'tabpanel');
  settings.setAttribute('aria-labelledby', tabSettings.id);
  settings.tabIndex = 0;
  stage.el.append(stageSize);
}
let displayMode = 'inline';
let displayModes = [];

function fitStage() {
  if (!root.hasAttribute('data-composer-overlay') || !stage.isOpen()) return;
  // The main block includes the controls and bottom clearance. Only the frame can shrink.
  const surroundingHeight = main.getBoundingClientRect().height - stageFrame.getBoundingClientRect().height;
  const availableHeight = `${Math.floor(window.innerHeight - surroundingHeight)}px`;
  if (panel.style.getPropertyValue('--stage-available-height') !== availableHeight) {
    panel.style.setProperty('--stage-available-height', availableHeight);
  }
}

function updatePresentation(context) {
  const safeBottomInset = context?.safeAreaInsets?.bottom;
  if (windowsEdition && Number.isFinite(safeBottomInset)) {
    root.style.setProperty('--host-bottom-inset', `${safeBottomInset}px`);
  }
  if (context?.displayMode) displayMode = context.displayMode;
  if (context?.availableDisplayModes) displayModes = context.availableDisplayModes;
  root.dataset.displayMode = displayMode;
  root.toggleAttribute('data-composer-overlay', windowsEdition && window.innerWidth >= 600);
  const fullscreen = displayMode === 'fullscreen';
  stageSize.hidden = !windowsEdition || !displayModes.includes(fullscreen ? 'inline' : 'fullscreen');
  stageSize.textContent = fullscreen ? '还原舞台' : '放大舞台';
  fitStage();
}

stageSize.addEventListener('click', async () => {
  const mode = displayMode === 'fullscreen' ? 'inline' : 'fullscreen';
  stageSize.disabled = true;
  try {
    const result = await app.requestDisplayMode({ mode });
    updatePresentation({ displayMode: result.mode });
    if (result.mode !== mode) showPreferenceStatus('宿主保留了当前舞台大小。');
  } catch {
    showPreferenceStatus('未能切换舞台大小。', true);
  } finally {
    stageSize.disabled = false;
  }
});

function render() {
  const ready = connected && queue.ready;
  root.dataset.theme = displayTheme();
  root.toggleAttribute('data-reduced-motion', isReduced());
  renderAppearance(state, ready, hostTheme, isReduced());
  for (const section of stageControls) section.inert = !ready;
  if (retryPreferences) {
    retryPreferences.hidden = ready || !readFailed;
    retryPreferences.disabled = reading;
  }
  syncTabs();
  stage.sync();
  stage.renderNow();
}

function readSnapshot(result) {
  const validate = windowsEdition ? validateWindowsSnapshot : validateSnapshot;
  return result?.isError ? null : validate(result?.structuredContent?.state);
}

function acceptInitialSnapshot(result) {
  if (queue.ready) return true;
  const next = readSnapshot(result);
  if (!next) return false;
  queue.accept(next);
  showPreferenceStatus(result.structuredContent.repaired
    ? '偏好文件有误，已载入默认阵容。更改一次即可重新保存。'
    : windowsEdition ? '' : '已载入本地阵容。', result.structuredContent.repaired);
  return true;
}

async function loadPreferences() {
  if (reading || (connected && queue.ready)) return;
  reading = true;
  showPreferenceStatus('正在读取本地 Prism 偏好…');
  render();
  try {
    if (!connected) {
      await app.connect();
      connected = true;
      hostTheme = app.getHostContext()?.theme;
      updatePresentation(app.getHostContext());
    }
    if (!queue.ready) {
      const result = await app.callServerTool({ name: 'read_prism_preferences', arguments: {} });
      if (!acceptInitialSnapshot(result)) throw new Error('Invalid preference snapshot');
    }
    readFailed = false;
  } catch {
    if (!connected || !queue.ready) {
      readFailed = true;
      showPreferenceStatus('未能读取本地偏好。请重试，或从桌面本地会话重开酒馆。', true);
    }
  } finally {
    reading = false;
    render();
  }
}

async function refreshPreferences() {
  if (!connected || !queue.ready || document.hidden) return;
  if (queue.saving) {
    refreshPending = true;
    return;
  }
  if (reading) return;
  refreshPending = false;
  reading = true;
  const revision = queue.revision;
  try {
    const result = await app.callServerTool({ name: 'read_prism_preferences', arguments: {} });
    if (revision !== queue.revision) {
      refreshPending = true;
      return;
    }
    const next = readSnapshot(result);
    if (next) {
      queue.accept(next);
    }
  } catch {
    // Keep the last confirmed preferences when an automatic refresh fails.
  } finally {
    reading = false;
    if (refreshPending) void refreshPreferences();
  }
}

function showStage() {
  if (stage.isOpen()) return;
  stage.open();
  syncTabs();
  void refreshPreferences();
}
function openStageView() {
  showStage();
  stageBack.focus();
}
function selectView(tab) {
  if (tab === tabStage) showStage();
  else if (stage.isOpen()) stage.close();
  window.scrollTo(0, 0);
  tab.focus();
}
retryPreferences?.addEventListener('click', loadPreferences);
openStage.addEventListener('click', openStageView);
if (windowsEdition) {
  tabStage.addEventListener('click', () => selectView(tabStage));
  tabSettings.addEventListener('click', () => selectView(tabSettings));
  viewTabs.addEventListener('keydown', event => {
    let tab;
    if (event.key === 'Home') tab = tabStage;
    else if (event.key === 'End') tab = tabSettings;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      tab = event.target === tabStage ? tabSettings : tabStage;
    } else return;
    event.preventDefault();
    selectView(tab);
  });
}
app.onhostcontextchanged = context => {
  if (context.theme === 'dark' || context.theme === 'light') hostTheme = context.theme;
  updatePresentation(context);
  render();
};
app.ontoolresult = result => {
  if (queue.ready) void refreshPreferences();
  else acceptInitialSnapshot(result);
};
const viewVisibility = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) void refreshPreferences();
});
let stageLayoutFrame;
const stageLayout = windowsEdition ? new ResizeObserver(() => {
  stageLayoutFrame = requestAnimationFrame(fitStage);
}) : null;
function onViewportResize() {
  updatePresentation();
}
function dispose() {
  viewVisibility.disconnect();
  stageLayout?.disconnect();
  cancelAnimationFrame(stageLayoutFrame);
  window.removeEventListener('focus', refreshPreferences);
  window.removeEventListener('resize', onViewportResize);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  stage.dispose();
}
app.onteardown = async () => {
  dispose();
  return {};
};
systemMotion.addEventListener('change', render);
systemTheme.addEventListener('change', render);
window.addEventListener('focus', refreshPreferences);
window.addEventListener('resize', onViewportResize);
document.addEventListener('visibilitychange', onVisibilityChange);
function onVisibilityChange() {
  if (!document.hidden) void refreshPreferences();
}
window.addEventListener('pagehide', dispose, { once: true });
viewVisibility.observe(main);
stageLayout?.observe(main, { box: 'border-box' });

render();
stage.open();
syncTabs();
void loadPreferences();
