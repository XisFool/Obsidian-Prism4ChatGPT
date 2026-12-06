import { renderStudio } from './suite-studio.mjs';

const choices = {
  radius: [['compact','紧凑'],['standard','标准'],['rounded','柔和']],
  darkAuraStyle: [['prism','极夜琉纱'],['neon','幽邃光晕']],
  darkAura: [['subtle','静谧'],['balanced','均衡'],['vivid','绚丽']],
  convRipple: [['off','关闭'],['subtle','微光'],['medium','标准'],['full','鲜明']],
  targetFps: [['60','60 FPS'],['120','120 FPS'],['180','180 FPS'],['native','原生满帧']],
  codeFont: [['system','系统默认'],['jetbrains','JetBrains Mono'],['cascadia','Cascadia Code'],['sfmono','SF Mono / Consolas']],
  bottomScroll: [['native','立即返回'],['inertia','平滑返回']],
};
const persistent = new Set(['roster','theme','enabled','reducedMotion','vial','rim','smoothCaret','compactComposer',
  'fold','codeLigatures','homeRipple','directMenu','effortMemory','darkAuraStyle','darkAura','convRipple',
  'targetFps','bottomScroll','codeFont','radius','accent','ambient']);
const scenes = [
  ['完整光效', {reducedMotion:false,rim:true,ambient:100,roster:'r:c1,k1+m',enabled:true,homeRipple:true,convRipple:'subtle'}],
  ['专注编码', {reducedMotion:false,ambient:35,roster:'off',homeRipple:false,convRipple:'off'}],
  ['静默省电', {reducedMotion:true,ambient:0,roster:'off',homeRipple:false,convRipple:'off'}],
];
const originalAccents = { cobalt:'#4788ed', iris:'#8968ed', amber:'#d28a33', mono:'#80858e' };

