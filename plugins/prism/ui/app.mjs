import { App } from '@modelcontextprotocol/ext-apps';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import tavernWebgl from '../../../vendor/prism/octopath-stage-webgl.js';
import { createTavernStage } from '../../../vendor/prism/panel-stage.mjs';
import { applyPreferencePatch, defaults, focusScenePreset, validateSnapshot, windowsDefaults, validateWindowsSnapshot } from '../../../shared/settings.cjs';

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
const controls = settings.querySelectorAll(':scope > fieldset, .settings-card > fieldset');
const start = document.querySelector('#start');
const startStatus = document.querySelector('#start-status');
const retryPreferences = document.querySelector('#retry-preferences');
const theme = document.querySelector('#theme');
const radioOptions = settings.querySelectorAll('input[type="radio"]');
const scenePresetButtons = settings.querySelectorAll('[data-scene-preset]');
const enabled = document.querySelector('#enabled');
const themeApplication = settings.querySelector('#theme-application');
const background = document.querySelector('#chat-background');
const backgroundDescription = settings.querySelector('#background-description');
const backgroundSubgroup = settings.querySelector('[data-background-controls]');
const darkAuraStyleDescription = settings.querySelector('#dark-aura-style-description');
const darkGlowDescription = settings.querySelector('#dark-glow-description');
const pointerAura = document.querySelector('#pointer-aura');
const pointerAuraDescription = settings.querySelector('#pointer-aura-description');
const pets = document.querySelector('#pets');
const motion = document.querySelector('#motion');
const ignoreReducedMotion = document.querySelector('#ignore-reduced-motion');
const scenePresets = {
  ultra: { backgroundRipples: true, ambientGlow: 100, darkAuraStyle: 'prism', rippleStrength: 'full', pointerAura: true, reducedMotion: false, targetFps: '180' },
  focus: focusScenePreset,
  eco: { backgroundRipples: true, ambientGlow: 35, rippleStrength: 'off', pointerAura: false, reducedMotion: true, targetFps: '60' },
};
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const app = new App({ name: 'Prism Tavern', version: windowsEdition ? '0.2.0-preview.10' : '0.1.2' },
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

function describeThemeApplication() {
  if (!state.backgroundRipples) return '聊天背景已关闭，配色和光谱仍可预设。';
  if (state.theme === 'host') return '';
  if (hostTheme !== 'dark' && hostTheme !== 'light') return '聊天背景会按 ChatGPT 的明暗外观适配。';
  const scheme = hostTheme === 'dark' ? '深色' : '浅色';
  if (state.theme === 'auto') {
    const palette = hostTheme === 'dark' ? '深空黑曜' : '白昼冷晶';
    return `按宿主报告的${scheme}外观，自动选择${palette}。`;
  }
  return `按宿主报告的${scheme}外观，使用所选配色的${scheme}版本。`;
}

function renderAppearanceHints(ready) {
  const application = ready ? describeThemeApplication() : '';
  themeApplication.textContent = application;
  themeApplication.hidden = !application;
  backgroundDescription.textContent = ready && !state.backgroundRipples
    ? '下方光效设置已停用，重新开启背景后可继续调整。'
    : '关闭后恢复 ChatGPT 原生背景与静态区。';

  const canPreset = ready && state.backgroundRipples;
  const auraPreset = canPreset && state.ambientGlow === 0
    ? '氛围光已关闭，可预设。'
    : canPreset && hostTheme === 'light' ? '宿主报告为浅色，可预设。' : '';
  const customSpectrum = canPreset && state.accentTone !== 'follow';
  const stylePreset = auraPreset || (customSpectrum ? '可预设。' : '');
  darkAuraStyleDescription.textContent = stylePreset + (customSpectrum
    ? '手选光效色调优先。切回「随主题」后，深色外观下应用所选风格。'
    : '在 ChatGPT 深色外观下生效。手选光效色调优先。');
  darkGlowDescription.textContent = auraPreset + '在 ChatGPT 深色外观下调节底部极光展开宽度。';

  let pointerRestriction;
  if (canPreset) {
    if (state.reducedMotion) pointerRestriction = '已开启减少动态效果';
    else if (isReduced()) pointerRestriction = '系统正在减弱动画';
    else if (state.rippleStrength === 'off') pointerRestriction = '波纹强度已关闭';
    else if (state.rippleTrigger === 'typing') pointerRestriction = '波纹仅由打字触发';
  }
  pointerAuraDescription.textContent = pointerRestriction
    ? `${pointerRestriction}，可预设光标效果。`
    : '鼠标划过聊天空白区时产生轻掠尾迹与柔光跟随。';
}

function render() {
  const ready = connected && Boolean(confirmedState);
  root.dataset.theme = displayTheme();
  root.toggleAttribute('data-reduced-motion', isReduced());
  for (const fieldset of controls) fieldset.disabled = !ready;
  if (windowsEdition) {
    for (const option of radioOptions) {
      option.checked = option.value === String(state[option.name]);
      if (option.name === 'targetFps') option.disabled = state.reducedMotion;
    }
    background.checked = state.backgroundRipples;
    pointerAura.checked = state.pointerAura;
    pets.checked = state.desktopPets;
    ignoreReducedMotion.checked = state.ignoreReducedMotion;
    backgroundSubgroup.disabled = !ready || !state.backgroundRipples;
    renderAppearanceHints(ready);
    ignoreReducedMotion.disabled = !ready || state.reducedMotion;
    for (const button of scenePresetButtons) {
      const preset = scenePresets[button.dataset.scenePreset];
      const active = Object.entries(preset).every(([key, value]) => state[key] === value);
      button.disabled = !ready;
      button.setAttribute('aria-pressed', String(active));
    }
  } else {
    theme.value = state.theme;
    enabled.checked = state.enabled;
    start.disabled = !ready || starting;
  }
  motion.checked = state.reducedMotion;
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
  let hostAppearance;
  try {
    while (Object.keys(pendingFields).length) {
      const fields = pendingFields;
      pendingFields = {};
      try {
        const syncHostAppearance = windowsEdition && Object.hasOwn(fields, 'theme');
        const args = syncHostAppearance ? { ...fields, syncHostAppearance: true } : fields;
        const result = await app.callServerTool({ name: 'save_prism_preferences', arguments: args });
        const next = readSnapshot(result);
        if (!next) throw new Error('Invalid preference snapshot');
        confirmedState = next;
        if (syncHostAppearance) hostAppearance = result.structuredContent.hostAppearance;
      } catch (error) {
        if (!Object.keys(pendingFields).length) throw error;
        pendingFields = mergePatches(fields, pendingFields);
      }
      state = applyPreferencePatch(confirmedState, pendingFields);
      render();
    }
    if (hostAppearance === 'applied') showPreferenceStatus('已保存并应用 ChatGPT 外观。');
    else if (hostAppearance === 'failed') showPreferenceStatus('配色已保存。应用 ChatGPT 外观失败，请重试。', true);
    else if (hostAppearance === 'unavailable') showPreferenceStatus('配色已保存。请确认 Prism 已启用，然后重新点选配色以应用 ChatGPT 外观。', true);
    else showPreferenceStatus(windowsEdition ? '已保存。' : '阵容和偏好已保存。');
  } catch {
    state = confirmedState;
    showPreferenceStatus(windowsEdition ? '保存失败，已恢复上次设置。请重新调整。' : '保存失败。请重试。', true);
    render();
  } finally {
    saving = false;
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
theme?.addEventListener('change', () => save({ theme: theme.value }));
enabled?.addEventListener('change', () => save({ enabled: enabled.checked }));
background?.addEventListener('change', () => save({ backgroundRipples: background.checked }));
pointerAura?.addEventListener('change', () => save({ pointerAura: pointerAura.checked }));
for (const option of radioOptions) {
  if (windowsEdition && option.name === 'theme' && option.value !== 'auto') {
    option.addEventListener('click', () => {
      if (state.theme === option.value) save({ theme: option.value });
    });
  }
  option.addEventListener('change', () => save({
    [option.name]: option.name === 'ambientGlow' ? Number(option.value) : option.value,
  }));
}
for (const button of scenePresetButtons) {
  button.addEventListener('click', () => {
    const preset = scenePresets[button.dataset.scenePreset];
    if (preset) save(preset);
  });
}
pets?.addEventListener('change', () => save({ desktopPets: pets.checked }));
motion.addEventListener('change', () => save({ reducedMotion: motion.checked }));
ignoreReducedMotion?.addEventListener('change', () => save({ ignoreReducedMotion: ignoreReducedMotion.checked }));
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
  if (context.theme === 'dark' || context.theme === 'light') hostTheme = context.theme;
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
