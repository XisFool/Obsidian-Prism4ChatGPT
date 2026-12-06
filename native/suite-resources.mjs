const mediaTypes = [
  [/^image\/(png|jpeg|webp|gif|avif|bmp)$/, 'img'],
  [/^audio\/(?:mpeg|mp4|wav|ogg|webm|aac|flac)$/, 'audio'],
  [/^video\/(?:mp4|webm|ogg|quicktime)$/, 'video'],
];
const supportedText = /\.(?:txt|md|log|diff|patch|js|mjs|ts|tsx|py|rb|cs|go|rs|java|c|cpp|h|ps1|sh|json|ya?ml|toml|ini|css|html|xml|csv|sql)$/i;

export function createResources() {
  const host = document.createElement('div');
  host.dataset.prismNativeResources = 'v1';
  const shadow = host.attachShadow({ mode:'open' });
  const style = document.createElement('style');
  style.textContent = `
    dialog { box-sizing:border-box; margin:0 0 0 auto; height:100%; max-height:100%; width:min(530px,100vw); max-width:100vw;
      border:1px solid color-mix(in srgb,CanvasText 24%,transparent); padding:18px; background:Canvas; color:CanvasText; font:14px system-ui }
    dialog::backdrop { background:#10121955 } header { display:flex; align-items:center; gap:12px; justify-content:space-between }
    h2 { font:600 17px system-ui; margin:0 } button,input,select { font:inherit } a { color:LinkText } form { margin:12px 0 }
    img,video,audio,iframe { display:block; width:100%; max-height:70vh; border:0; object-fit:contain }
    iframe { height:68vh } pre { overflow:auto; max-height:69vh; white-space:pre-wrap; overflow-wrap:anywhere }
    .add { background:#15824435 } .del { background:#c2324235 }`;
  const panel = document.createElement('dialog');
  panel.setAttribute('aria-label', 'Prism 资源检视台');
  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.textContent = '资源检视台';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '关闭';
  close.addEventListener('click', () => panel.close());
  header.append(title, close);
  const pick = document.createElement('input');
  pick.type = 'file';
  pick.setAttribute('aria-label', '选择本机资源');
  const picker = document.createElement('p');
  picker.append(pick);
  const linkForm = document.createElement('form');
  const url = document.createElement('input');
  url.type = 'url';
  url.placeholder = 'https://';
  url.setAttribute('aria-label', '资源网址');
  const openLink = document.createElement('button');
  openLink.textContent = '查看网页';
  linkForm.append(url, openLink);
  const body = document.createElement('div');
  body.setAttribute('aria-live', 'polite');
  panel.append(header, picker, linkForm, body);
  shadow.append(style, panel);
  let generation = 0, blobUrl, previousFocus;

  function reset() {
    generation++;
    body.replaceChildren();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = undefined;
  }

  function source(label, href) {
    const anchor = document.createElement('a');
    anchor.textContent = label;
    anchor.href = href;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }

  async function preview(file) {
    if (!file) return;
    reset();
    const operation = generation;
    const name = document.createElement('p');
    name.textContent = file.name;
    body.append(name);
    const media = mediaTypes.find(([pattern]) => pattern.test(file.type));
    if (media) {
      blobUrl = URL.createObjectURL(file);
      const element = document.createElement(media[1]);
      if (media[1] !== 'img') element.controls = true;
      else element.alt = file.name;
      element.src = blobUrl;
      element.addEventListener('error', () => { if (generation === operation) name.textContent = `${file.name} · 无法预览`; });
      body.append(element);
      return;
    }
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      const signature = await file.slice(0,5).text().catch(() => '');
      if (generation !== operation) return;
      if (signature !== '%PDF-') { name.textContent = `${file.name} · 无法读取 PDF`; return; }
      blobUrl = URL.createObjectURL(new Blob([file], { type:'application/pdf' }));
      const frame = document.createElement('iframe');
      frame.title = file.name;
      frame.setAttribute('sandbox', '');
      frame.src = blobUrl;
      body.append(source('在浏览器打开 PDF', blobUrl), frame);
      return;
    }
    if (file.size > 1024 * 1024 || !supportedText.test(file.name)) {
      name.textContent = `${file.name} · 仅预览 1 MB 内的受支持文本文件`;
      return;
    }
    try {
      const text = await file.text();
      if (generation !== operation) return;
      const content = document.createElement('pre');
      if (/\.(diff|patch)$/i.test(file.name)) {
        for (const line of text.split('\n').slice(0,10000)) {
          const row = document.createElement('div');
          row.textContent = line || ' ';
          if (line.startsWith('+') && !line.startsWith('+++')) row.className = 'add';
          if (line.startsWith('-') && !line.startsWith('---')) row.className = 'del';
          content.append(row);
        }
      } else content.textContent = text;
      body.append(content);
    } catch { if (generation === operation) name.textContent = `${file.name} · 无法读取`; }
  }

  function previewLink(value) {
    reset();
    let parsed;
    try { parsed = new URL(value); }
    catch { body.textContent = '请输入有效的网页地址'; return; }
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      body.textContent = '请选择 HTTP 或 HTTPS 网页';
      return;
    }
    const frame = document.createElement('iframe');
    frame.title = '网页预览';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('credentialless', '');
    frame.referrerPolicy = 'no-referrer';
    frame.src = parsed.href;
    body.append(source('打开原链接', parsed.href), frame);
  }

  pick.addEventListener('change', () => { preview(pick.files[0]); pick.value = ''; });
  linkForm.addEventListener('submit', event => { event.preventDefault(); previewLink(url.value); });
  panel.addEventListener('close', () => {
    reset();
    host.remove();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll:true });
    previousFocus = null;
  });
  return {
    open(link) {
      if (!panel.open) { previousFocus = document.activeElement; document.body.append(host); panel.showModal(); }
      if (link) { url.value = link; previewLink(link); }
    },
    dispose() { if (panel.open) panel.close(); reset(); host.remove(); },
  };
}
