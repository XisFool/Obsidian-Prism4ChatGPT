import settings from '../shared/settings.cjs';
import { openPanel } from './suite-panel.mjs';
import { createPets } from './suite-pets.mjs';
import { createAppearance } from './suite-appearance.mjs';
import { createWaterPopover } from './suite-water.mjs';
import { createReading } from './suite-reading.mjs';
import { createResources } from './suite-resources.mjs';
import { createTextWorkspace } from './suite-chat.mjs';
import { createModelTools } from './suite-model.mjs';
import { fillNativeTitle, readThreadTitle } from './suite-title.mjs';
import { renderSuiteSettings } from './suite-settings.mjs';

const key = '__prismNativeSuiteV1';
const subscriptionStates = new Set(['signed_out', 'connecting', 'connected', 'disconnecting']);
const errorCodes = new Set(['usage_limit', 'inference_permission_missing', 'sign_in_required',
  'temporarily_unavailable', 'revocation_unconfirmed', 'authorization_denied', 'authorization_expired',
  'authorization_failed', 'access_denied', 'account_mismatch', 'local_state_unavailable',
  'subscription_sharing_usage_limit_exceeded', 'subscription_sharing_invalid_user', 'subscription_sharing_user_not_eligible',
  'subscription_sharing_user_unavailable', 'subscription_sharing_usage_unavailable',
  'subscription_sharing_unsupported_capability', 'subscription_sharing_route_not_supported',
  'chatpass_v2_scope_not_authorized', 'chatpass_v2_invalid_authorization_context', 'unauthorized', 'forbidden',
  'rate_limited', 'service_unavailable']);

