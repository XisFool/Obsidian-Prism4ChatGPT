import { applyPreferencePatch, focusScenePreset } from '../../../shared/settings.cjs';

export function bindAppearance(settings, windowsEdition, save) {
  const controls = settings.querySelectorAll(':scope > fieldset, .settings-card > fieldset');
  const theme = settings.querySelector('#theme');
  const radioOptions = settings.querySelectorAll('input[type="radio"]');
  const scenePresetButtons = settings.querySelectorAll('[data-scene-preset]');
  const themeApplication = settings.querySelector('#theme-application');
  const background = settings.querySelector('#chat-background');
  const backgroundDescription = settings.querySelector('#background-description');
  const backgroundSubgroup = settings.querySelector('[data-background-controls]');
  const darkAuraStyleDescription = settings.querySelector('#dark-aura-style-description');
  const darkGlowDescription = settings.querySelector('#dark-glow-description');
  const pointerAura = settings.querySelector('#pointer-aura');
  const pointerAuraDescription = settings.querySelector('#pointer-aura-description');
  const pets = settings.querySelector('#pets');
  const motion = settings.querySelector('#motion');
  const ignoreReducedMotion = settings.querySelector('#ignore-reduced-motion');
  const scenePresets = {
    ultra: { backgroundRipples: true, ambientGlow: 100, darkAuraStyle: 'prism', rippleStrength: 'full', pointerAura: true, reducedMotion: false, targetFps: '180' },
    focus: focusScenePreset,
    eco: { backgroundRipples: true, ambientGlow: 35, rippleStrength: 'off', pointerAura: false, reducedMotion: true, targetFps: '60' },
  };
  let selectedTheme;

  theme?.addEventListener('change', () => save({ theme: theme.value }));
  background?.addEventListener('change', () => save({ backgroundRipples: background.checked }));
  pointerAura?.addEventListener('change', () => save({ pointerAura: pointerAura.checked }));
  for (const option of radioOptions) {
    if (windowsEdition && option.name === 'theme' && option.value !== 'auto') {
      option.addEventListener('click', () => {
        if (option.value === selectedTheme) save({ theme: option.value });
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

  function describeThemeApplication(state, hostTheme) {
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

  function renderAppearanceHints(ready, state, hostTheme, reduced) {
    const application = ready ? describeThemeApplication(state, hostTheme) : '';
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
      else if (reduced) pointerRestriction = '系统正在减弱动画';
      else if (state.rippleStrength === 'off') pointerRestriction = '波纹强度已关闭';
      else if (state.rippleTrigger === 'typing') pointerRestriction = '波纹仅由打字触发';
    }
    pointerAuraDescription.textContent = pointerRestriction
      ? `${pointerRestriction}，可预设光标效果。`
      : '鼠标划过聊天空白区时产生轻掠尾迹与柔光跟随。';
  }

  return (state, ready, hostTheme, reduced) => {
    selectedTheme = state.theme;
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
      renderAppearanceHints(ready, state, hostTheme, reduced);
      ignoreReducedMotion.disabled = !ready || state.reducedMotion;
      for (const button of scenePresetButtons) {
        const preset = scenePresets[button.dataset.scenePreset];
        const active = Object.entries(preset).every(([key, value]) => state[key] === value);
        button.disabled = !ready;
        button.setAttribute('aria-pressed', String(active));
      }
    } else {
      theme.value = state.theme;
    }
    motion.checked = state.reducedMotion;
  };
}

export function preferenceQueue({ windowsEdition, validate, submit, render, showPreferenceStatus, onIdle }) {
  let confirmedState, current, pendingFields = {}, saving = false, writeRevision = 0;

  function update(next) {
    current = next;
    render(next);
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
    if (!confirmedState) return;
    writeRevision += 1;
    pendingFields = mergePatches(pendingFields, fields);
    update(applyPreferencePatch(current, fields));
    if (!saving) void flushPreferences();
  }

  async function flushPreferences() {
    saving = true;
    showPreferenceStatus('正在保存阵容和偏好…');
    let hostAppearance, uncertain = false;
    try {
      while (Object.keys(pendingFields).length) {
        const fields = pendingFields;
        pendingFields = {};
        try {
          const result = await submit(fields);
          const next = result?.isError ? null : validate(result?.structuredContent?.state);
          if (result?.uncertain) {
            uncertain = true;
            if (!next) {
              pendingFields = {};
              confirmedState = undefined;
              render(current);
              showPreferenceStatus('无法确认保存结果或读取偏好。请重新打开面板并检查更改。', true);
              return;
            }
          }
          if (!next) throw new Error('Invalid preference snapshot');
          confirmedState = next;
          if (windowsEdition && Object.hasOwn(fields, 'theme')) hostAppearance = result.structuredContent.hostAppearance;
        } catch (error) {
          if (!Object.keys(pendingFields).length) throw error;
          pendingFields = mergePatches(fields, pendingFields);
        }
        update(applyPreferencePatch(confirmedState, pendingFields));
      }
      if (uncertain) showPreferenceStatus('未能确认全部更改，已重新读取本地偏好。请检查设置。', true);
      else if (hostAppearance === 'applied') showPreferenceStatus('已保存并应用 ChatGPT 外观。');
      else if (hostAppearance === 'failed') showPreferenceStatus('配色已保存。应用 ChatGPT 外观失败，请重试。', true);
      else if (hostAppearance === 'unavailable') showPreferenceStatus('配色已保存。请确认 Prism 已启用，然后重新点选配色以应用 ChatGPT 外观。', true);
      else showPreferenceStatus(windowsEdition ? '已保存。' : '阵容和偏好已保存。');
    } catch {
      update(confirmedState);
      showPreferenceStatus(windowsEdition ? '保存失败，已恢复上次设置。请重新调整。' : '保存失败。请重试。', true);
    } finally {
      saving = false;
      onIdle?.();
    }
  }

  return {
    save,
    get saving() { return saving; },
    get revision() { return writeRevision; },
    get ready() { return Boolean(confirmedState); },
    invalidate() {
      if (saving) return;
      confirmedState = undefined;
      render(current);
    },
    accept(next) {
      if (saving) return;
      confirmedState = next;
      update(next);
    },
  };
}
