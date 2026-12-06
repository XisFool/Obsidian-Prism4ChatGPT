const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TURN = '[data-turn-key]';
const FONT = Object.freeze({
  jetbrains: '"JetBrains Mono", Consolas, monospace',
  cascadia: '"Cascadia Code", "Cascadia Mono", Consolas, monospace',
  sfmono: '"SFMono-Regular", "SF Mono", Consolas, monospace',
});
const MAX_OUTLINE = 250;

function displayed(element, viewport = false) {
  if (!element?.isConnected || element.getClientRects().length === 0) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (viewport && (rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight)) return false;
  for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
    if (node.hidden || node.hasAttribute('inert') || node.getAttribute('aria-hidden') === 'true') return false;
    const css = getComputedStyle(node);
    if (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse' || Number(css.opacity) === 0) return false;
  }
  return true;
}

function findTranscript(placement) {
  const { composer, editor, activeId } = placement || {};
  if (!composer?.isConnected || !editor?.isConnected || typeof activeId !== 'string' || !UUID.test(activeId) ||
      !composer.matches?.('[data-composer-placement]') || !composer.contains(editor) ||
      !editor.matches?.('.ProseMirror') || !editor.isContentEditable || !displayed(composer, true)) return null;
  const footer = composer.closest('[data-thread-scroll-footer="true"]');
  if (!footer) return null;
  const boundary = composer.closest('[data-app-shell-active-page="true"]');
  const enclosing = footer.closest('.thread-scroll-container');
  if (enclosing && (!boundary || boundary.contains(enclosing)) && !enclosing.closest('[data-rail-chat-transcript]') &&
      displayed(enclosing, true)) return enclosing;
  for (let parent = footer.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (boundary && !boundary.contains(parent)) return null;
    const candidates = [...parent.querySelectorAll('.thread-scroll-container')].filter(node =>
      node.parentElement?.contains(footer) && !composer.contains(node) && !node.contains(composer) &&
      !node.closest('[data-rail-chat-transcript]') && displayed(node, true));
    if (candidates.length) return candidates.length === 1 ? candidates[0] : null;
    if (parent === boundary) break;
  }
  return null;
}

function visibleTurns(transcript) {
  if (!transcript?.isConnected) return [];
  const turns = [...transcript.querySelectorAll(TURN)].filter(node => {
    const outer = node.parentElement?.closest(TURN);
    if (outer && transcript.contains(outer)) return false;
    if (!node.getAttribute('data-turn-key') || !displayed(node)) return false;
    return !!node.querySelector('[data-user-message-bubble],[data-markdown-text-style="assistant-message"],[data-content-search-turn-key]');
  });
  const counts = new Map();
  for (const turn of turns) counts.set(turn.getAttribute('data-turn-key'), (counts.get(turn.getAttribute('data-turn-key')) || 0) + 1);
  return turns.filter(turn => counts.get(turn.getAttribute('data-turn-key')) === 1);
}

function excerpt(turn) {
  const source = turn.querySelector('[data-user-message-bubble]') ||
    turn.querySelector('[data-markdown-text-style="assistant-message"]');
  if (!source) return '';
  const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
  let text = '';
  let count = 0;
  while (walker.nextNode() && text.length < 110 && count++ < 80) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || parent.closest('button,svg,script,style,[hidden],[aria-hidden="true"],[data-prism-reading-fold]')) continue;
    const css = getComputedStyle(parent);
    if (css.display === 'none' || css.visibility === 'hidden') continue;
    if (parent.checkVisibility && !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    text += ' ' + (node.nodeValue || '').slice(0, 120);
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, 100);
}

function hasLongCode(pre) {
  if (pre.scrollHeight > 360 || pre.getBoundingClientRect().height > 360) return true;
  const text = pre.querySelector('code')?.textContent || '';
  let lines = 1;
  for (let index = 0; index < text.length && index < 100000; index++) {
    if (text.charCodeAt(index) === 10 && ++lines > 18) return true;
  }
  return false;
}

