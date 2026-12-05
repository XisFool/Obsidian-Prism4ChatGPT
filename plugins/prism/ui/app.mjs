import { App } from '@modelcontextprotocol/ext-apps';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import tavernWebgl from '../../../vendor/prism/octopath-stage-webgl.js';
import { createTavernStage } from '../../../vendor/prism/panel-stage.mjs';
import { applyPreferencePatch, defaults, validateSnapshot, windowsDefaults, validateWindowsSnapshot } from '../../../shared/settings.cjs';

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
const panel = document.querySelector('#tavern');
const settings = document.querySelector('#prism-settings');
if (windowsEdition) settings.replaceChildren(document.querySelector('#windows-settings').content);
const openStage = document.querySelector('#open-stage');
const controls = settings.querySelectorAll('fieldset');
const start = document.querySelector('#start');
const startStatus = document.querySelector('#start-status');
const retryPreferences = document.querySelector('#retry-preferences');
const theme = document.querySelector('#theme');
const themeOptions = settings.querySelectorAll('input[name="theme"]');
const enabled = document.querySelector('#enabled');
const background = document.querySelector('#chat-background');
const backgroundOptions = settings.querySelectorAll('#background-heading + fieldset input[type="radio"]');
const pets = document.querySelector('#pets');
const motion = document.querySelector('#motion');
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const app = new App({ name: 'Prism Tavern', version: windowsEdition ? '0.2.0-preview.7' : '0.1.2' },
  windowsEdition ? { availableDisplayModes: ['inline', 'fullscreen'] } : {});
let state = windowsEdition ? windowsDefaults : defaults;
let confirmedState;
let pendingFields = {};
let hostTheme;
let connected = false;
let reading = false;
let readFailed = false;
let saving = false;
let starting = false;
let writeRevision = 0;
let refreshPending = false;

root.toggleAttribute('data-prism-windows', windowsEdition);

function showPreferenceStatus(message, isError = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', isError);
}

function displayTheme() {
  return state.theme === 'auto'
    ? (hostTheme ?? (systemTheme.matches ? 'dark' : 'light')) === 'dark' ? 'obsidian' : 'crystal'
    : state.theme;
}
const isReduced = () => state.reducedMotion || systemMotion.matches;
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
  syncRoot: () => { if (!stage.isOpen() && (!windowsEdition || !document.hidden)) openStage.focus(); },
  BTN: 'prism-stage-button',
});
const stageControls = stage.el.querySelectorAll('[data-ag-stage-frame], [data-ag-stage-dock], [data-ag-stage-presets]');
const stageBack = stage.el.querySelector('[data-ag-mascot-stage-back]');
const stageSize = document.querySelector('#stage-size');
if (windowsEdition) stage.el.append(stageSize);
let displayMode = 'inline';
let displayModes = [];

function updatePresentation(context) {
  if (windowsEdition && Number.isFinite(context?.safeAreaInsets?.bottom)) {
    root.style.setProperty('--host-bottom-inset', `${context.safeAreaInsets.bottom}px`);
  }
  if (context?.displayMode) displayMode = context.displayMode;
  if (context?.availableDisplayModes) displayModes = context.availableDisplayModes;
  const fullscreen = displayMode === 'fullscreen';
  stageSize.hidden = !windowsEdition || !displayModes.includes(fullscreen ? 'inline' : 'fullscreen');
  stageSize.textContent = fullscreen ? '还原舞台' : '放大舞台';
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
  const ready = connected && Boolean(confirmedState);
  root.dataset.theme = displayTheme();
  root.toggleAttribute('data-reduced-motion', isReduced());
  if (windowsEdition) {
    for (const option of themeOptions) option.checked = option.value === state.theme;
    background.checked = state.backgroundRipples;
    for (const option of backgroundOptions) option.checked = option.value === String(state[option.name]);
    pets.checked = state.desktopPets;
  } else {
    theme.value = state.theme;
    enabled.checked = state.enabled;
    start.disabled = !ready || starting;
  }
  motion.checked = state.reducedMotion;
  for (const fieldset of controls) fieldset.disabled = !ready;
  for (const section of stageControls) section.inert = !ready;
  if (retryPreferences) {
    retryPreferences.hidden = ready || !readFailed;
    retryPreferences.disabled = reading;
  }
  stage.sync();
  stage.renderNow();
}

function readSnapshot(result) {
  const validate = windowsEdition ? validateWindowsSnapshot : validateSnapshot;
  return result?.isError ? null : validate(result?.structuredContent?.state);
}

function acceptInitialSnapshot(result) {
  if (confirmedState) return true;
  const next = readSnapshot(result);
  if (!next) return false;
  confirmedState = next;
  state = next;
  showPreferenceStatus(result.structuredContent.repaired
    ? '偏好文件有误，已载入默认阵容。更改一次即可重新保存。'
    : windowsEdition ? '' : '已载入本地阵容。', result.structuredContent.repaired);
  render();
  return true;
}

