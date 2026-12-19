import template from '../plugins/prism/ui/tavern.html';
import tavernCss from '../plugins/prism/ui/tavern.css';
import dockCss from './dock.css';
import actors from '../vendor/prism/dual-mascot-rig.js';
import { bindAppearance, preferenceQueue } from '../plugins/prism/ui/preferences-ui.mjs';
import { windowsDefaults, windowsThemes, validateWindowsSnapshot } from '../shared/settings.cjs';

const prism = `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
  <path d="M16 2 30 26 16 30 2 26Z" fill="#9174f7"/>
  <path d="M16 2 16 20 2 26Z" fill="#67dfff"/>
  <path d="M16 2 30 26 16 20Z" fill="#c3a2ff"/>
  <path d="m16 20 14 6-14 4Z" fill="#ff9bbd"/>
  <path d="M16 2 30 26 16 20 2 26Z M16 2V20" fill="none" stroke="#ffffffad" stroke-linejoin="round"/>
</svg>`;
const slots = [['c', 'Claude 蟹', 'clawd'], ['k', 'Gemini 猫', 'cat'], ['d', 'GPT 白龙', 'dragon'],
  ['w', 'DeepSeek 蓝鲸', 'whale'], ['m', '迷你蟹 × 3']];
const presets = [['crab', '双宠经典'], ['quad', '四宠同台'], ['quad-minis', '全员上场'], ['off', '全员休息']];

