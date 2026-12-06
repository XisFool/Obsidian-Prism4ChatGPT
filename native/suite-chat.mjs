import { maxTitleLength } from './suite-title.mjs';

const storageKey = 'prism-native-chat-v1';
const defaults = () => ({ folders:['Knowledge','Spark'], chats:[] });
const limit = 10000;

function restore() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!value || !Array.isArray(value.chats) || !Array.isArray(value.folders)) return defaults();
    const folders = [...new Set([...defaults().folders, ...value.folders.filter(name => typeof name === 'string' && name.length <= 50)])].slice(0,24);
    const chats = value.chats.filter(chat => chat && typeof chat.id === 'string' && chat.id.length < 80 &&
      typeof chat.title === 'string' && Array.isArray(chat.messages) && (folders.includes(chat.folder) || chat.folder === '旁聊'));
    return { folders, chats:chats.slice(0,36).map(chat => ({
      id:chat.id, title:chat.title.slice(0,100), folder:chat.folder,
      messages:chat.messages.filter(entry => ['user','assistant'].includes(entry?.role) && typeof entry.text === 'string')
        .slice(-36).map(entry => ({ role:entry.role, text:entry.text.slice(0,limit) })),
    })) };
  } catch { return defaults(); }
}

export function createTextWorkspace(request, { getCapabilities, manageUsage } = {}) {
  const host = document.createElement('div');
  host.dataset.prismNativeChat = 'v1';
  const shadow = host.attachShadow({ mode:'open' });
  const style = document.createElement('style');
  style.textContent = `
    dialog { box-sizing:border-box; width:min(850px,94vw); max-height:86vh; padding:16px; border-radius:12px;
      background:Canvas; color:CanvasText; border:1px solid color-mix(in srgb,CanvasText 25%,transparent); font:14px system-ui }
    [hidden] { display:none !important }
    dialog::backdrop { background:#16162466 } header,form .actions,.sidebar .new { display:flex; gap:8px; align-items:center }
    header { justify-content:space-between; margin-bottom:12px } h2 { font:600 16px system-ui; margin:0 }
    button,input,select,textarea { font:inherit; color:inherit; background:Canvas; border:1px solid color-mix(in srgb,CanvasText 30%,transparent); border-radius:6px; padding:6px }
    .columns { display:grid; grid-template-columns:minmax(140px,230px) 1fr; gap:12px }
    .sidebar { min-width:0; overflow:auto; max-height:68vh } .sidebar input { box-sizing:border-box; width:100% }
    .folder { display:block; margin:8px 0; padding:6px; border-radius:6px; min-height:30px; border:1px solid color-mix(in srgb,CanvasText 17%,transparent) }
    .folder button { max-width:100%; width:100%; text-align:left; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:4px }
    .folder button[aria-current=true] { background:color-mix(in srgb,Highlight 25%,Canvas) }
    .messages { max-height:43vh; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere }
    .message { border-radius:8px; padding:8px; margin:0 0 8px; background:color-mix(in srgb,CanvasText 7%,Canvas) }
    .message[data-role=user] { background:color-mix(in srgb,Highlight 13%,Canvas) }
    form { margin-top:8px } textarea { width:100%; min-height:3em; box-sizing:border-box; resize:vertical }
    textarea:focus { outline:2px solid Highlight; outline-offset:1px } .status { min-height:1.4em; margin:5px 0 }
    .status[data-error] { border-left:3px solid #d56060; padding-left:8px }
    .plan { display:flex; align-items:center; flex-wrap:wrap; gap:8px; margin:5px 0; font-size:12px }
    @media (max-width:640px) { .columns { grid-template-columns:1fr } .sidebar { max-height:20vh } }
  `;
  const modal = document.createElement('dialog');
  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.id = 'prism-text-tools-title';
  modal.setAttribute('aria-labelledby', title.id);
  const close = button('关闭', () => modal.close());
  header.append(title, close);
  const columns = document.createElement('div');
  columns.className = 'columns';
  const sidebar = document.createElement('nav');
  sidebar.className = 'sidebar';
  sidebar.setAttribute('aria-label', 'Prism 对话和文件夹');
  const content = document.createElement('section');
  const messages = document.createElement('div');
  messages.className = 'messages';
  const status = document.createElement('p');
  status.className = 'status';
  status.setAttribute('aria-live', 'polite');
  const form = document.createElement('form');
  const plan = document.createElement('div');
  plan.className = 'plan';
  plan.dataset.prismChatgptPlan = 'v1';
  const planLabel = document.createElement('span');
  planLabel.textContent = '正在使用 ChatGPT 订阅';
  const planUsage = button('管理用量', openUsage);
  plan.append(planLabel, planUsage);
  const limitUsage = button('管理 ChatGPT 用量', openUsage);
  limitUsage.hidden = true;
  const input = document.createElement('textarea');
  input.maxLength = limit;
  input.setAttribute('aria-label', '输入文字');
  const actions = document.createElement('div');
  actions.className = 'actions';
  const send = document.createElement('button');
  send.type = 'submit';
  const titleDraft = document.createElement('input');
  titleDraft.type = 'text';
  titleDraft.maxLength = maxTitleLength;
  titleDraft.setAttribute('aria-label','写入的标题');
  titleDraft.hidden = true;
  const fillTitle = button('填入原生重命名框', async event => {
    if (!event.isTrusted || !writeback || !titleDraft.value.trim()) return;
    const nativeWrite = writeback;
    const answer = titleDraft.value;
    const closed = new Promise(resolve => modal.addEventListener('close',resolve,{once:true}));
    modal.close();
    await closed;
    try { await nativeWrite(answer); }
    catch {
      if (disposed) return;
      if (!modal.open) { previousFocus = document.activeElement; document.body.append(host); modal.showModal(); }
      status.textContent = '无法打开原生重命名框。可选中译文后在会话菜单中手动填写。';
    }
  });
  fillTitle.hidden = true;
  const attachment = document.createElement('input');
  attachment.type = 'file';
  attachment.accept = '.txt,.md,.log,.csv,.json,.xml,.yaml,.yml,.diff,.patch,.js,.ts,.py,.cs';
  attachment.setAttribute('aria-label', '添加本机文本文件');
  actions.append(send, attachment, titleDraft, fillTitle);
  form.append(plan, input, actions);
  content.append(messages, status, limitUsage, form);
  columns.append(sidebar, content);
  modal.append(header, columns);
  shadow.append(style, modal);
  let state = restore(), mode = 'chat', activeId, sideKey, pending = false, previousFocus;
  let writeback, disposed = false, usagePending = false, subscriptionLimit = false;

  function button(label, handler) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.addEventListener('click', handler);
    return control;
  }

  function update() {
    const info = getCapabilities?.() || {};
    plan.hidden = !(info.text === true && info.textProvider === 'chatgpt');
    planUsage.hidden = info.subscriptionEnabled !== true || !manageUsage;
    limitUsage.hidden = !subscriptionLimit || info.subscriptionEnabled !== true || !manageUsage;
    planUsage.disabled = usagePending;
    limitUsage.disabled = usagePending;
  }

  async function openUsage(event) {
    if (!event.isTrusted || usagePending || !manageUsage || !getCapabilities?.()?.subscriptionEnabled) return;
    usagePending = true;
    update();
    try { await manageUsage(event); }
    catch {
      if (!disposed) {
        status.dataset.error = 'true';
        status.textContent = '无法打开用量页面，请稍后重试。';
      }
    } finally {
      if (!disposed) { usagePending = false; update(); }
    }
  }

  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); }
    catch { status.textContent = '本地对话暂未保存'; }
  }

  function addChat(folder, id = crypto.randomUUID()) {
    const chat = { id, folder, title:'新对话', messages:[] };
    state.chats = [chat, ...state.chats.filter(current => current.id !== id)].slice(0,36);
    activeId = id;
    persist();
    return chat;
  }

  function select(id) {
    if (pending) return;
    activeId = id;
    status.textContent = '';
    delete status.dataset.error;
    subscriptionLimit = false;
    update();
    input.value = '';
    render();
  }

  function renderSide() {
    sidebar.replaceChildren();
    if (mode !== 'chat') return;
    const search = document.createElement('input');
    search.type = 'search';
    search.setAttribute('aria-label', '搜索对话');
    search.placeholder = '搜索对话';
    const newRow = document.createElement('div');
    newRow.className = 'new';
    const folderSelect = document.createElement('select');
    folderSelect.setAttribute('aria-label', '新对话所在文件夹');
    for (const folder of state.folders) folderSelect.append(new Option(folder,folder));
    const selected = state.chats.find(entry => entry.id === activeId);
    if (selected && state.folders.includes(selected.folder)) folderSelect.value = selected.folder;
    newRow.append(folderSelect, button('新对话', () => { if (!pending) select(addChat(folderSelect.value).id); }));
    const folderName = document.createElement('input');
    folderName.maxLength = 50;
    folderName.setAttribute('aria-label', '新文件夹名称');
    folderName.placeholder = '新文件夹名称';
    const createFolder = button('建立文件夹', () => {
      const name = folderName.value.trim();
      if (!name || name === '旁聊' || state.folders.includes(name) || state.folders.length >= 24) return;
      state.folders.push(name); persist(); renderSide();
    });
    const lists = document.createElement('div');
    sidebar.append(search, newRow, folderName, createFolder, lists);
    function renderLists() {
      const filter = search.value.trim().toLocaleLowerCase();
      lists.replaceChildren();
      for (const folder of state.folders) {
        const group = document.createElement('div');
        group.className = 'folder';
        const label = document.createElement('strong');
        label.textContent = folder;
        group.append(label);
        group.addEventListener('dragover', event => {
          if (event.dataTransfer.types.includes('application/x-prism-thread')) event.preventDefault();
        });
        group.addEventListener('drop', event => {
          if (!event.isTrusted) return;
          const id = event.dataTransfer.getData('application/x-prism-thread');
          const chat = state.chats.find(entry => entry.id === id && entry.folder !== '旁聊');
          if (!chat) return;
          event.preventDefault(); chat.folder = folder; persist(); renderSide();
        });
        for (const chat of state.chats.filter(entry => entry.folder === folder && entry.title.toLocaleLowerCase().includes(filter))) {
          const item = button(chat.title, () => select(chat.id));
          item.setAttribute('aria-current', chat.id === activeId ? 'true' : 'false');
          item.draggable = true;
          item.addEventListener('dragstart', event => event.dataTransfer.setData('application/x-prism-thread', chat.id));
          group.append(item);
        }
        lists.append(group);
      }
    }
    search.addEventListener('input', renderLists);
    renderLists();
  }

  function render() {
    title.textContent = mode === 'translate' ? 'Prism 翻译' : mode === 'side' ? 'Prism 旁聊' : 'Prism Chat';
    send.textContent = mode === 'translate' ? '译为中文' : '发送';
    input.placeholder = mode === 'translate' ? '输入要翻译的文字' : '输入消息';
    sidebar.hidden = mode !== 'chat';
    columns.style.gridTemplateColumns = mode === 'chat' ? '' : '1fr';
    const active = state.chats.find(chat => chat.id === activeId);
    attachment.hidden = mode !== 'chat' || active?.folder !== 'Spark';
    messages.replaceChildren();
    for (const entry of active?.messages || []) {
      const row = document.createElement('div');
      row.className = 'message';
      row.dataset.role = entry.role;
      row.textContent = entry.text;
      messages.append(row);
    }
    messages.scrollTop = messages.scrollHeight;
    send.disabled = pending;
    renderSide();
  }

  async function submit(event) {
    event.preventDefault();
    if (!event.isTrusted || pending) return;
    const content = input.value.trim();
    if (!content || content.length > limit) return;
    const task = mode;
    const requestedProvider = getCapabilities?.()?.textProvider;
    subscriptionLimit = false;
    update();
    titleDraft.hidden = true;
    titleDraft.value = '';
    fillTitle.hidden = true;
    const chat = task === 'translate' ? null : state.chats.find(entry => entry.id === activeId) ||
      addChat(task === 'side' ? '旁聊' : 'Knowledge', task === 'side' ? sideKey : undefined);
    const history = [];
    let length = content.length;
    for (const entry of [...(chat?.messages || [])].reverse()) {
      length += entry.text.length + 30;
      if (length > limit - 200) break;
      history.unshift(entry);
    }
    pending = true;
    delete status.dataset.error;
    status.textContent = task === 'translate' ? '正在翻译…' : '正在生成回复…';
    if (chat) {
      chat.messages.push({ role:'user', text:content });
      if (chat.title === '新对话') chat.title = content.split('\n')[0].slice(0,65);
      persist();
      input.value = '';
    }
    render();
    try {
      const answer = await request(task === 'translate' ? (writeback ? 'title' : 'translate') : 'chat',
        task === 'translate' ? content : JSON.stringify([...history, { role:'user', text:content }]));
      if (chat) { chat.messages.push({ role:'assistant', text:answer }); chat.messages = chat.messages.slice(-36); persist(); }
      status.textContent = '';
      if (mode === task && modal.open && task === 'translate') {
        if (writeback) {
          titleDraft.value = answer.replace(/\s+/g,' ').trim().slice(0,maxTitleLength).replace(/[\uD800-\uDBFF]$/,'');
          titleDraft.hidden = false;
          fillTitle.hidden = false;
        }
        messages.replaceChildren();
        const result = document.createElement('div');
        result.className = 'message';
        result.textContent = answer;
        messages.append(result);
      }
    } catch (error) {
      status.dataset.error = 'true';
      subscriptionLimit = requestedProvider === 'chatgpt' &&
        ['usage_limit','subscription_sharing_usage_limit_exceeded','rate_limited'].includes(error?.code);
      update();
      switch (error?.code) {
        case 'usage_limit': case 'subscription_sharing_usage_limit_exceeded':
          status.textContent = '模型使用额度已用尽，请稍后重试。'; break;
        case 'inference_permission_missing': case 'forbidden': case 'chatpass_v2_scope_not_authorized':
        case 'chatpass_v2_invalid_authorization_context':
          status.textContent = '当前连接没有所需的模型调用权限。'; break;
        case 'subscription_sharing_invalid_user': case 'subscription_sharing_user_not_eligible':
        case 'subscription_sharing_user_unavailable':
          status.textContent = '当前账号无法使用此模型连接。'; break;
        case 'sign_in_required': case 'unauthorized': case 'authorization_expired':
          status.textContent = '请在 Prism 设置中重新连接 ChatGPT 后重试。'; break;
        case 'rate_limited':
          status.textContent = '请求过于频繁，请稍后重试。'; break;
        case 'subscription_sharing_usage_unavailable':
          status.textContent = '暂时无法确认模型额度，请稍后重试。'; break;
        case 'subscription_sharing_unsupported_capability': case 'subscription_sharing_route_not_supported':
          status.textContent = '当前模型连接不支持此请求。'; break;
        default:
          status.textContent = '模型暂不可用，请检查模型连接后重试。';
      }
      if (mode === task && chat && !input.value) input.value = content;
    } finally {
      pending = false;
      if (mode !== 'translate') render();
      else send.disabled = false;
    }
  }

  form.addEventListener('submit', submit);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault(); submit(event);
    }
  });
  attachment.addEventListener('change', async () => {
    const file = attachment.files[0];
    attachment.value = '';
    if (!file) return;
    try {
      if (file.size > limit || !/\.(txt|md|log|csv|json|xml|ya?ml|diff|patch|js|ts|py|cs)$/i.test(file.name)) throw new Error('type');
      const text = await file.text();
      const combined = `${input.value}\n\n${file.name}\n${text}`.trim();
      if (combined.length > limit) throw new Error('size');
      input.value = combined;
      input.focus();
    } catch { status.textContent = '请选择合计 10,000 字以内的文本'; }
  });
  modal.addEventListener('close', () => {
    host.remove();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll:true });
    previousFocus = null;
  });

  return {
    update,
    open(nextMode, { activeId: contextId, selectedText, writeback: nativeWrite } = {}) {
      if (!modal.open) { previousFocus = document.activeElement; document.body.append(host); modal.showModal(); }
      if (pending) return;
      mode = nextMode;
      writeback = nativeWrite;
      titleDraft.hidden = true;
      titleDraft.value = '';
      fillTitle.hidden = true;
      if (mode === 'chat') activeId = state.chats.find(chat => chat.folder !== '旁聊')?.id;
      else if (mode === 'side') { sideKey = contextId ? `side-${contextId}` : 'side-local'; activeId = sideKey; }
      else activeId = undefined;
      input.value = mode !== 'chat' && selectedText ? selectedText.slice(0,limit) : '';
      status.textContent = '';
      delete status.dataset.error;
      subscriptionLimit = false;
      update();
      render(); input.focus();
    },
    dispose() { disposed = true; if (modal.open) modal.close(); host.remove(); },
  };
}