export function renderSuiteSettings(container, { getState, patch, appearance, openOutline, openResources, loadStudio, openText, readModel, readTitle,
  getCapabilities, subscriptionAction }) {
  const doc = container.ownerDocument;
  const events = new AbortController();
  const listener = { signal: events.signal };
  const inputs = new Map();
  const status = doc.createElement('output');
  status.setAttribute('aria-live', 'polite');
  status.className = 'prism-panel-subtle';

  async function save(fields) {
    try { await patch(fields); status.textContent = ''; }
    catch { status.textContent = '设置未保存'; sync(getState()); }
  }

  function group(title) {
    const details = doc.createElement('details');
    details.className = 'prism-panel-section';
    const summary = doc.createElement('summary');
    summary.textContent = title;
    details.append(summary);
    container.append(details);
    return details;
  }

  function input(parent, key, name, type) {
    const row = doc.createElement('label');
    row.className = 'prism-panel-row';
    const label = doc.createElement('span');
    label.textContent = name;
    const field = doc.createElement(type === 'select' ? 'select' : 'input');
    field.className = 'prism-panel-input';
    if (type === 'select') {
      for (const [value, description] of choices[key]) {
        const option = doc.createElement('option');
        option.value = value;
        option.textContent = description;
        field.append(option);
      }
    } else {
      field.type = type;
      if (type === 'range') { field.min = 0; field.max = 100; }
    }
    field.addEventListener('change', () => save({ [key]: type === 'checkbox' ? field.checked :
      type === 'range' ? field.valueAsNumber : field.value }), listener);
    row.append(label, field);
    parent.append(row);
    inputs.set(key, field);
  }

  function action(parent, label, handler) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'prism-panel-button';
    button.textContent = label;
    button.addEventListener('click', handler, listener);
    parent.append(button);
    return button;
  }

  const connection = group('ChatGPT 订阅连接');
  connection.dataset.prismSubscription = 'v1';
  connection.open = true;
  const connectionHelp = doc.createElement('p');
  connectionHelp.className = 'prism-panel-subtle';
  connectionHelp.textContent = '此授权与当前应用的登录分开。只有您主动发送时，旁聊、翻译和 Prism Chat 中的文字才会发送给模型。';
  const connectionStatus = doc.createElement('p');
  connectionStatus.setAttribute('role', 'status');
  connectionStatus.setAttribute('aria-live', 'polite');
  const providerStatus = doc.createElement('p');
  providerStatus.className = 'prism-panel-subtle';
  const connectionError = doc.createElement('p');
  connectionError.setAttribute('role', 'alert');
  Object.assign(connectionError.style, { borderLeft:'3px solid #d56060', paddingLeft:'8px', color:'var(--ink)', fontWeight:'600' });
  connection.append(connectionHelp, connectionStatus, providerStatus, connectionError);
  let pendingAuth = null, authTimer = null, localAuthError = null, suppressError = false, disposed = false;
  const connectionButton = action(connection, 'Continue with ChatGPT', changeConnection);
  const usageButton = action(connection, '管理 ChatGPT 用量', openUsage);
  const usageError = doc.createElement('p');
  usageError.className = 'prism-panel-subtle';
  usageError.setAttribute('role', 'status');
  connection.append(usageError);
  let usagePending = false;

  async function openUsage(event) {
    if (!event.isTrusted || usagePending || !getCapabilities?.()?.subscriptionEnabled || !subscriptionAction) return;
    usagePending = true;
    usageButton.disabled = true;
    usageError.textContent = '';
    try { await subscriptionAction('manage-usage', event); }
    catch { if (!disposed) usageError.textContent = '无法打开用量页面，请稍后重试。'; }
    finally { if (!disposed) { usagePending = false; usageButton.disabled = false; } }
  }

  function errorMessage(code) {
    switch (code) {
      case 'authorization_denied': case 'access_denied': return '授权未完成或已被拒绝。';
      case 'authorization_expired': return '授权已过期，请重新连接。';
      case 'authorization_failed': return '授权未完成，请重试。';
      case 'revocation_unconfirmed': return '本地连接已断开；未能确认远端授权撤销，请在 ChatGPT 中检查。';
      case 'account_mismatch': return '账号身份校验不一致，连接已中止。';
      case 'local_state_unavailable': return '无法更新本地授权状态，请检查 Prism 目录权限。';
      case 'sign_in_required': case 'unauthorized': return '请重新连接 ChatGPT 后重试。';
      case 'inference_permission_missing': case 'forbidden': case 'chatpass_v2_scope_not_authorized':
      case 'chatpass_v2_invalid_authorization_context': return '当前连接没有所需的模型调用权限。';
      case 'subscription_sharing_invalid_user': case 'subscription_sharing_user_not_eligible':
      case 'subscription_sharing_user_unavailable': return '当前账号无法使用此模型连接。';
      case 'usage_limit': case 'subscription_sharing_usage_limit_exceeded': return '模型使用额度已用尽，请稍后重试。';
      case 'rate_limited': return '请求过于频繁，请稍后重试。';
      default: return '连接暂不可用，请稍后重试。';
    }
  }

  function updateConnection() {
    const info = getCapabilities?.() || {};
    connection.hidden = info.subscriptionEnabled !== true;
    if (pendingAuth && !pendingAuth.awaiting &&
        (info.subscription !== pendingAuth.previous || info.subscriptionError !== pendingAuth.previousError)) {
      pendingAuth = null;
      suppressError = false;
      clearTimeout(authTimer);
      authTimer = null;
    }
    const busy = !!pendingAuth || info.subscription === 'connecting' || info.subscription === 'disconnecting';
    const stateText = pendingAuth ? '正在更新连接状态…' : {
      signed_out:'未连接', connecting:'正在连接…', connected:'已连接', disconnecting:'正在断开连接…',
    }[info.subscription] || '连接状态未知';
    if (connectionStatus.textContent !== stateText) connectionStatus.textContent = stateText;
    const providerText = !info.text ? '文字工具连接尚未就绪。' :
      info.textProvider === 'chatgpt' ? '正在使用 ChatGPT 订阅。' :
      info.textProvider === 'local' ? '文字工具当前使用本地配置的模型提供方。' :
      '文字工具已连接。';
    if (providerStatus.textContent !== providerText) providerStatus.textContent = providerText;
    const code = localAuthError || (!suppressError && info.subscriptionError);
    const message = code ? errorMessage(code) : '';
    if (connectionError.textContent !== message) connectionError.textContent = message;
    connectionError.hidden = !message;
    connectionButton.textContent = info.subscription === 'connected' ? '断开 ChatGPT 连接' : 'Continue with ChatGPT';
    connectionButton.disabled = busy || !['signed_out','connected'].includes(info.subscription) || !subscriptionAction;
  }

  async function changeConnection(event) {
    const info = getCapabilities?.() || {};
    if (!event.isTrusted || pendingAuth || !info.subscriptionEnabled ||
        !['signed_out','connected'].includes(info.subscription)) return;
    const attempt = { previous:info.subscription, previousError:info.subscriptionError, awaiting:true };
    pendingAuth = attempt;
    localAuthError = null;
    suppressError = true;
    updateConnection();
    try {
      await subscriptionAction(info.subscription === 'connected' ? 'sign-out' : 'sign-in', event);
      if (disposed || pendingAuth !== attempt) return;
      attempt.awaiting = false;
      updateConnection();
      if (pendingAuth === attempt) authTimer = setTimeout(() => {
        if (disposed || pendingAuth !== attempt) return;
        pendingAuth = null;
        suppressError = false;
        localAuthError = 'temporarily_unavailable';
        updateConnection();
      }, 8000);
    } catch (error) {
      if (disposed || pendingAuth !== attempt) return;
      pendingAuth = null;
      suppressError = false;
      localAuthError = error?.code || 'temporarily_unavailable';
      updateConnection();
    }
  }

  const appearanceGroup = group('外观与动效');
  const sceneGroup = doc.createElement('div');
  sceneGroup.className = 'prism-panel-actions';
  sceneGroup.setAttribute('role','group');
  sceneGroup.setAttribute('aria-label','场景预设');
  appearanceGroup.append(sceneGroup);
  const presets = scenes.map(([label, fields]) => [action(sceneGroup,label,() => save(fields)), fields]);
  input(appearanceGroup, 'accent', '强调色', 'color');
  action(appearanceGroup, '强调色跟随主题', () => save({ accent:'follow' }));
  input(appearanceGroup, 'radius', '圆角', 'select');
  input(appearanceGroup, 'ambient', '光效强度', 'range');
  input(appearanceGroup, 'darkAuraStyle', '底部极光', 'select');
  input(appearanceGroup, 'darkAura', '极光亮度', 'select');
  input(appearanceGroup, 'homeRipple', '首页字符波纹', 'checkbox');
  input(appearanceGroup, 'convRipple', '对话字符波纹', 'select');
  input(appearanceGroup, 'targetFps', '目标刷新帧率', 'select');
  input(appearanceGroup, 'rim', '输入框反光', 'checkbox');
  input(appearanceGroup, 'smoothCaret', '平滑输入光标', 'checkbox');
  input(appearanceGroup, 'compactComposer', '紧凑输入框', 'checkbox');
  if (appearance.setWallpaper && appearance.clearWallpaper) {
    const wallpaper = doc.createElement('input');
    wallpaper.type = 'file';
    wallpaper.accept = 'image/*,video/*';
    wallpaper.hidden = true;
    wallpaper.addEventListener('change', async () => {
      if (!wallpaper.files[0]) return;
      try { await appearance.setWallpaper(wallpaper.files[0]); await save({wallpaper:true}); }
      catch { status.textContent = '无法使用所选壁纸'; }
      wallpaper.value = '';
    }, listener);
    appearanceGroup.append(wallpaper);
    action(appearanceGroup, '选择图片或视频壁纸', () => wallpaper.click());
    action(appearanceGroup, '移除壁纸', async () => {
      try { await appearance.clearWallpaper(); await save({wallpaper:false}); }
      catch { status.textContent = '无法移除壁纸'; }
    });
  }

  const reading = group('会话与阅读');
  const model = readModel?.();
  if (model) {
    const selection = doc.createElement('p');
    selection.className = 'prism-panel-subtle';
    selection.textContent = `当前模型 ${model.modelLabel || model.model} · ${model.effort}` +
      (model.rememberedEffort ? ` · 上次 ${model.rememberedEffort}` : '');
    reading.append(selection);
  }
  input(reading, 'effortMemory', '记录模型上次推理档位', 'checkbox');
  input(reading, 'vial', '显示上下文试管', 'checkbox');
  input(reading, 'fold', '可折叠长代码块', 'checkbox');
  input(reading, 'codeFont', '代码字体', 'select');
  input(reading, 'codeLigatures', '代码连字', 'checkbox');
  input(reading, 'directMenu', '会话右键菜单', 'checkbox');
  input(reading, 'bottomScroll', '回到对话底部', 'select');
  action(reading, '打开会话大纲', openOutline);
  action(reading, '打开资源检视台', openResources);
  let textActions, titleAction;
  if (openText) {
    textActions = doc.createElement('div');
    reading.append(textActions);
    action(textActions, '打开 Prism Chat', () => openText('chat'));
    action(textActions, '打开旁聊', () => openText('side'));
    action(textActions, '翻译文字', () => openText('translate'));
    titleAction = action(textActions, '翻译当前会话标题', () => {
      const title = readTitle?.();
      if (title) openText('translate', title);
    });
  }
  const studio = renderStudio(reading, loadStudio);

  const transfer = group('导入和导出');
  const file = doc.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  transfer.append(file);
  action(transfer, '导入设置', () => file.click());
  file.addEventListener('change', async () => {
    const selected = file.files[0];
    file.value = '';
    if (!selected) return;
    try {
      if (selected.size > 65536) throw new Error('size');
      const imported = JSON.parse(await selected.text());
      if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new Error('format');
      const fields = Object.fromEntries(Object.entries(imported).filter(([key]) => persistent.has(key)));
      if (typeof imported.motion === 'boolean' && !Object.hasOwn(fields,'reducedMotion')) fields.reducedMotion = !imported.motion;
      if (fields.radius === 'round') fields.radius = 'rounded';
      if (Object.hasOwn(originalAccents,fields.accent)) fields.accent = originalAccents[fields.accent];
      if (!Object.keys(fields).length) throw new Error('empty');
      await patch(fields);
      status.textContent = '设置已导入';
    } catch { status.textContent = '所选设置无法导入'; }
  }, listener);
  action(transfer, '导出设置', () => {
    const state = getState();
    const value = Object.fromEntries(Object.entries(state).filter(([key]) => persistent.has(key)));
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type:'application/json' }));
    const link = doc.createElement('a');
    link.href = url;
    link.download = 'prism-settings.json';
    transfer.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  container.append(status);

  function sync(state) {
    updateConnection();
    if (textActions) textActions.hidden = getCapabilities?.()?.text !== true;
    if (titleAction) titleAction.hidden = !readTitle?.();
    for (const [button, fields] of presets) button.setAttribute('aria-pressed',
      String(Object.entries(fields).every(([key,value]) => value === state[key])));
    for (const [key, field] of inputs) {
      if (field.type === 'checkbox') field.checked = Boolean(state[key]);
      else if (field.type === 'color') field.value = state[key] === 'follow' ? '#8968ed' : state[key];
      else field.value = state[key];
    }
  }
  sync(getState());
  return { sync, dispose() { disposed = true; clearTimeout(authTimer); events.abort(); studio.dispose(); } };
}