function ownControl(element) {
  return element?.nodeType === 1 && (element.hasAttribute('data-prism-reading-fold') ||
    element.closest?.('[data-prism-reading-fold]'));
}

export function createReading({ openResources, openSideChat, openTranslate } = {}) {
  const doc = document;
  const token = 'p' + Math.random().toString(36).slice(2);
  const style = doc.createElement('style');
  style.setAttribute('data-prism-reading-style', 'v1');
  const folds = new Map();
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let state = {};
  let placement = null;
  let transcript = null;
  let observer = null;
  let lastThread = null;
  let transition = null;
  let timer = 0;
  let disposed = false;
  let outlineHost = null;
  let menuHost = null;
  let outlineOrigin = null;
  let menuOrigin = null;

  function available(callback) {
    if (typeof callback !== 'function' || callback.available === false) return false;
    try { return typeof callback.isAvailable !== 'function' || callback.isAvailable() === true; }
    catch { return false; }
  }

  function visibleMessageText(source) {
    if (!source || !isCurrent() || !transcript.contains(source) || !displayed(source)) return '';
    const walker = doc.createTreeWalker(source, NodeFilter.SHOW_TEXT);
    let result = '';
    let lastBlock = null;
    let count = 0;
    while (walker.nextNode() && result.length < 8192 && count++ < 1500) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('button,svg,script,style,[hidden],[aria-hidden="true"],[data-markdown-copy="exclude"],[data-prism-reading-fold]')) continue;
      if (parent.checkVisibility && !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const block = parent.closest('p,li,pre,h1,h2,h3,h4,h5,h6,blockquote') || parent;
      if (lastBlock && block !== lastBlock) result += '\n';
      result += (node.nodeValue || '').slice(0, 8192 - result.length);
      lastBlock = block;
    }
    return result.trim();
  }

  function isCurrent() {
    if (!placement || !transcript?.isConnected || !placement.composer?.isConnected) return false;
    try {
      const live = globalThis.__prismNativeVialV1?.readPlacement?.();
      return !!live && live.composer === placement.composer && live.editor === placement.editor &&
        typeof live.activeId === 'string' && live.activeId.toLowerCase() === placement.activeId.toLowerCase();
    } catch {
      return false;
    }
  }

  function restore(element) {
    if (!element?.isConnected || typeof element.focus !== 'function') return;
    try {
      if (element.checkVisibility && !element.checkVisibility({ visibilityProperty: true })) return;
      element.focus({ preventScroll: true });
    } catch {}
  }

  function closeOutline(focus = true) {
    if (!outlineHost) return;
    outlineHost.remove();
    outlineHost = null;
    const old = outlineOrigin;
    outlineOrigin = null;
    if (focus) restore(old);
  }

  function closeMenu(focus = false) {
    if (!menuHost) return;
    menuHost.remove();
    menuHost = null;
    const old = menuOrigin;
    menuOrigin = null;
    if (focus) restore(old);
  }

  function clearFolds() {
    for (const [pre, entry] of folds) {
      if (pre.getAttribute('data-prism-reading-folded') === token) pre.removeAttribute('data-prism-reading-folded');
      entry.button.remove();
    }
    folds.clear();
  }

  function clearScope() {
    clearTimeout(timer);
    timer = 0;
    observer?.disconnect();
    observer = null;
    transition?.cancel();
    transition = null;
    transcript?.removeEventListener('scroll', onScroll);
    clearFolds();
    if (transcript?.getAttribute('data-prism-reading-scope') === token) transcript.removeAttribute('data-prism-reading-scope');
    style.remove();
    closeMenu();
    closeOutline(false);
    transcript = null;
  }

  function applyStyle() {
    if (!transcript) return;
    transcript.setAttribute('data-prism-reading-scope', token);
    const scope = `[data-prism-reading-scope="${token}"] ${TURN}`;
    const family = FONT[state.codeFont] ? `font-family:${FONT[state.codeFont]} !important;` : '';
    const ligatures = state.codeLigatures ? 'normal' : 'none';
    const css = `
      ${scope} pre, ${scope} pre code, ${scope} pre code * { ${family} font-variant-ligatures:${ligatures} !important; }
      ${scope} pre[data-prism-reading-folded="${token}"] { max-height:320px !important; overflow:hidden !important; }
      ${scope} [data-prism-reading-fold] {
        display:block; margin:5px 0; padding:3px 9px; border:1px solid currentColor;
        border-radius:6px; color:inherit; background:transparent; font:inherit; font-size:12px; cursor:pointer;
      }
      ${scope} [data-prism-reading-fold]:focus-visible { outline:2px solid currentColor; outline-offset:2px; }
    `;
    if (style.textContent !== css) style.textContent = css;
    if (!style.isConnected) (doc.head || doc.documentElement).appendChild(style);
  }

  function syncFolds() {
    if (!transcript) return;
    if (!state.fold) return clearFolds();
    for (const [pre, entry] of folds) {
      if (!transcript.contains(pre) || !pre.isConnected || !entry.button.isConnected) {
        if (pre.getAttribute('data-prism-reading-folded') === token) pre.removeAttribute('data-prism-reading-folded');
        entry.button.remove();
        folds.delete(pre);
      }
    }
    const turns = visibleTurns(transcript);
    for (const pre of transcript.querySelectorAll('pre')) {
      if (folds.has(pre) || !pre.querySelector('code') || !turns.some(turn => turn.contains(pre)) ||
          pre.isContentEditable || pre.closest('[contenteditable],[role="textbox"]') ||
          !pre.parentElement || pre.parentElement.isContentEditable || !displayed(pre) || !hasLongCode(pre)) continue;
      const button = doc.createElement('button');
      button.type = 'button';
      button.setAttribute('data-prism-reading-fold', 'v1');
      button.setAttribute('data-markdown-copy', 'exclude');
      button.setAttribute('data-thread-find-skip', 'true');
      button.setAttribute('aria-expanded', 'true');
      button.textContent = '收起长代码';
      button.addEventListener('click', () => {
        if (!isCurrent() || !pre.isConnected || !transcript.contains(pre)) return;
        const collapsed = pre.getAttribute('data-prism-reading-folded') !== token;
        if (collapsed) pre.setAttribute('data-prism-reading-folded', token);
        else pre.removeAttribute('data-prism-reading-folded');
        button.setAttribute('aria-expanded', String(!collapsed));
        button.textContent = collapsed ? '展开长代码' : '收起长代码';
      });
      pre.insertAdjacentElement('beforebegin', button);
      folds.set(pre, { button });
    }
  }

  function jump(turn) {
    if (!isCurrent() || !turn?.isConnected || !transcript.contains(turn)) return false;
    const rect = turn.getBoundingClientRect();
    const container = transcript.getBoundingClientRect();
    transcript.scrollTo({
      top: Math.max(0, transcript.scrollTop + rect.top - container.top - 12),
      behavior: state.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
    return true;
  }

  function toBottom() {
    if (!isCurrent()) return;
    const smooth = state.bottomScroll === 'inertia' && !state.reducedMotion &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    transcript.scrollTo({ top:transcript.scrollHeight, behavior:smooth ? 'smooth' : 'instant' });
  }

  function navigate(direction) {
    if (!isCurrent()) return false;
    const turns = visibleTurns(transcript);
    if (!turns.length) return false;
    const top = transcript.getBoundingClientRect().top + 16;
    let target;
    if (direction < 0) {
      target = [...turns].reverse().find(turn => turn.getBoundingClientRect().top < top - 4);
    } else {
      target = turns.find(turn => turn.getBoundingClientRect().top > top + 4);
    }
    return target ? jump(target) : false;
  }

  function renderOutline() {
    if (!outlineHost) return;
    const shadow = outlineHost.shadowRoot;
    const list = shadow.querySelector('ol');
    const note = shadow.querySelector('.note');
    const turns = isCurrent() ? visibleTurns(transcript) : [];
    const selected = turns.slice(-MAX_OUTLINE);
    const focusedKey = shadow.activeElement?.getAttribute('data-turn-key');
    const signature = selected.map((turn, index) => {
      const key = turn.getAttribute('data-turn-key') || String(index);
      return [key, excerpt(turn)];
    });
    const encoded = JSON.stringify(signature);
    note.textContent = turns.length > MAX_OUTLINE
      ? `当前已加载 ${turns.length} 轮，显示最近 ${MAX_OUTLINE} 轮；滚动可能加载更多。`
      : `仅列出当前已加载的 ${turns.length} 轮；滚动可能加载更多。`;
    if (list.dataset.signature === encoded) return;
    list.dataset.signature = encoded;
    list.replaceChildren();
    if (!selected.length) {
      const item = doc.createElement('li');
      item.className = 'empty';
      item.textContent = '当前没有可显示的已加载回合。';
      list.appendChild(item);
      return;
    }
    selected.forEach((turn, index) => {
      const key = turn.getAttribute('data-turn-key') || '';
      const item = doc.createElement('li');
      const button = doc.createElement('button');
      button.type = 'button';
      button.setAttribute('data-turn-key', key);
      const label = excerpt(turn);
      button.textContent = `${turns.length - selected.length + index + 1}. ${label || '会话回合'}`;
      button.addEventListener('click', () => {
        const current = visibleTurns(transcript).find(node => node.getAttribute('data-turn-key') === key);
        if (!current || !jump(current)) {
          note.textContent = '此回合暂未加载，请滚动后重试。';
          schedule();
        }
      });
      item.appendChild(button);
      list.appendChild(item);
    });
    if (focusedKey) {
      [...list.querySelectorAll('button')].find(button => button.getAttribute('data-turn-key') === focusedKey)?.focus({ preventScroll: true });
    }
  }

  function onScroll() {
    closeMenu();
    schedule();
  }

  function schedule() {
    if (timer || disposed) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!isCurrent()) {
        clearScope();
        placement = null;
        return;
      }
      syncFolds();
      renderOutline();
    }, 120);
  }

  function openOutline() {
    if (disposed || !isCurrent()) return false;
    closeMenu();
    if (outlineHost) {
      renderOutline();
      outlineHost.shadowRoot.querySelector('button')?.focus({ preventScroll: true });
      return true;
    }
    outlineOrigin = doc.activeElement;
    outlineHost = doc.createElement('div');
    outlineHost.setAttribute('data-prism-reading-outline', 'v1');
    const shadow = outlineHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all:initial; position:fixed; z-index:2147483000; top:64px; right:16px; width:min(360px,calc(100vw - 32px)); }
        * { box-sizing:border-box }
        .panel { max-height:calc(100vh - 96px); display:flex; flex-direction:column; color:var(--color-text,#20242d);
          background:var(--color-surface,#fff); border:1px solid var(--color-border,#a5adba); border-radius:12px;
          box-shadow:0 12px 36px #0004; font:13px/1.45 "Segoe UI","Microsoft YaHei UI",sans-serif; overflow:hidden; }
        header { display:flex; align-items:center; justify-content:space-between; padding:12px 14px 4px; }
        h2 { font-size:15px; margin:0 } .note { margin:0; padding:5px 14px 10px; opacity:.72; font-size:11px }
        ol { min-height:0; overflow:auto; list-style:none; padding:0 8px 8px; margin:0 }
        li { margin:0 } button { font:inherit; color:inherit; cursor:pointer; border:0; background:transparent }
        li button { display:block; text-align:left; width:100%; border-radius:7px; padding:8px; overflow-wrap:anywhere }
        li button:hover,li button:focus-visible { background:#8b91a329 } button:focus-visible { outline:2px solid #7b73d8 }
        .close { font-size:20px; line-height:1; padding:3px 6px } .empty { opacity:.7; padding:8px }
      </style>
      <section class="panel" role="dialog" aria-label="会话大纲">
        <header><h2>会话大纲</h2><button class="bottom" type="button">回到底部</button><button class="close" aria-label="关闭大纲" type="button">×</button></header>
        <p class="note"></p><ol></ol>
      </section>`;
    shadow.querySelector('.close').addEventListener('click', () => closeOutline(true));
    shadow.querySelector('.bottom').addEventListener('click', toBottom);
    shadow.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeOutline(true); }
    });
    doc.body.appendChild(outlineHost);
    renderOutline();
    shadow.querySelector('.close').focus({ preventScroll: true });
    return true;
  }

  function openMenu(event, source) {
    closeMenu();
    const link = event.target.closest('a[href]');
    const href = link && /^https?:\/\//i.test(link.href) ? link.href : undefined;
    menuOrigin = doc.activeElement;
    menuHost = doc.createElement('div');
    menuHost.setAttribute('data-prism-reading-menu', 'v1');
    const shadow = menuHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all:initial; position:fixed; z-index:2147483001 }
        .menu { width:190px; padding:5px; border:1px solid var(--color-border,#a5adba); border-radius:10px;
          background:var(--color-surface,#fff); color:var(--color-text,#20242d); box-shadow:0 8px 24px #0004;
          font:13px/1.4 "Segoe UI","Microsoft YaHei UI",sans-serif }
        button { display:block; width:100%; padding:7px 9px; border:0; border-radius:6px; text-align:left;
          background:transparent; color:inherit; font:inherit; cursor:pointer }
        button:hover,button:focus-visible { background:#8b91a329; outline:none }
        p { margin:5px 9px; opacity:.7; font-size:11px }
      </style>
      <div class="menu" role="menu" aria-label="Prism 阅读工具">
        <button type="button" role="menuitem" data-action="outline">打开会话大纲</button>
        <button type="button" role="menuitem" data-action="previous">上一回合　Alt↑</button>
        <button type="button" role="menuitem" data-action="next">下一回合　Alt↓</button>
        <button type="button" role="menuitem" data-action="bottom">回到底部</button>
        <p>按住 Shift 右键使用原菜单</p>
      </div>`;
    const optional = [
      ['resources', '查看相关资源', openResources],
      ['side-chat', '在旁聊中讨论', openSideChat],
      ['translate', '翻译所选内容', openTranslate],
    ].filter(([, , callback]) => source && available(callback));
    for (const [action, label] of optional) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.setAttribute('data-action', action);
      button.textContent = label;
      shadow.querySelector('.menu').insertBefore(button, shadow.querySelector('p'));
    }
    const selection = doc.getSelection();
    const selected = source && selection && source.contains(selection.anchorNode) && source.contains(selection.focusNode)
      ? selection.toString().trim().slice(0, 8192) : '';
    shadow.addEventListener('click', click => {
      const action = click.target?.getAttribute('data-action');
      if (!action) return;
      closeMenu(true);
      if (action === 'outline') openOutline();
      else if (action === 'bottom') toBottom();
      else if (action === 'previous' || action === 'next') navigate(action === 'previous' ? -1 : 1);
      else {
        if (!click.isTrusted) return;
        const callback = optional.find(([name]) => name === action)?.[2];
        const visible = visibleMessageText(source);
        if (!visible || !available(callback)) return;
        const normalized = text => text.replace(/\s+/g, ' ').trim();
        const text = selected && normalized(visible).includes(normalized(selected)) ? selected : visible;
        try { Promise.resolve(callback({ text, activeId: placement.activeId, href })).catch(() => {}); } catch {}
      }
    });
    shadow.addEventListener('keydown', key => {
      if (key.key === 'Escape') { key.preventDefault(); key.stopPropagation(); closeMenu(true); }
    });
    doc.body.appendChild(menuHost);
    const bounds = menuHost.getBoundingClientRect();
    menuHost.style.left = `${Math.max(0, Math.min(event.clientX, innerWidth - bounds.width - 8))}px`;
    menuHost.style.top = `${Math.max(0, Math.min(event.clientY, innerHeight - bounds.height - 8))}px`;
    shadow.querySelector('button')?.focus({ preventScroll: true });
  }

  function onContextMenu(event) {
    if (event.shiftKey) { closeMenu(); return; }
    if (!state.directMenu || event.defaultPrevented || !isCurrent() || !(event.target instanceof Element) ||
        !transcript.contains(event.target) || !event.target.closest(TURN) ||
        event.target.closest('[contenteditable],[role="textbox"]')) return;
    if (!visibleTurns(transcript).some(turn => turn.contains(event.target))) return;
    event.preventDefault();
    event.stopPropagation();
    const source = event.target.closest('[data-user-message-bubble],[data-markdown-text-style="assistant-message"]');
    openMenu(event, source && transcript.contains(source) ? source : null);
  }

  function onKey(event) {
    if (event.key === 'Escape' && menuHost) { event.preventDefault(); event.stopPropagation(); closeMenu(true); return; }
    if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey || event.isComposing ||
        !['ArrowUp', 'ArrowDown'].includes(event.key) || event.defaultPrevented || !isCurrent()) return;
    const target = event.target;
    if (!(target instanceof Node) || (!transcript.contains(target) && !placement.composer.contains(target))) return;
    if (navigate(event.key === 'ArrowUp' ? -1 : 1)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function onPointer(event) {
    if (menuHost && !event.composedPath().includes(menuHost)) closeMenu();
  }

  doc.addEventListener('contextmenu', onContextMenu, { ...options, capture: true });
  doc.addEventListener('keydown', onKey, { ...options, capture: true });
  doc.addEventListener('pointerdown', onPointer, { ...options, capture: true });

  function update(nextState, nextPlacement) {
    if (disposed) return;
    const oldFold = !!state.fold;
    const oldFont = state.codeFont;
    const oldLigatures = !!state.codeLigatures;
    state = nextState || {};
    const next = findTranscript(nextPlacement);
    const changed = next !== transcript || placement?.activeId !== nextPlacement?.activeId ||
      placement?.composer !== nextPlacement?.composer || placement?.editor !== nextPlacement?.editor;
    if (changed) {
      clearScope();
      placement = next ? nextPlacement : null;
      transcript = next;
      if (!transcript) return;
      const switched = lastThread !== null && lastThread !== nextPlacement.activeId;
      lastThread = nextPlacement.activeId;
      if (switched && !state.reducedMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        transition = transcript.animate([{opacity:.68},{opacity:1}],{duration:180,easing:'ease-out'});
      applyStyle();
      syncFolds();
      transcript.addEventListener('scroll', onScroll, { passive: true });
      observer = new MutationObserver(records => {
        if (records.every(record => ownControl(record.target) ||
            (record.type === 'childList' && [...record.addedNodes, ...record.removedNodes].length > 0 &&
             [...record.addedNodes, ...record.removedNodes].every(ownControl)))) return;
        schedule();
      });
      observer.observe(transcript, { subtree: true, childList: true, characterData: true });
      return;
    }
    placement = next ? nextPlacement : null;
    if (!transcript) return;
    if (transcript.getAttribute('data-prism-reading-scope') !== token ||
        oldFont !== state.codeFont || oldLigatures !== !!state.codeLigatures) applyStyle();
    if (oldFold !== !!state.fold) syncFolds();
    if (state.reducedMotion) transition?.cancel();
    if (!state.directMenu) closeMenu();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    clearScope();
    placement = null;
  }

  return Object.freeze({ update, openOutline, dispose });
}