async function loadPreferences() {
  if (reading || (connected && confirmedState)) return;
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
    if (!confirmedState) {
      const result = await app.callServerTool({ name: 'read_prism_preferences', arguments: {} });
      if (!acceptInitialSnapshot(result)) throw new Error('Invalid preference snapshot');
    }
    readFailed = false;
  } catch {
    if (!connected || !confirmedState) {
      readFailed = true;
      showPreferenceStatus('未能读取本地偏好。请重试，或从桌面本地会话重开酒馆。', true);
    }
  } finally {
    reading = false;
    render();
  }
}

async function refreshPreferences() {
  if (!connected || !confirmedState || document.hidden) return;
  if (saving) {
    refreshPending = true;
    return;
  }
  if (reading) return;
  refreshPending = false;
  reading = true;
  const revision = writeRevision;
  try {
    const result = await app.callServerTool({ name: 'read_prism_preferences', arguments: {} });
    if (revision !== writeRevision) {
      refreshPending = true;
      return;
    }
    const next = readSnapshot(result);
    if (next) {
      confirmedState = next;
      state = next;
      render();
    }
  } catch {
    // Keep the last confirmed preferences when an automatic refresh fails.
  } finally {
    reading = false;
    if (refreshPending) void refreshPreferences();
  }
}

function mergePatches(previous, next) {
  const merged = { ...previous, ...next };
  if (next.roster !== undefined) {
    if (!next.rosterSlots) delete merged.rosterSlots;
  } else if (previous.rosterSlots && next.rosterSlots) {
    merged.rosterSlots = { ...previous.rosterSlots, ...next.rosterSlots };
  }
  return merged;
}

function save(fields) {
  if (!connected || !confirmedState) return;
  writeRevision += 1;
  pendingFields = mergePatches(pendingFields, fields);
  state = applyPreferencePatch(state, fields);
  render();
  if (!saving) void flushPreferences();
}

async function flushPreferences() {
  saving = true;
  showPreferenceStatus('正在保存阵容和偏好…');
  try {
    while (Object.keys(pendingFields).length) {
      const fields = pendingFields;
      pendingFields = {};
      try {
        const result = await app.callServerTool({ name: 'save_prism_preferences', arguments: fields });
        const next = readSnapshot(result);
        if (!next) throw new Error('Invalid preference snapshot');
        confirmedState = next;
      } catch (error) {
        if (!Object.keys(pendingFields).length) throw error;
        pendingFields = mergePatches(fields, pendingFields);
      }
      state = applyPreferencePatch(confirmedState, pendingFields);
      render();
    }
    showPreferenceStatus(windowsEdition ? '已保存。' : '阵容和偏好已保存。');
  } catch {
    state = confirmedState;
    showPreferenceStatus(windowsEdition ? '保存失败，已恢复上次设置。请重新调整。' : '保存失败。请重试。', true);
    render();
  } finally {
    saving = false;
    if (refreshPending) void refreshPreferences();
  }
}

retryPreferences?.addEventListener('click', loadPreferences);
openStage.addEventListener('click', () => {
  stage.open();
  stageBack.focus();
  void refreshPreferences();
});
theme?.addEventListener('change', () => save({ theme: theme.value }));
for (const option of themeOptions) option.addEventListener('change', () => save({ theme: option.value }));
enabled?.addEventListener('change', () => save({ enabled: enabled.checked }));
background?.addEventListener('change', () => save({ backgroundRipples: background.checked }));
for (const option of backgroundOptions) {
  option.addEventListener('change', () => save({
    [option.name]: option.name === 'ambientGlow' ? Number(option.value) : option.value,
  }));
}
pets?.addEventListener('change', () => save({ desktopPets: pets.checked }));
motion.addEventListener('change', () => save({ reducedMotion: motion.checked }));
start?.addEventListener('click', async () => {
  if (!connected || !confirmedState || starting) return;
  starting = true;
  startStatus.textContent = '正在启动浮层…';
  render();
  try {
    const result = await app.callServerTool({ name: 'start_prism_companion', arguments: {} });
    startStatus.textContent = result.structuredContent?.launched
      ? 'Windows 已收到启动请求。'
      : '请在 Windows 开始菜单打开 Prism ChatGPT。';
  } catch {
    startStatus.textContent = '请在 Windows 开始菜单打开 Prism ChatGPT。';
  } finally {
    starting = false;
    render();
  }
});

app.onhostcontextchanged = context => {
  if (context.theme) hostTheme = context.theme;
  updatePresentation(context);
  render();
};
app.ontoolresult = result => {
  if (confirmedState) void refreshPreferences();
  else acceptInitialSnapshot(result);
};
const viewVisibility = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) void refreshPreferences();
});
function dispose() {
  viewVisibility.disconnect();
  window.removeEventListener('focus', refreshPreferences);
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
document.addEventListener('visibilitychange', onVisibilityChange);
function onVisibilityChange() {
  // The sidebar hides and reuses the webview when the user leaves the tavern.
  if (windowsEdition && document.hidden && stage.isOpen()) {
    stage.close();
    window.scrollTo(0, 0);
  }
  void refreshPreferences();
}
window.addEventListener('pagehide', dispose, { once: true });
viewVisibility.observe(document.querySelector('main'));

render();
if (!windowsEdition) stage.open();
void loadPreferences();