export function createSuite() {
  const epoch = crypto.randomUUID();
  const eager = [];
  let saved = { ...settings.defaults };
  let state = saved;
  let ready = false;
  let textAvailable = false;
  let capabilities = { text:false, textProvider:null, subscriptionEnabled:false, subscription:null, subscriptionError:null };
  let nextSequence = 0;
  let panel, placement, disposed = false;
  const marker = Object.freeze({});
  let lastExchange = performance.now();
  const pets = createPets();
  const appearance = createAppearance();
  const water = createWaterPopover();
  const resources = createResources();
  const text = createTextWorkspace((task, message) => request('text', { task, message, provider:capabilities.textProvider }).then(result => result.text),
    { getCapabilities: () => capabilities, manageUsage: event => subscriptionAction('manage-usage', event) });
  const model = createModelTools();
  const openSideChat = Object.assign(({ activeId, text: selectedText }) => text.open('side', { activeId, selectedText }),
    { isAvailable: () => textAvailable });
  const openTranslate = Object.assign(({ text: selectedText }) => text.open('translate', { selectedText }),
    { isAvailable: () => textAvailable });
  const reading = createReading({
    openResources: ({ href }) => resources.open(href),
    openSideChat,
    openTranslate,
  });

  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.prismNativeEntry = 'v1';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-label', 'Prism 酒馆和设置');
  button.textContent = 'Prism';
  Object.assign(button.style, { alignSelf: 'flex-end', font: 'inherit', fontSize: '12px', lineHeight: '18px',
    padding: '1px 8px', margin: '0 5px 2px', color: 'inherit', border: '1px solid currentColor',
    borderColor: 'color-mix(in srgb,currentColor 20%,transparent)', borderRadius: '6px', background: 'transparent', cursor: 'pointer' });
  const loginButton = document.createElement('button');
  loginButton.type = 'button';
  loginButton.dataset.prismNativeLoginEntry = 'v1';
  loginButton.setAttribute('aria-haspopup', 'dialog');
  loginButton.setAttribute('aria-label', 'Prism 连接与设置');
  loginButton.textContent = 'Prism 连接';
  Object.assign(loginButton.style, { position:'fixed', zIndex:'2147483647', width:'122px', height:'34px',
    boxSizing:'border-box', color:'ButtonText', background:'ButtonFace', border:'1px solid ButtonText',
    borderRadius:'7px', font:'12px system-ui', cursor:'pointer' });

  function open() {
    if (panel || !ready) return;
    water.close();
    panel = openPanel({ getState: () => state, patch, host: {
      onClose() { panel = null; },
      renderSettings(container) {
        return renderSuiteSettings(container, { getState: () => state, patch, appearance,
          getCapabilities: () => capabilities,
          subscriptionAction,
          openOutline() { closePanel(); reading.openOutline(); },
          openResources() { closePanel(); resources.open(); },
          loadStudio() { return request('studio'); },
          readModel: model.readSelection,
          readTitle: readThreadTitle,
          openText: (mode, title) => {
            if (!textAvailable) return;
            closePanel(); text.open(mode, { activeId: placement?.activeId, selectedText:title?.title,
              writeback:title ? value => fillNativeTitle(title,value,
                (message, validate) => request('title-fill', { message }, validate)) : undefined });
          },
        });
      },
    } });
  }
  button.addEventListener('click', open);
  loginButton.addEventListener('click', open);

  function refreshLoginEntry() {
    if (!ready || !capabilities.subscriptionEnabled || placement || !document.body) {
      loginButton.remove();
      return;
    }
    const width = 122, height = 34, margin = 12;
    if (innerWidth < width + margin * 2 || innerHeight < height + margin * 2) {
      loginButton.remove();
      return;
    }
    const controls = [...document.querySelectorAll('button,a[href],input,select,textarea,[role="button"],[role="link"],[contenteditable="true"]')]
      .filter(element => element !== loginButton && element.isConnected)
      .map(element => {
        const css = getComputedStyle(element);
        if (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse' || Number(css.opacity) === 0)
          return null;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 ? rect : null;
      }).filter(Boolean);
    const candidates = [
      [innerWidth - width - margin, innerHeight - height - margin], [margin, innerHeight - height - margin],
      [innerWidth - width - margin, margin], [margin, margin],
      [(innerWidth - width) / 2, innerHeight - height - margin],
    ];
    const position = candidates.find(([x,y]) => controls.every(rect =>
      x + width + 4 <= rect.left || x - 4 >= rect.right || y + height + 4 <= rect.top || y - 4 >= rect.bottom));
    if (!position) { loginButton.remove(); return; }
    const left = `${position[0]}px`, top = `${position[1]}px`;
    if (loginButton.style.left !== left) loginButton.style.left = left;
    if (loginButton.style.top !== top) loginButton.style.top = top;
    if (!loginButton.isConnected) document.body.append(loginButton);
  }

  function closePanel() {
    const current = panel;
    panel = null;
    current?.dispose();
  }

  function refresh() {
    placement = globalThis.__prismNativeVialV1?.readPlacement() || null;
    if (!placement || !ready) button.remove();
    else if (button.parentElement !== placement.layout) placement.layout.append(button);
    refreshLoginEntry();
    pets.update(state, placement);
    appearance.update(state, placement || {});
    water.update(state, placement);
    reading.update(state, placement);
    model.update(state, placement);
  }

  function patch(fields) {
    return request('patch', fields);
  }

  function subscriptionAction(action, event) {
    if (!event?.isTrusted || !capabilities.subscriptionEnabled ||
        !(action === 'manage-usage' || action === 'sign-in' && capabilities.subscription === 'signed_out' ||
          action === 'sign-out' && capabilities.subscription === 'connected'))
      return Promise.reject(new Error('Prism 连接暂不可用'));
    return request('subscription', { action });
  }

  function request(kind, fields, validate) {
    if (!ready || eager.length >= 32) return Promise.reject(new Error('Prism 设置暂不可用'));
    return new Promise((resolve, reject) => {
      eager.push({ sequence: ++nextSequence, kind, fields, validate, resolve, reject });
      rebuild();
    });
  }

  function canFillTitle(sequence) {
    const next = eager[0];
    return !disposed && next?.kind === 'title-fill' && next.sequence === sequence && next.validate?.() === true;
  }

  function rebuild(capabilitiesChanged = false) {
    const updated = eager.reduce((value, item) => item.kind === 'patch' ? settings.applyPreferencePatch(value, item.fields) : value, saved);
    const changed = JSON.stringify(state) !== JSON.stringify(updated);
    state = updated;
    if (changed || capabilitiesChanged) panel?.sync(state);
    refresh();
  }

  // Acknowledge a write only after the local process has committed it. Repeated
  // polls return the same pending edit until its matching acknowledgment arrives.
  function exchange(snapshot, acknowledgment, incoming) {
    if (disposed) return false;
    lastExchange = performance.now();
    ready = true;
    const code = typeof incoming?.subscriptionError === 'string' && incoming.subscriptionError
      ? errorCodes.has(incoming.subscriptionError) ? incoming.subscriptionError : 'temporarily_unavailable' : null;
    const nextCapabilities = { text:incoming?.text === true,
      textProvider:['chatgpt','local'].includes(incoming?.textProvider) ? incoming.textProvider : null,
      subscriptionEnabled:incoming?.subscriptionEnabled === true,
      subscription:subscriptionStates.has(incoming?.subscription) ? incoming.subscription : null,
      subscriptionError:code };
    const capabilitiesChanged = JSON.stringify(capabilities) !== JSON.stringify(nextCapabilities);
    capabilities = nextCapabilities;
    textAvailable = capabilities.text;
    if (capabilitiesChanged) text.update();
    saved = snapshot;
    const head = eager[0];
    if (head && acknowledgment?.epoch === epoch && acknowledgment.sequence === head.sequence) {
      eager.shift();
      if (acknowledgment.ok) head.resolve(head.kind === 'patch' ? saved : acknowledgment.data);
      else {
        const error = new Error(head.kind === 'subscription' || head.kind === 'text' ? 'Prism 请求未完成' : 'Prism 设置未保存');
        if (head.kind === 'subscription' || head.kind === 'text')
          error.code = errorCodes.has(acknowledgment.data?.code) ? acknowledgment.data.code : 'temporarily_unavailable';
        head.reject(error);
      }
    }
    rebuild(capabilitiesChanged);
    const next = eager[0];
    return next && { epoch, sequence: next.sequence, kind:next.kind, patch: next.fields };
  }

  const timer = setInterval(() => {
    if (performance.now() - lastExchange > 6500) dispose();
    else refresh();
  }, 250);

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearInterval(timer);
    closePanel();
    button.remove();
    loginButton.remove();
    pets.dispose();
    water.dispose();
    appearance.dispose();
    reading.dispose();
    model.dispose();
    resources.dispose();
    text.dispose();
    for (const item of eager.splice(0)) item.reject(new Error('Prism 已退出'));
    if (globalThis[key] === marker) delete globalThis[key];
  }

  globalThis[key] = marker;
  return Object.freeze({ exchange, canFillTitle, dispose });
}
