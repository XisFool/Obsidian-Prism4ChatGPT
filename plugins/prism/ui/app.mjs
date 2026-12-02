import { App } from '@modelcontextprotocol/ext-apps';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import tavernWebgl from '../../../vendor/prism/octopath-stage-webgl.js';
import { createTavernStage } from '../../../vendor/prism/panel-stage.mjs';
import { defaults, validateSnapshot } from '../../../shared/settings.cjs';

const i18n = {
  mascotStageTitle: '选角舞台',
  mascotStageHint: '点击舞台或名牌，切换伙伴。',
  mascotSpeciesCrab: '小蟹',
  mascotSpeciesCat: '紫猫',
  mascotSpeciesDragon: '白龙',
  mascotSpeciesWhale: 'Deepy 蓝鲸',
  mascotStageMinisSlot: '迷你蟹',
  mascotStageActiveOn: '上场',
  mascotStageActiveOff: '休息',
  mascotStagePresetDual: '经典双宠',
  mascotStagePresetQuad: '四只伙伴',
  optMascotQuadMinis: '全员上场',
  mascotStagePresetOff: '全员休息',
};
const root = document.documentElement;
const status = document.querySelector('[role="status"]');
const panel = document.querySelector('#tavern');
const controls = document.querySelector('#preferences');
const start = document.querySelector('#start');
const theme = document.querySelector('#theme');
const enabled = document.querySelector('#enabled');
const motion = document.querySelector('#motion');
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const app = new App({ name: 'Prism Tavern', version: '0.1.0' });
let state = defaults;
let hostTheme;
let ready = false;
let busy = false;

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
  getMainBlocks: () => [],
  getLang: () => 'zh-CN',
  uiText: () => i18n,
  getCurMascot: () => state.roster,
  setMascotValue: roster => { void save({ roster }); },
  isLightThemeNow: () => ['crystal', 'alabaster'].includes(displayTheme()),
  syncRoot: () => {},
  BTN: 'prism-stage-button',
});

function render() {
  root.dataset.theme = displayTheme();
  root.toggleAttribute('data-reduced-motion', isReduced());
  theme.value = state.theme;
  enabled.checked = state.enabled;
  motion.checked = state.reducedMotion;
  controls.disabled = !ready || busy;
  start.disabled = !ready || busy;
  panel.inert = !ready || busy;
  stage.sync();
  stage.renderNow();
}

function showBackend() {
  stage.canvas.setAttribute('role', 'img');
  stage.canvas.setAttribute('aria-label', '酒馆舞台（' + (stage.getBackend() === 'webgl2' ? 'WebGL2' : 'Canvas 2D') + '）');
}

function acceptResult(value) {
  const next = !value?.isError && validateSnapshot(value?.structuredContent?.state);
  if (!next) return false;
  state = next;
  ready = true;
  return true;
}

async function save(fields) {
  if (!ready || busy) return;
  const previous = state;
  busy = true;
  state = { ...state, ...fields };
  render();
  try {
    const result = await app.callServerTool({ name: 'save_prism_preferences', arguments: fields });
    if (!acceptResult(result)) throw new Error('Invalid response');
    status.textContent = '阵容和偏好已保存。';
  } catch {
    state = previous;
    status.textContent = '保存失败。请重试。';
  } finally {
    busy = false;
    render();
    showBackend();
  }
}

theme.addEventListener('change', () => save({ theme: theme.value }));
enabled.addEventListener('change', () => save({ enabled: enabled.checked }));
motion.addEventListener('change', () => save({ reducedMotion: motion.checked }));
start.addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  render();
  try {
    const result = await app.callServerTool({ name: 'start_prism_companion', arguments: {} });
    status.textContent = result.structuredContent?.launched
      ? 'Windows 已收到启动请求。'
      : '请在 Windows 开始菜单打开 Prism ChatGPT。';
  } catch {
    status.textContent = '请在 Windows 开始菜单打开 Prism ChatGPT。';
  } finally {
    busy = false;
    render();
  }
});

app.onhostcontextchanged = context => {
  if (context.theme) hostTheme = context.theme;
  render();
};
app.ontoolresult = result => {
  if (!ready && acceptResult(result)) render();
};
app.onteardown = async () => {
  stage.dispose();
  return {};
};
systemMotion.addEventListener('change', render);
systemTheme.addEventListener('change', render);
window.addEventListener('pagehide', () => stage.dispose(), { once: true });
panel.addEventListener('webglcontextlost', () => setTimeout(showBackend), true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) showBackend(); });

render();
stage.open();
showBackend();
app.connect().then(async () => {
  hostTheme = app.getHostContext()?.theme;
  const result = await app.callServerTool({ name: 'read_prism_preferences', arguments: {} });
  if (!acceptResult(result) && !ready) throw new Error('Could not read settings');
  status.textContent = result.structuredContent?.repaired
    ? '偏好文件有误，已载入默认阵容。更改一次即可重新保存。'
    : '已载入本地阵容。';
  render();
}).catch(() => {
  status.textContent = ready ? '已载入本地阵容。' : '酒馆需要本地 MCP 会话。请在桌面本地会话重开。';
});