export function createDockView(shadow, schedule) {
  const style = document.createElement('style');
  style.textContent = tavernCss.replaceAll(':root', '.dock') + '\n' + dockCss;
  const root = document.createElement('div');
  root.className = 'dock';
  root.dataset.prismWindows = '';
  root.innerHTML = `
    <button id="trigger" title="Prism · Alt + Shift + P" aria-label="Prism" aria-keyshortcuts="Alt+Shift+P"
      aria-controls="drawer" aria-expanded="false" hidden>${prism}</button>
    <section id="drawer" role="dialog" aria-label="Prism" tabindex="-1" inert>
      <div id="resize" role="separator" aria-label="调整宽度" aria-orientation="vertical" tabindex="0" title="拖动调整宽度，双击还原"></div>
      <header>${prism}<strong>Prism</strong>
        <button id="pin" title="固定面板" aria-label="固定面板" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14M8 4v7l-3 4h14l-3-4V4M12 15v6"/></svg>
        </button>
        <button id="close" title="关闭" aria-label="关闭"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
      </header>
      <div role="tablist" class="view-tabs" aria-label="Prism 设置">
        <button role="tab" aria-controls="prism-settings" id="appearance">外观与波纹</button>
        <button role="tab" aria-controls="roster" id="companions">桌宠</button>
      </div>
      <div class="scroll">
        <div id="prism-settings" role="tabpanel" aria-labelledby="appearance"></div>
        <div id="roster" role="tabpanel" aria-labelledby="companions">
          <h2 class="settings-heading">输入框上沿</h2>
          <fieldset disabled>
            <label>显示输入卡桌宠<input type="checkbox" id="show-pets"></label>
            ${slots.map(([key, label]) => `<button data-slot="${key}"><span>${label}</span><span></span></button>`).join('')}
          </fieldset>
          <h2 class="settings-heading">阵容预设</h2>
          <fieldset disabled class="presets">${presets.map(([key, label]) => `<button data-roster="${key}">${label}</button>`).join('')}</fieldset>
          <p>想预览动画舞台？从侧边栏或插件详情页选择「打开酒馆」。</p>
        </div>
      </div>
      <footer role="status">正在读取本地偏好…</footer>
    </section>`;
  shadow.append(style, root);
  const find = selector => root.querySelector(selector);
  const settings = find('#prism-settings');
  const source = document.createElement('template');
  source.innerHTML = template;
  settings.append(source.content.querySelector('#windows-settings').content);
  const stage = find('#open-stage');
  stage.textContent = '快捷选角';
  stage.setAttribute('aria-controls', 'roster');
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  function select(active, focus = false) {
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab === active));
      tab.tabIndex = tab === active ? 0 : -1;
      find('#' + tab.getAttribute('aria-controls')).hidden = tab !== active;
    }
    find('.scroll').scrollTop = 0;
    if (focus) active.focus({ preventScroll: true });
  }
  for (const tab of tabs) tab.onclick = () => select(tab);
  stage.onclick = () => select(tabs[1], true);
  find('.view-tabs').onkeydown = e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    select(e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[1] : tabs.find(tab => tab !== e.target), true);
  };
  select(tabs[0]);

  let current = windowsDefaults, pending, disposed = false, lastSnapshot, previewTheme;
  const status = find('footer');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  function showPreferenceStatus(message, error = false) {
    status.textContent = message;
    status.toggleAttribute('data-error', error);
  }
  function submit(patch) {
    if (disposed || pending) return Promise.reject();
    return new Promise(resolve => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        pending = null;
        resolve({ uncertain: true });
      }, 30000);
      pending = { id, patch, resolve, timer };
      // A hint only. The bridge still reads and validates the request on its own.
      try { globalThis.__prismDockChanged?.(''); } catch { /* heartbeat will pick it up */ }
    });
  }
  const queue = preferenceQueue({
    windowsEdition: true, validate: validateWindowsSnapshot, render, showPreferenceStatus,
    onIdle() {
      if (!previewTheme) return;
      previewTheme = undefined;
      schedule();
    },
    async submit(fields) {
      const result = await submit(fields);
      if (!result?.uncertain) return result;
      // The write may already be on disk. Read it back instead of replaying a new write.
      const read = await submit(null);
      return { uncertain: true, structuredContent: read?.structuredContent };
    },
  });
  const appearance = bindAppearance(settings, true, fields => {
    if (queue.ready && windowsThemes.includes(fields.theme)) {
      previewTheme = fields.theme;
      schedule();
    }
    queue.save(fields);
  });
  const pets = find('#show-pets');
  pets.onchange = () => queue.save({ desktopPets: pets.checked });
  const choices = root.querySelectorAll('[data-slot]');
  const lineups = root.querySelectorAll('[data-roster]');
  for (const [index, button] of choices.entries()) {
    // Single idle frame from the existing rig. No stage, animation loop or WebGL context.
    const icon = document.createElement('canvas');
    icon.width = 48;
    icon.height = 36;
    icon.setAttribute('aria-hidden', 'true');
    const ctx = icon.getContext('2d');
    const kind = slots[index][2];
    if (kind) actors.mascotArt.drawMainActor(ctx, kind, 'idle', 0, 4, 4, 2, { noShadow: true });
    else {
      actors.mascotArt.drawMiniCrab(ctx, 'wizard', 'idle', 16, 7, 1);
      actors.mascotArt.drawMiniCrab(ctx, 'shades', 'idle', 24, 16, 1);
      actors.mascotArt.drawMiniCrab(ctx, 'cowboy', 'idle', 8, 16, 1);
    }
    button.prepend(icon);
    button.onclick = () => queue.save({ rosterSlots: { [button.dataset.slot]: button.getAttribute('aria-pressed') !== 'true' } });
  }
  for (const button of lineups) button.onclick = () => queue.save({ roster: button.dataset.roster });

  function theme() {
    const html = document.documentElement;
    if (html.classList.contains('dark') || html.dataset.theme === 'dark') return 'dark';
    if (html.classList.contains('light') || html.dataset.theme === 'light') return 'light';
    return scheme.matches ? 'dark' : 'light';
  }
  function render(state) {
    current = state;
    const reduced = state.reducedMotion || (!state.ignoreReducedMotion && motion.matches);
    const color = theme();
    root.dataset.theme = color === 'dark' ? 'obsidian' : 'crystal';
    root.toggleAttribute('data-reduced-motion', reduced);
    appearance(state, queue.ready, color, reduced);
    for (const group of root.querySelectorAll('#roster fieldset')) group.disabled = !queue.ready;
    pets.checked = state.desktopPets;
    const spec = actors.parseMascotSpec(state.roster);
    for (const button of choices) {
      const key = button.dataset.slot;
      const active = Boolean(spec[key === 'm' ? 'minis' : key]);
      button.setAttribute('aria-pressed', String(active));
      button.lastElementChild.textContent = active ? '上场' : '休息';
    }
    for (const button of lineups) button.setAttribute('aria-pressed', String(state.roster === button.dataset.roster));
  }
  async function opened() {
    if (queue.ready || pending) return;
    showPreferenceStatus('正在读取本地偏好…');
    const reply = await submit(null).catch(() => null);
    if (disposed || queue.ready) return;
    const snapshot = validateWindowsSnapshot(reply?.structuredContent?.state);
    if (!snapshot) return showPreferenceStatus('读取失败，请重新打开面板或从酒馆检查偏好。', true);
    queue.accept(snapshot);
    showPreferenceStatus(reply.structuredContent.repaired ? '已载入默认设置，更改后重新保存。' : '已连接 Prism');
  }
  render(current);
  return {
    root, find, opened,
    get previewTheme() { return previewTheme; },
    refresh(snapshot) {
      const stamp = JSON.stringify(snapshot);
      if (!snapshot && lastSnapshot && !queue.saving && !pending) {
        // Only react to the transition. A repaired read can legitimately return
        // defaults until the next edit replaces a corrupt file.
        lastSnapshot = undefined;
        queue.invalidate();
        if (!find('#drawer').inert) void opened();
      } else if (snapshot && !queue.saving && pending?.patch !== null && (!queue.ready || lastSnapshot !== stamp)) {
        if (!queue.ready) showPreferenceStatus('已连接 Prism');
        lastSnapshot = stamp;
        queue.accept(snapshot);
      } else if (root.dataset.theme !== (theme() === 'dark' ? 'obsidian' : 'crystal') ||
          root.hasAttribute('data-reduced-motion') !== (current.reducedMotion || (!current.ignoreReducedMotion && motion.matches))) {
        render(current);
      }
    },
    exchange(reply) {
      if (!pending) return null;
      if (reply?.id === pending.id) {
        clearTimeout(pending.timer);
        // A file can disappear even before the first refresh following a write.
        const saved = reply.structuredContent;
        if (saved?.state) lastSnapshot = pending.patch === null && saved.repaired ? undefined : JSON.stringify(saved.state);
        pending.resolve(reply);
        pending = null;
      } else {
        // Keep offering this exact request until the bridge acknowledges its ID.
        return { id: pending.id, patch: pending.patch };
      }
      return null;
    },
    dispose() {
      disposed = true;
      if (pending) {
        clearTimeout(pending.timer);
        pending.resolve(null);
        pending = null;
      }
    },
  };
}
