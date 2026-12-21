import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import settings from '../shared/settings.cjs';

const { PRISM_CHROME, PRISM_RENDERER_BUNDLE, PRISM_TEST_TMP, PRISM_RENDERER_EVIDENCE } = process.env;
const { PRISM_WINDOWS_PLUGIN, PRISM_LEGACY_TAVERN } = process.env;
const fixture = `<!doctype html><html class="dark"><meta charset="utf-8"><style>
  html,body { margin:0; height:100%; color:#ebf0f6; background:#191c24; font:16px system-ui }
  #shell { display:grid; grid-template-columns:190px minmax(0,1fr); grid-template-rows:minmax(0,1fr); height:100% }
  aside { padding:20px; background:#11141a }
  main { display:flex; flex-direction:column; align-items:center; height:100%; min-height:0; background:#191c24 }
  #content { flex:1; min-height:0; width:min(100%,760px); overflow:auto; align-content:center; text-align:center }
  #content:has(article) { align-content:start }
  article { min-height:1100px; padding:30px }
  .ComposerLayoutBody_fixture { position:relative; padding:16px; box-sizing:border-box; background:#353945;
    width:620px; border-radius:18px; margin-bottom:75px; border:1px solid #616577 }
  .ProseMirror { min-height:25px; outline-offset:5px }
</style><div id="shell"><aside>示例工作区</aside><main><div id="content"><h1>今天一起做什么？</h1></div>
<div data-codex-composer-root data-composer-placement="center" id="composer"><section
 class="ComposerLayoutBody_fixture" data-composer-body data-composer-layout data-composer-surface-variant="standard">
<div class="ProseMirror" contenteditable="true" role="textbox" aria-label="测试输入"></div>
<button type="button">发送</button></section></div></main></div></html>`;

async function eventually(task, limit = 6000) {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    const result = await task();
    if (result) return result;
    await wait(75);
  }
  assert.fail('Timed out waiting for the isolated renderer.');
}

async function openRenderer(t, root, url) {
  const profile = join(root, 'chrome');
  const child = spawn(PRISM_CHROME, ['--headless=new', '--disable-background-networking', '--no-first-run',
    '--disable-extensions', '--window-size=1160,820', '--remote-debugging-port=0', `--user-data-dir=${profile}`, url],
  { stdio: 'ignore', windowsHide: true });
  const closed = once(child, 'exit');
  let socket;
  t.after(async () => {
    socket?.close();
    if (child.exitCode === null) child.kill();
    await Promise.race([closed, wait(2000)]);
    await rm(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
  });

  const endpoint = await eventually(async () => {
    try {
      const [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/);
      assert.match(port, /^\d+$/);
      const pages = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(500) }).then(r => r.json());
      const address = pages.find(page => page.type === 'page' && page.url === url)?.webSocketDebuggerUrl;
      return address?.startsWith(`ws://127.0.0.1:${port}/devtools/page/`) && address;
    } catch { return false; }
  });
  socket = new WebSocket(endpoint);
  await once(socket, 'open');
  const browserErrors = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') browserErrors.push(message.params.exceptionDetails.exception?.description);
  });
  t.after(() => assert.deepEqual(browserErrors, []));
  let nextId = 0;
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        socket.removeEventListener('message', receive);
        reject(new Error(`Browser response timed out for ${method}.`));
      }, 3000);
      function receive(event) {
        const reply = JSON.parse(event.data);
        if (reply.id !== id) return;
        clearTimeout(timeout);
        socket.removeEventListener('message', receive);
        if (reply.error) reject(new Error(reply.error.message));
        else resolve(reply.result);
      }
      socket.addEventListener('message', receive);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    assert.ok(!reply.exceptionDetails, reply.exceptionDetails?.exception?.description);
    return reply.result.value;
  }
  await send('Runtime.enable');
  return { send, evaluate };
}

test('Codex and ChatGPT Dock share settings, respect focus, and restore the workspace', { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(PRISM_TEST_TMP, 'prism-dock-'));
  const url = pathToFileURL(join(root, 'dock.html'));
  const sidebar = `<aside id="app-shell-sidebar"><button aria-haspopup="menu">
    <span class="sr-only">Codex</span><svg data-no-autosize viewBox="0 0 322 80"></svg>
    </button>示例工作区</aside>`;
  await writeFile(url, fixture.replace('<aside>示例工作区</aside><main>', sidebar + '<main data-app-shell-main-pane>').replace('<div id="shell">', `
    <style>
      #shell { box-sizing:border-box; width:100% }
      #bar { height:40px; position:absolute; width:100%; --spacing-token-safe-header-right:140px }
      #bar button { position:absolute; right:140px; width:50px; height:36px }
      .ComposerLayoutBody_fixture { width:min(620px, calc(100vw - 220px)) }
    </style>
    <div id="shell" data-app-shell-frame data-app-shell-sidebar-open="true" data-app-shell-workspace-row data-app-shell-workspace>
    <header data-app-shell-active-page="false" data-app-shell-titlebar hidden><div data-app-shell-main-titlebar></div></header>
    <header id="bar" data-app-shell-titlebar><div data-app-shell-main-titlebar><button>宿主</button></div></header>`));
  const { send, evaluate } = await openRenderer(t, root, url.href);
  async function press(code, key, modifiers, windowsVirtualKeyCode) {
    for (const type of ['rawKeyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, code, key, modifiers, windowsVirtualKeyCode });
    }
  }
  const bundle = await readFile(PRISM_RENDERER_BUNDLE, 'utf8');
  await evaluate(`${bundle}
    let api = PrismWindowsBundle.mount(), snapshot = ${JSON.stringify(settings.windowsDefaults)};
    api.refresh(snapshot);
    const host = () => document.querySelector('[data-prism-dock]');
    const get = s => host().shadowRoot.querySelector(s);
    const editor = document.querySelector('.ProseMirror');
    const key = opts => window.dispatchEvent(new KeyboardEvent('keydown',
      { code:'KeyP', altKey:true, shiftKey:true, cancelable:true, ...opts }));
    let beat = setInterval(() => api.refresh(snapshot), 500);
    true`);
  await eventually(() => evaluate('!!host()'));
  await evaluate(`const brand = document.querySelector('#app-shell-sidebar .sr-only'), input = document.querySelector('#composer'); true`);
  for (const name of ['ChatGPT 工作', 'ChatGPT', 'Codex']) {
    await evaluate(`brand.textContent=${JSON.stringify(name)};
      input.toggleAttribute('data-chatgpt-composer', brand.textContent === 'ChatGPT');
      input.toggleAttribute('data-codex-composer-root', brand.textContent !== 'ChatGPT');
      api.refresh(snapshot); new Promise(resolve => requestAnimationFrame(() => resolve(true)))`);
    assert.equal(await evaluate('!!host() && !get("#trigger").hidden'), true, name);
    assert.equal(await evaluate('get("#trigger").click(); get("#drawer").inert'), false);
    assert.equal(await evaluate('key(); get("#drawer").inert'), true);
  }
  await evaluate(`input.dataset.dotComposer = 'true'; true`);
  await eventually(() => evaluate('!host()'));
  assert.equal(await evaluate('key()'), true);
  await evaluate(`delete input.dataset.dotComposer; true`);
  await eventually(() => evaluate('!!host()'));
  await evaluate(`const sidebar = document.querySelector('#app-shell-sidebar'), shell = document.querySelector('#shell');
    shell.dataset.appShellSidebarOpen='false'; sidebar.removeAttribute('id'); api.refresh(snapshot); true`);
  await wait(150);
  assert.equal(await evaluate('!!host()'), true);
  await evaluate(`shell.dataset.appShellSidebarOpen='true'; sidebar.id='app-shell-sidebar'; api.refresh(snapshot); true`);
  await evaluate(`PrismWindowsBundle.mount(); editor.textContent='未发出的草稿'; editor.focus(); key({repeat:true}); key({isComposing:true}); true`);
  assert.deepEqual(await evaluate(`[document.querySelectorAll('[data-prism-dock]').length, get('#drawer').inert,
    get('#trigger').hidden, get('#trigger').getBoundingClientRect().right <= document.querySelector('#bar button').getBoundingClientRect().left]`),
    [1, true, false, true]);
  await press('KeyP', 'P', 9, 80);
  assert.equal(await evaluate('host().shadowRoot.activeElement?.id'), 'drawer');
  await press('Escape', 'Escape', 0, 27);
  assert.deepEqual(await evaluate('[get("#drawer").inert, document.activeElement === editor]'), [true, true]);
  await wait(240);
  const center = await evaluate(`(() => {
    const r = get('#trigger').getBoundingClientRect();
    return { x:r.left + r.width / 2, y:r.top + r.height / 2 };
  })()`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, ...center, button:'left', clickCount:1 });
  }
  await wait(240);
  assert.equal(await evaluate('host().shadowRoot.activeElement?.id'), 'drawer');
  assert.deepEqual(await evaluate(`[get('#drawer').inert, get('#drawer').offsetWidth, get('.scroll').scrollWidth <= get('.scroll').clientWidth,
    get('#appearance').getAttribute('aria-selected'), !!get('#tavern'), host().shadowRoot.querySelectorAll('[data-slot] canvas').length]`),
    [false, 424, true, 'true', false, 5]);
  const shot = async name => {
    if (!PRISM_RENDERER_EVIDENCE) return;
    const image = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(PRISM_RENDERER_EVIDENCE, name + '.png'), Buffer.from(image.data, 'base64'));
  };
  await shot('dock-dark');
  const left = await evaluate("get('#drawer').getBoundingClientRect().left");
  for (const [type, x] of [['mousePressed', left + 2], ['mouseMoved', left - 38], ['mouseReleased', left - 38]]) {
    await send('Input.dispatchMouseEvent', { type, x, y: 180, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  }
  assert.equal(await evaluate("get('#drawer').offsetWidth"), 464);
  await evaluate("get('#resize').dispatchEvent(new MouseEvent('dblclick')); true");
  await press('Escape', 'Escape', 0, 27);
  assert.deepEqual(await evaluate('[get("#drawer").inert, document.activeElement === editor, editor.textContent]'), [true, true, '未发出的草稿']);
  await evaluate(`get('#trigger').click(); get('#pin').click();
    get('#resize').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'})); true`);
  await wait(150);
  assert.deepEqual(await evaluate(`[get('#drawer').offsetWidth, innerWidth - document.querySelector('#shell').offsetWidth,
    !!document.querySelector('[data-prism-split]')]`), [434, 434, true]);
  await evaluate(`const preview = document.createElement('aside');
    preview.dataset.appShellFocusArea = 'right-panel';
    preview.style = 'position:absolute;right:0;top:40px;bottom:0;width:280px;padding:0';
    document.querySelector('#shell').append(preview); true`);
  await eventually(() => evaluate("!document.querySelector('[data-prism-split]')"));
  await evaluate(`preview.innerHTML = '<div data-app-shell-pane-content-viewport></div>';
    preview.inert = true; preview.ariaHidden = 'true'; preview.style.width = '0'; true`);
  await eventually(() => evaluate("!!document.querySelector('[data-prism-split]')"));
  await evaluate(`preview.inert = false; preview.ariaHidden = 'false'; preview.style.width = '280px';
    preview.innerHTML = '<div data-work-side-chat><div data-composer-placement="side" style="height:60px">侧聊</div></div>';
    true`);
  await eventually(() => evaluate("!document.querySelector('[data-prism-split]')"));
  assert.deepEqual(await evaluate('[!!host(), get("#drawer").inert, get("#pin").ariaPressed]'), [true, false, 'true']);
  await evaluate('preview.remove(); true');
  await eventually(() => evaluate("!!document.querySelector('[data-prism-split]')"));
  await evaluate(`clearInterval(beat); api.dispose(); api = PrismWindowsBundle.mount(); api.refresh(snapshot);
    beat = setInterval(() => api.refresh(snapshot), 500); true`);
  await eventually(() => evaluate('!!host()'));
  assert.deepEqual(await evaluate(`[get('#drawer').inert, get('#pin').getAttribute('aria-pressed'), get('#drawer').offsetWidth]`),
    [true, 'true', 434]);
  await evaluate('key(); true');
  await evaluate(`get('#resize').dispatchEvent(new MouseEvent('dblclick')); document.body.dispatchEvent(new PointerEvent('pointerdown')); true`);
  assert.equal(await evaluate(`get('#drawer').inert`), false);
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 720, deviceScaleFactor: 1, mobile: false });
  await eventually(() => evaluate(`!document.querySelector('[data-prism-split]') && !get('#drawer').inert`));
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 720, deviceScaleFactor: 1, mobile: false });
  await eventually(() => evaluate(`!!document.querySelector('[data-prism-split]') && !get('#drawer').inert`));
  await evaluate(`get('#pin').click(); document.body.dispatchEvent(new PointerEvent('pointerdown')); true`);
  assert.equal(await evaluate(`get('#drawer').inert`), true);
  await evaluate(`key();
    const color = () => document.querySelector('[data-prism-windows-ripples]').style.backgroundColor;
    const choose = theme => get('[name="theme"][value="' + theme + '"]').click();
    let wakes = 0;
    globalThis.__prismDockChanged = () => wakes++;
    choose('warm'); api.refresh(snapshot); true`);
  await eventually(() => evaluate("color() === 'rgb(20, 20, 19)'"));
  assert.equal(await evaluate('wakes'), 1);
  await evaluate(`api.dockRequest({id:api.dockRequest().id,structuredContent:null}); true`);
  await eventually(() => evaluate(`color() === 'rgb(14, 14, 17)' && get('footer').hasAttribute('data-error')`));
  await evaluate(`choose('warm'); choose('host'); choose('obsidian');
    snapshot.theme='warm'; api.refresh(snapshot);
    api.dockRequest({id:api.dockRequest().id,structuredContent:{state:snapshot}}); true`);
  assert.deepEqual((await evaluate('api.dockRequest()')).patch, { theme: 'obsidian' });
  await eventually(() => evaluate("color() === 'rgb(14, 14, 17)'"));
  await evaluate(`snapshot.theme='obsidian'; api.refresh(snapshot);
    api.dockRequest({id:api.dockRequest().id,structuredContent:{state:snapshot}}); true`);
  await evaluate(`choose('warm'); true`);
  await eventually(() => evaluate("color() === 'rgb(20, 20, 19)'"));
  await evaluate(`choose('crystal'); new Promise(resolve => requestAnimationFrame(() => resolve(true)))`);
  assert.equal(await evaluate('color()'), 'rgb(20, 20, 19)');
  await evaluate(`snapshot.theme='warm'; api.refresh(snapshot);
    api.dockRequest({id:api.dockRequest().id,structuredContent:{state:snapshot}}); true`);
  const request = await evaluate('api.dockRequest()');
  assert.deepEqual(request.patch, { theme: 'crystal' });
  assert.deepEqual(await evaluate('api.dockRequest()'), request);
  assert.deepEqual(await evaluate("api.dockRequest({id:'stale'})"), request);
  await evaluate(`api.refresh(snapshot); api.dockRequest({id: 'expired'});
    get('[data-scene-preset="ultra"]').click(); get('#open-stage').click();
    get('[data-slot="c"]').click(); get('[data-slot="w"]').click(); true`);
  assert.equal(await evaluate(`get('[name="theme"][value="crystal"]').checked`), true);
  await evaluate(`snapshot.theme='crystal';
    snapshot.hostAppearanceRequest={id:crypto.randomUUID(),mode:'light',expiresAt:Date.now()+6500};
    api.refresh(snapshot);`);
  await wait(320);
  assert.equal(await evaluate('color()'), 'rgb(20, 20, 19)');
  await evaluate(`document.documentElement.className='light';
    delete snapshot.hostAppearanceRequest;
    api.dockRequest({id:'${request.id}',structuredContent:{ state:snapshot,hostAppearance:'applied' }}); true`);
  await eventually(() => evaluate("color() === 'rgb(244, 247, 251)'"));
  const merged = await evaluate('api.dockRequest()');
  assert.deepEqual(merged.patch.rosterSlots, { c: false, w: false });
  assert.equal(merged.patch.ambientGlow, 100);
  await evaluate(`api.dockRequest({id:'${merged.id}',structuredContent:null}); true`);
  await eventually(() => evaluate(`get('footer').hasAttribute('data-error') && get('[data-slot="c"]').getAttribute('aria-pressed') === 'true'`));
  await evaluate(`get('[data-roster="off"]').click(); true`);
  const roster = await evaluate('api.dockRequest()');
  assert.deepEqual(roster.patch, { roster: 'off' });
  await evaluate(`snapshot.roster='off'; api.refresh(snapshot); api.dockRequest({id:'${roster.id}',structuredContent:{state:snapshot}}); true`);
  await eventually(() => evaluate(`get('.dock').dataset.theme === 'crystal' && get('[data-roster="off"]').getAttribute('aria-pressed') === 'true'`));
  await evaluate(`snapshot.roster='quad'; api.refresh(snapshot); true`);
  await eventually(() => evaluate(`get('[data-roster="quad"]').getAttribute('aria-pressed') === 'true'`));
  await wait(250);
  await shot('dock-pets');
  await evaluate(`snapshot.ambientGlow=70; get('#appearance').click(); api.refresh(snapshot); true`);
  await eventually(() => evaluate(`get('[name="ambientGlow"][value="70"]').checked`));
  await wait(250);
  await shot('dock-light');
  await evaluate(`get('[name="ambientGlow"][value="35"]').click(); true`);
  const uncertain = await evaluate('api.dockRequest()');
  await evaluate(`api.dockRequest({id:'${uncertain.id}',uncertain:true}); true`);
  const recovery = await evaluate('api.dockRequest()');
  assert.equal(recovery.patch, null);
  assert.notEqual(recovery.id, uncertain.id);
  await evaluate(`snapshot.ambientGlow=35; api.refresh(snapshot);
    api.dockRequest({id:'${recovery.id}',structuredContent:{state:snapshot}}); true`);
  await eventually(() => evaluate(`get('footer').textContent.includes('重新读取') && get('[name="ambientGlow"][value="35"]').checked`));
  assert.equal(await evaluate('api.dockRequest()'), null);
  await evaluate(`clearInterval(beat); api.refresh(snapshot); true`);
  await wait(100);
  await evaluate(`api.refresh({version:-7}); true`);
  const invalidRead = await eventually(() => evaluate('api.dockRequest()'));
  assert.equal(invalidRead.patch, null);
  assert.equal(await evaluate(`get('#pets').matches(':disabled')`), true);
  await evaluate(`snapshot.ambientGlow=70;
    api.dockRequest({id:'${invalidRead.id}',structuredContent:{state:snapshot,repaired:true}}); true`);
  await eventually(() => evaluate(`get('[name="ambientGlow"][value="70"]').checked && !get('#pets').matches(':disabled')`));
  await evaluate(`api.refresh(null); true`);
  await wait(100);
  assert.equal(await evaluate('api.dockRequest()'), null);
  await evaluate(`key(); api.refresh(snapshot); true`);
  await wait(125);
  await evaluate(`api.refresh(null); true`);
  await eventually(() => evaluate(`get('#pets').matches(':disabled')`));
  assert.equal(await evaluate('api.dockRequest()'), null);
  const reopened = await evaluate('key(); api.dockRequest()');
  assert.equal(reopened.patch, null);
  await evaluate(`api.dockRequest({id:'${reopened.id}',structuredContent:{state:snapshot}}); true`);
  await evaluate(`api.refresh(snapshot); beat = setInterval(() => api.refresh(snapshot), 500); true`);
  for (const deviceScaleFactor of [1, 1.25, 1.5]) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 790, deviceScaleFactor, mobile: false });
    await eventually(() => evaluate(`get('#drawer').getBoundingClientRect().right === innerWidth && !get('#trigger').hidden &&
      get('#trigger').getBoundingClientRect().right < document.querySelector('#bar button').getBoundingClientRect().left &&
      get('.scroll').scrollWidth <= get('.scroll').clientWidth`));
  }
  await evaluate(`const dialogs = document.createElement('div');
    dialogs.innerHTML = '<div role="dialog" hidden></div><div role="dialog" style="position:fixed;top:10px;left:20px;width:300px;height:200px"></div>';
    document.body.append(dialogs); true`);
  await eventually(() => evaluate('!host()'));
  assert.equal(await evaluate('key()'), true);
  await evaluate('dialogs.remove(); true');
  await eventually(() => evaluate('host() && get("#drawer").inert'));
  await evaluate(`const detail = document.createElement('div');
    detail.innerHTML = '<h1>Prism Tavern Preview</h1><div role="dialog" style="position:fixed;top:10px;left:10px;width:400px;height:300px"><h2>打开酒馆</h2>' +
      '<div data-mcp-app-portal-target><div data-mcp-app-inline-surface="standalone"><div data-loading-indicator></div></div></div></div>' +
      '<webview title="打开酒馆"></webview>';
    document.body.append(detail);
    const portal = detail.querySelector('[data-mcp-app-portal-target]');
    const originalNow = Date.now; let retries = 0; true`);
  await eventually(() => evaluate('!host()'));
  await evaluate(`detail.querySelector('webview').remove();
    portal.innerHTML = '<div class="bg-surface-recovery">未能显示 打开酒馆<button>重试</button></div>';
    portal.querySelector('button').onclick = () => retries++; true`);
  await wait(100);
  assert.equal(await evaluate('retries'), 0);
  await evaluate(`Date.now = () => originalNow() + 20000; detail.querySelector('h1').textContent='Other'; api.refresh(snapshot); true`);
  await wait(100);
  assert.equal(await evaluate('retries'), 0);
  await evaluate(`detail.querySelector('h1').textContent='Prism Tavern Preview'; api.refresh(snapshot); true`);
  await eventually(() => evaluate('retries === 1'));
  await evaluate('api.refresh(snapshot); true');
  await wait(100);
  assert.equal(await evaluate('retries'), 1);
  await evaluate('Date.now=originalNow; detail.remove(); true');
  await eventually(() => evaluate('!!host()'));
  await evaluate(`const tavern = document.createElement('webview'); tavern.title='打开酒馆';
    const cover = document.createElement('div'); cover.style='position:fixed;inset:0';
    tavern.style='display:block;width:100%;height:100%'; cover.append(tavern); document.body.append(cover); true`);
  await eventually(() => evaluate('!host()'));
  await evaluate('cover.remove(); true');
  await eventually(() => evaluate('host() && get("#drawer").inert'));
  await evaluate(`document.querySelector('#composer').removeAttribute('data-codex-composer-root'); api.refresh(snapshot); true`);
  await eventually(() => evaluate('!host()'));
  assert.equal(await evaluate('key()'), true);
  await evaluate(`document.querySelector('#composer').setAttribute('data-codex-composer-root','');
    document.querySelector('#bar').remove(); api.refresh(snapshot); true`);
  await eventually(() => evaluate('host() && get("#trigger").hidden'));
  await evaluate('editor.focus(); key(); true');
  assert.equal(await evaluate('get("#drawer").inert'), false);
  await evaluate('clearInterval(beat); api.dispose(); true');
  assert.equal(await evaluate('document.activeElement === editor'), true);
  assert.deepEqual(await evaluate(`[!!host(), !!document.querySelector('[data-prism-split]'), key(), editor.textContent]`),
    [false, false, true, '未发出的草稿']);
  await evaluate('api = PrismWindowsBundle.mount(); true');
  await eventually(() => evaluate('!!host()'));
  const read = await evaluate('key(); api.dockRequest()');
  assert.equal(read.patch, null);
  await evaluate(`api.dockRequest({id:'${read.id}', structuredContent:{state:snapshot}}); true`);
  await eventually(() => evaluate(`get('[name="ambientGlow"][value="70"]').checked && !get('#pets').matches(':disabled')`));
  assert.equal(await evaluate(`const other = document.querySelector('#composer button');
    other.focus(); api.dispose(); document.activeElement === other`), true);
});

test('isolated renderer paints behind native content and cleans up on each mount', { timeout: 35000 }, async t => {
  assert.ok(PRISM_CHROME && PRISM_RENDERER_BUNDLE && PRISM_TEST_TMP,
    'Set PRISM_CHROME, PRISM_RENDERER_BUNDLE, and PRISM_TEST_TMP for the isolated test.');
  const root = await mkdtemp(join(PRISM_TEST_TMP, 'prism-windows-ui-'));
  const html = join(root, 'fixture.html');
  await writeFile(html, fixture);
  const { send, evaluate } = await openRenderer(t, root, pathToFileURL(html).href);
  async function screenshot(name, clip) {
    const reply = await send('Page.captureScreenshot', { format: 'png', ...(clip && { clip }) });
    const image = Buffer.from(reply.data, 'base64');
    if (PRISM_RENDERER_EVIDENCE && name) await writeFile(join(PRISM_RENDERER_EVIDENCE, name + '.png'), image);
    return createHash('sha256').update(image).digest('hex');
  }
  async function mouse(x, y, type, buttons) {
    return send('Input.dispatchMouseEvent', { x, y, type, buttons, button: 'left', clickCount: 1 });
  }

  await eventually(() => evaluate('!!document.querySelector("main")'));
  const bundle = await readFile(PRISM_RENDERER_BUNDLE, 'utf8');
  const counts = `Array.from(['[data-prism-windows-ripples]', '[data-prism-native-pets]', '[data-prism-windows-background]'], s => document.querySelectorAll(s).length)`;
  const card = `document.querySelector('.ComposerLayoutBody_fixture').getBoundingClientRect().toJSON()`;
  const original = await evaluate(card);
  await screenshot('fixture-before');
  await evaluate(`${bundle}\nPrismWindowsBundle.mount(); PrismWindowsBundle.mount(); true;`);
  const heartbeat = setInterval(() => {
    void evaluate('globalThis.__prismChatGptWindows?.refresh(null)').catch(() => {});
  }, 750);
  t.after(() => clearInterval(heartbeat));
  await eventually(() => evaluate(`${counts}.every(count => count === 1)`));
  assert.deepEqual(await evaluate(card), original);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-prism-windows-ripples]')).pointerEvents`), 'none');
  function meetsPetGround(selector) {
    const perch = document.querySelector('[data-prism-native-pets]');
    const stage = perch.shadowRoot.querySelector('.stage').getBoundingClientRect();
    const target = document.querySelector(selector).getBoundingClientRect();
    return Math.abs(stage.bottom - 3 * stage.height / 84 - target.top) <= 0.5 &&
      Math.abs(perch.getBoundingClientRect().width - target.width) <= 0.5;
  }
  const meetsGround = selector => evaluate(`(${meetsPetGround})(${JSON.stringify(selector)})`);
  assert.equal(await meetsGround('[data-composer-body]'), true);
  const rim = `document.querySelector('[data-prism-composer-rim]')`;
  const rimOpacity = () => evaluate(`Number(getComputedStyle(${rim}).opacity)`);
  const edge = { x: original.left + 40, y: original.bottom - 5, width: 110, height: 5, scale: 2 };
  const idleEdge = await screenshot(null, edge);
  assert.equal(await rimOpacity(), 0);
  await mouse(original.left + 90, original.bottom - 12, 'mouseMoved', 0);
  await eventually(async () => await rimOpacity() === 0.35);
  assert.notEqual(await screenshot(null, edge), idleEdge);
  await screenshot('fixture-rim-left');
  assert.equal(await evaluate(`getComputedStyle(${rim}).borderRadius`), '18px');
  assert.equal(await evaluate(`getComputedStyle(${rim}).pointerEvents`), 'none');
  assert.equal(await evaluate(`['.ProseMirror', '#composer button'].every(selector => {
    const target = document.querySelector(selector);
    const b = target.getBoundingClientRect();
    return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === target;
  })`), true);
  await mouse(original.right - 90, original.bottom - 12, 'mouseMoved', 0);
  await eventually(async () => await screenshot(null, edge) === idleEdge);
  assert.equal(await rimOpacity(), 0.35);
  await screenshot('fixture-rim-right');
  assert.deepEqual(await evaluate(card), original);
  await mouse(original.right + 30, original.bottom, 'mouseMoved', 0);
  await eventually(async () => await rimOpacity() === 0);
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({
    ...settings.windowsDefaults, ambientGlow: 100, theme: 'warm',
  })})`);
  await mouse(original.left + 150, original.top + 15, 'mouseMoved', 0);
  await eventually(async () => await rimOpacity() === 1);
  assert.match(await evaluate(`${rim}.style.backgroundImage`), /rgb\(246, 189, 96\)/);
  await evaluate(`window.dispatchEvent(new Event('blur'))`);
  await eventually(async () => await rimOpacity() === 0);
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify(settings.windowsDefaults)})`);
  function showComposerRail() {
    const card = document.querySelector('[data-composer-body]').getBoundingClientRect();
    const rail = document.createElement('div');
    rail.dataset.composerRail = '';
    rail.dataset.composerRailPlacement = 'above';
    rail.id = 'composer-rail';
    rail.innerHTML = '<button type="button">选择项目</button>';
    Object.assign(rail.style, {
      position: 'fixed', left: card.left + 13 + 'px', top: card.top - 40 + 'px',
      width: card.width - 26 + 'px', height: '44px', display: 'grid', placeItems: 'center',
    });
    document.querySelector('#composer').prepend(rail);
    return true;
  }
  await evaluate(`(${showComposerRail})()`);
  await eventually(() => meetsGround('#composer-rail'));
  await evaluate(`document.querySelector('#composer-rail').style.width = '288px'; true`);
  await eventually(() => meetsGround('#composer-rail'));
  assert.equal(await evaluate(`(() => {
    const button = document.querySelector('#composer-rail button');
    const b = button.getBoundingClientRect();
    return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === button;
  })()`), true);
  await evaluate(`document.querySelector('#composer-rail').dataset.composerRailPlacement = 'below'; true`);
  await eventually(() => meetsGround('[data-composer-body]'));
  await evaluate(`document.querySelector('#composer-rail').remove(); true`);
  await screenshot('fixture-dark-idle');
  const area = { x: 260, y: 220, width: 470, height: 280, scale: 1 };
  const resting = await screenshot(null, area);
  await mouse(465, 328, 'mousePressed', 1);
  await mouse(465, 328, 'mouseReleased', 0);
  await eventually(async () => await screenshot(null, area) !== resting);
  await screenshot('fixture-click-wave');
  await wait(120);
  await screenshot('fixture-click-wave-next');

  const state = { version: 1, focusDefaultsRevision: 1, roster: 'r:c1', enabled: true, reducedMotion: true, theme: 'auto', backgroundRipples: true, desktopPets: true };
  const layer = `document.querySelector('[data-prism-windows-ripples]')`;
  const glyphCanvas = `${layer}.querySelector('[data-prism-glyph-field]')`;
  const horizon = `${layer}.querySelector('[data-prism-horizon]')`;
  await evaluate(`globalThis.prismTestHorizon = ${horizon};
    globalThis.prismHorizonGl = prismTestHorizon.getContext('webgl2');
    globalThis.prismHorizonDraws = 0;
    if (prismHorizonGl) {
      const draw = prismHorizonGl.drawArrays;
      prismHorizonGl.drawArrays = function (...args) {
        prismHorizonDraws++;
        return draw.apply(this, args);
      };
    }
    true;`);
  const paints = [
    ['dark', 'auto', 'rgb(14, 14, 17)'], ['dark', 'warm', 'rgb(20, 20, 19)'],
    ['dark', 'crystal', 'rgb(17, 25, 37)'], ['dark', 'alabaster', 'rgb(32, 25, 21)'],
    ['dark', 'host', 'rgba(0, 0, 0, 0)'], ['dark', 'obsidian', 'rgb(14, 14, 17)'],
    ['light', 'auto', 'rgb(244, 247, 251)'], ['light', 'alabaster', 'rgb(246, 244, 238)'],
    ['light', 'warm', 'rgb(248, 240, 232)'], ['light', 'obsidian', 'rgb(244, 243, 247)'],
    ['light', 'host', 'rgba(0, 0, 0, 0)'], ['light', 'crystal', 'rgb(244, 247, 251)'],
  ];
  for (const [index, [scheme, theme, base]] of paints.entries()) {
    await evaluate(`globalThis.prismPreviousCanvas = ${glyphCanvas};
      globalThis.prismPreviousHorizonDraws = prismHorizonDraws;
      document.documentElement.classList.toggle('dark', '${scheme}' === 'dark');
      document.documentElement.dataset.theme = '${scheme}';
      PrismWindowsBundle.mount().refresh(${JSON.stringify({ ...state, theme, desktopPets: false })});`);
    await eventually(() => evaluate(`getComputedStyle(${layer}).backgroundColor === '${base}' &&
      (!prismHorizonGl || prismHorizonDraws > prismPreviousHorizonDraws)`));
    // Only the first update changes the motion setting. Palette changes reuse the field.
    assert.equal(await evaluate(`${glyphCanvas} === globalThis.prismPreviousCanvas`), index !== 0);
    assert.equal(await evaluate(`${horizon} === prismTestHorizon &&
      (!prismHorizonGl || (!prismHorizonGl.isContextLost() && prismHorizonDraws > prismPreviousHorizonDraws))`), true);
    assert.deepEqual(await evaluate(card), original);
  }
  const idleDraws = await evaluate('prismHorizonDraws');
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({ ...state, theme: 'crystal', desktopPets: false })});
    new Promise(resolve => requestAnimationFrame(() => resolve(true)))`);
  assert.equal(await evaluate('prismHorizonDraws'), idleDraws);
  await evaluate(`delete document.documentElement.dataset.theme; document.documentElement.classList.add('dark'); true;`);
  async function paintBackground(options) {
    await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({
      ...state, reducedMotion: false, desktopPets: false, ...options,
    })}); new Promise(resolve => requestAnimationFrame(resolve));`);
  }
  async function clickBackground() {
    await mouse(465, 328, 'mousePressed', 1);
    await mouse(465, 328, 'mouseReleased', 0);
  }
  const viewport = await evaluate('({ width: innerWidth, height: innerHeight })');
  const widthBeforeResize = await evaluate(`${horizon}.width`);
  await send('Emulation.setDeviceMetricsOverride', { width: viewport.width - 80, height: 680, deviceScaleFactor: 1.5, mobile: false });
  await paintBackground({ theme: 'warm', reducedMotion: false, pointerAura: true });
  await eventually(() => evaluate(`${horizon}.width !== ${widthBeforeResize}`));
  assert.equal(await evaluate(`${horizon} === prismTestHorizon && (!prismHorizonGl || !prismHorizonGl.isContextLost())`), true);
  const pointerIdle = await screenshot(null, area);
  await mouse(465, 328, 'mouseMoved', 0);
  await eventually(async () => await screenshot(null, area) !== pointerIdle);
  await wait(120);
  await mouse(469, 328, 'mouseMoved', 0);
  const pointerUniform = `(() => {
    const gl = ${glyphCanvas}.getContext('webgl2');
    if (!gl) return null;
    const program = gl.getParameter(gl.CURRENT_PROGRAM);
    return Array.from(gl.getUniform(program, gl.getUniformLocation(program, 'aura')));
  })()`;
  const expectedPointer = await evaluate(`(() => {
    const box = ${layer}.getBoundingClientRect();
    return [(469 - box.left) * 1.5, (328 - box.top) * 1.5];
  })()`);
  if (await evaluate(pointerUniform)) {
    await eventually(async () => {
      const [x, y, , strength] = await evaluate(pointerUniform);
      return x === expectedPointer[0] && y === expectedPointer[1] && strength > 0;
    });
  }
  await mouse(100, 328, 'mouseMoved', 0);
  await eventually(async () => await screenshot(null, area) === pointerIdle);
  await send('Emulation.clearDeviceMetricsOverride');
  await eventually(() => evaluate(`innerWidth === ${viewport.width} && innerHeight === ${viewport.height}`));

  const glow = `${layer}.firstElementChild`;
  await paintBackground({ rippleStrength: 'off', ambientGlow: 35, darkGlowRange: 'narrow' });
  assert.equal(await evaluate(`getComputedStyle(${glow}).opacity`), '0.35');
  const narrow = await evaluate(`${glow}.style.backgroundImage`);
  const pixels35 = await screenshot(null, area);
  await paintBackground({ rippleStrength: 'off', ambientGlow: 70, darkGlowRange: 'wide' });
  assert.equal(await evaluate(`getComputedStyle(${glow}).opacity`), '0.7');
  const wide = await evaluate(`${glow}.style.backgroundImage`);
  assert.notEqual(wide, narrow);
  const glowWidth = gradient => Number(gradient.match(/radial-gradient\((?:ellipse )?([\d.]+)%/)[1]);
  assert.ok(glowWidth(wide) > glowWidth(narrow));
  const staticPixels = await screenshot(null, area);
  assert.notEqual(staticPixels, pixels35);
  await clickBackground();
  await wait(120);
  assert.equal(await screenshot(null, area), staticPixels);
  await paintBackground({ backgroundRipples: false });
  assert.equal(await evaluate(layer + ' === null'), true);
  assert.equal(await evaluate(`!!${rim}`), false);

  const typingArea = { x: original.x + 4, y: original.y - 76, width: 235, height: 70, scale: 1 };
  await paintBackground({ ambientGlow: 0, rippleStrength: 'subtle', rippleTrigger: 'typing' });
  assert.equal(await evaluate(`!!${rim}`), false);
  assert.equal(await evaluate(`getComputedStyle(${glow}).opacity`), '0');
  const noClick = await screenshot(null, area);
  await clickBackground();
  await wait(120);
  assert.equal(await screenshot(null, area), noClick);
  await evaluate(`document.querySelector('.ProseMirror').focus(); true`);
  await evaluate(`globalThis.prismTestInputs = []; for (const name of ['input', 'compositionend']) document.addEventListener(name,
    event => prismTestInputs.push([name, event.isTrusted, !!event.isComposing, event.target.classList.contains('ProseMirror'), event.data]), true); true`);
  await eventually(async () => {
    const first = await screenshot(null, typingArea);
    await wait(110);
    return first === await screenshot(null, typingArea);
  });
  const beforeType = await screenshot(null, typingArea);
  await send('Input.insertText', { text: 'test' });
  assert.equal(await evaluate(`document.activeElement.textContent`), 'test');
  const inputEvents = await evaluate('prismTestInputs');
  assert.ok(inputEvents.some(([name, trusted, composing, editor]) =>
    trusted && !composing && editor && name === 'input'), JSON.stringify(inputEvents));
  await eventually(async () => await screenshot(null, typingArea) !== beforeType);
  await screenshot('fixture-type-wave');
  await wait(100);
  await screenshot('fixture-type-wave-next');

  // Keep the animated glow out of pixel comparisons for IME events.
  await paintBackground({ ambientGlow: 0, rippleStrength: 'off' });
  await paintBackground({ ambientGlow: 0, rippleStrength: 'full', rippleTrigger: 'typing' });
  const beforeComposition = await screenshot(null, typingArea);
  await evaluate(`document.activeElement.dispatchEvent(new CompositionEvent('compositionend', {bubbles:true, data:'伪'}));`);
  await wait(120);
  assert.equal(await screenshot(null, typingArea), beforeComposition);
  await send('Input.imeSetComposition', { text: 'ce shi', selectionStart: 6, selectionEnd: 6 });
  await wait(120);
  assert.equal(await screenshot(null, typingArea), beforeComposition);
  await send('Input.insertText', { text: '中文' });
  assert.equal(await evaluate('document.activeElement.textContent'), 'test中文');
  const compositionEvents = await evaluate('prismTestInputs');
  assert.ok(compositionEvents.some(([name, , , editor, data]) =>
    editor && name === 'compositionend' && data === '中文'), JSON.stringify(compositionEvents));
  assert.ok(compositionEvents.some(([, trusted, , editor, data]) =>
    trusted && editor && data === '中文'), JSON.stringify(compositionEvents));
  await eventually(async () => await screenshot(null, typingArea) !== beforeComposition);

  await paintBackground({ rippleStrength: 'off' });
  await evaluate(`document.documentElement.classList.remove('dark'); document.documentElement.dataset.theme = 'light'; true;`);
  await paintBackground({ rippleStrength: 'full', rippleTrigger: 'click', darkGlowRange: 'narrow' });
  const lightGlow = await evaluate(`${glow}.style.backgroundImage`);
  await paintBackground({ rippleStrength: 'full', rippleTrigger: 'click', darkGlowRange: 'wide' });
  assert.equal(await evaluate(`${glow}.style.backgroundImage`), lightGlow);
  await paintBackground({ ambientGlow: 0, rippleStrength: 'full', rippleTrigger: 'click' });
  const noType = await screenshot(null, typingArea);
  await send('Input.insertText', { text: 'a' });
  await wait(120);
  assert.equal(await screenshot(null, typingArea), noType);
  const beforeLightClick = await screenshot(null, area);
  await clickBackground();
  await eventually(async () => await screenshot(null, area) !== beforeLightClick);
  await screenshot('fixture-light-click-wave');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await paintBackground({ rippleStrength: 'full', ignoreReducedMotion: false });
  await mouse(original.left + 110, original.top + 12, 'mouseMoved', 0);
  assert.equal(await evaluate(`${rim}.style.opacity`), '0');
  const reducedPixels = await screenshot(null, area);
  await clickBackground();
  await wait(120);
  assert.equal(await screenshot(null, area), reducedPixels);
  await paintBackground({ rippleStrength: 'full', ignoreReducedMotion: true });
  await mouse(original.left + 140, original.top + 12, 'mouseMoved', 0);
  await eventually(() => evaluate(`${rim}.style.opacity > 0 && ${rim}.style.backgroundImage.includes('220px')`));
  await clickBackground();
  await eventually(async () => await screenshot(null, area) !== reducedPixels);
  await send('Emulation.setEmulatedMedia', { features: [] });
  await evaluate(`delete document.documentElement.dataset.theme; document.documentElement.classList.add('dark'); true;`);

  const actor = `document.querySelector('[data-prism-native-pets]').shadowRoot.querySelector('.ag-v2-mascot-actor')`;
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify(state)})`);
  await eventually(() => evaluate(`${actor} && document.querySelector('[data-prism-native-pets]').hasAttribute('data-quiet')`));
  const position = await evaluate(`${actor}.getBoundingClientRect().toJSON()`);
  const x = position.x + 40;
  const y = position.y + 54;
  const targetX = x + (position.x < original.x + original.width / 2 ? 58 : -58);
  assert.equal(await evaluate(`!!document.querySelector('[data-prism-native-pets]').shadowRoot.elementFromPoint(${x}, ${y})?.closest('.ag-v2-mascot-actor')`), true);
  await mouse(x, y, 'mousePressed', 1);
  for (let step = 1; step <= 5; step++) {
    await mouse(x + (targetX - x) * step / 5, y, 'mouseMoved', 1);
  }
  await eventually(() => evaluate(`Math.abs(${actor}.getBoundingClientRect().x - ${position.x}) > 15`));
  await mouse(targetX, y, 'mouseReleased', 0);
  const moved = await evaluate(`${actor}.getBoundingClientRect().toJSON()`);
  const paint = `${actor}.querySelector('canvas').toDataURL()`;
  const beforeTap = await evaluate(paint);
  await mouse(moved.x + 40, moved.y + 54, 'mousePressed', 1);
  await mouse(moved.x + 40, moved.y + 54, 'mouseReleased', 0);
  await eventually(async () => await evaluate(paint) !== beforeTap);
  const calm = await screenshot(null, area);
  await mouse(465, 328, 'mousePressed', 1);
  await mouse(465, 328, 'mouseReleased', 0);
  assert.equal(await screenshot(null, area), calm);

  await evaluate(`document.querySelector('#content').innerHTML = '<article><p>测试对话</p></article>'; history.pushState({}, '', '#thread'); true;`);
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 620, y: 320, deltaY: 210, deltaX: 0 });
  await eventually(() => evaluate(`document.querySelector('#content').scrollTop > 100`));
  assert.deepEqual(await evaluate(card), original);
  await screenshot('fixture-conversation');
  await evaluate(`globalThis.savedComposer = document.querySelector('#composer'); savedComposer.remove(); true;`);
  await eventually(() => evaluate(`document.querySelector('[data-prism-native-pets]').hidden`));
  assert.equal(await evaluate(`!!savedComposer.querySelector('[data-prism-composer-rim]')`), false);
  assert.equal(await evaluate(`new Promise(resolve => {
    const perch = document.querySelector('[data-prism-native-pets]');
    let writes = 0;
    const observer = new MutationObserver(records => { writes += records.length; });
    observer.observe(perch, { attributes: true, attributeFilter: ['hidden'] });
    PrismWindowsBundle.mount().refresh(null);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      observer.disconnect();
      resolve(writes);
    }));
  })`), 0);
  await evaluate(`document.querySelector('main').append(savedComposer); true;`);
  await eventually(() => evaluate(`!document.querySelector('[data-prism-native-pets]').hidden`));
  await evaluate(`Object.defineProperty(document, 'hidden', { configurable:true, value:true }); document.dispatchEvent(new Event('visibilitychange')); true;`);
  assert.equal(await evaluate(`document.querySelector('[data-prism-native-pets]').hidden`), true);
  await evaluate(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); true;`);
  await eventually(() => evaluate(`!document.querySelector('[data-prism-native-pets]').hidden`));
  for (let i = 0; i < 3; i++) {
    await evaluate(`PrismWindowsBundle.mount().dispose(); true;`);
    assert.deepEqual(await evaluate(counts), [0, 0, 0]);
    assert.equal(await evaluate(`!!${rim}`), false);
    await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify(state)})`);
    await eventually(() => evaluate(`${counts}.every(count => count === 1)`));
  }
  await evaluate(`PrismWindowsBundle.mount().dispose(); true;`);
  assert.deepEqual(await evaluate(counts), [0, 0, 0]);

  function installHostLayout() {
    document.documentElement.classList.remove('dark');
    document.body.innerHTML = `<style>
      [data-app-shell-workspace] { position:fixed; inset:0 0 0 190px; background:white }
      [data-app-shell-titlebar] { position:absolute; inset:0 0 auto; height:52px }
      #thread-page { position:absolute; inset:0 }
      [data-app-shell-surface-backing] { position:absolute; inset:0; background:white }
      [data-app-shell-main-surface] { position:absolute; inset:8px 0 0; background:white }
      .thread-scroll-container { height:calc(100% - 44px); margin-top:44px; overflow:auto }
      #transcript { min-height:1500px }
      #footer-paint { position:absolute; inset:auto 0 0; height:112px }
      #footer-paint::before, #footer-paint::after { content:""; position:absolute; inset:auto 0 0; height:58px }
      #footer-paint::before { background:linear-gradient(transparent,white) }
      #footer-paint::after { background:white; height:26px }
      #thread-page .ComposerLayoutBody_fixture { position:relative; margin:0 auto; z-index:1 }
      #float-shell { position:fixed; z-index:45; right:100px; bottom:20px }
      [data-floating-chat-surface] { border-radius:18px; overflow:hidden; background:white; color:#15171b }
      [data-floating-chat-surface] header { padding:14px }
      [data-floating-chat-surface] .ComposerLayoutBody_fixture { margin:0; width:410px }
      webview { display:block; width:100%; height:100% }
    </style>
    <div data-app-shell-workspace>
      <div data-app-shell-surface-backing></div>
      <header data-app-shell-titlebar><div data-app-shell-main-titlebar>聊天标题</div></header>
      <div id="thread-page"><div data-codex-history-swipe-page data-app-shell-main-surface><section class="thread-scroll-container">
        <div id="transcript"><div data-thread-user-message-navigation-content>测试会话</div></div>
        <div id="footer-paint"><div data-thread-scroll-footer><div data-thread-composer-backdrop>
          <aside role="status" style="background:rgb(25,25,25)">Windows 设置未完成</aside>
          <div data-composer-placement="thread"><div class="ComposerLayoutBody_fixture">
            <div class="ProseMirror" contenteditable="true"></div>
          </div></div>
        </div></div></div>
      </section></div></div>
    </div>`;
    return true;
  }
  await evaluate(`(${installHostLayout.toString()})()`);
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({
    ...state, focusDefaultsRevision: undefined, ambientGlow: 100, rippleStrength: 'medium', pointerAura: true, targetFps: '180',
  })});`);
  await eventually(() => evaluate(`document.querySelector('[data-prism-windows-thread-footer]')?.id === 'footer-paint'`));
  const hostScrollGeometry = await evaluate(`(() => {
    const scroller = document.querySelector('.thread-scroll-container');
    const transcript = document.querySelector('#transcript');
    const footer = document.querySelector('#footer-paint');
    scroller.scrollTop = 350;
    return {
      scrolled: scroller.scrollTop > 0,
      firstIsTranscript: scroller.firstElementChild === transcript,
      lastIsFooter: scroller.lastElementChild === footer,
      firstBottomError: Math.round(scroller.firstElementChild.getBoundingClientRect().bottom - transcript.getBoundingClientRect().bottom),
    };
  })()`);
  assert.deepEqual(hostScrollGeometry, { scrolled: true, firstIsTranscript: true, lastIsFooter: true, firstBottomError: 0 });
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#thread-page')).backgroundImage.includes('rgb(244, 247, 251)')`), true);
  assert.deepEqual(await evaluate(`Array.from(
    document.querySelectorAll('[data-prism-windows-top-band]'),
    e => e.style.getPropertyValue('--prism-windows-top-height'),
  )`), ['52px', '52px', '44px']);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-app-shell-main-surface]')).backgroundImage.includes('rgb(244, 247, 251)')`), true);
  const footerPaint = `getComputedStyle(document.querySelector('#footer-paint')).backgroundImage`;
  assert.equal(await evaluate(footerPaint), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint')).backgroundColor`), 'rgba(0, 0, 0, 0)');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint'), '::before').backgroundImage`), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint'), '::after').backgroundColor`), 'rgba(0, 0, 0, 0)');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('aside[role="status"]')).backgroundColor`), 'rgb(25, 25, 25)');
  assert.equal(await evaluate(`getComputedStyle(${layer}.firstElementChild).opacity`), '0.35');
  const duringReply = await evaluate(`new Promise(resolve => {
    const scroller = document.querySelector('.thread-scroll-container');
    const transcript = document.querySelector('#transcript');
    scroller.scrollTop = 150;
    const height = scroller.scrollHeight;
    transcript.insertAdjacentHTML('beforeend', '<p style="height:1800px">新回复</p>');
    requestAnimationFrame(() => requestAnimationFrame(() => resolve({
      position: scroller.scrollTop,
      grew: scroller.scrollHeight > height,
      mask: getComputedStyle(transcript).maskImage,
      inlineStyle: transcript.getAttribute('style'),
    })));
  })`);
  assert.deepEqual(duringReply, { position: 150, grew: true, mask: 'none', inlineStyle: null });
  await evaluate(`document.documentElement.classList.add('dark'); true;`);
  await eventually(() => evaluate(`getComputedStyle(${layer}).backgroundColor === 'rgb(14, 14, 17)'`));
  assert.equal(await evaluate(footerPaint), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint')).backgroundColor`), 'rgba(0, 0, 0, 0)');
  await evaluate(`document.documentElement.classList.remove('dark'); true;`);
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({ ...state, theme: 'host' })});`);
  await eventually(() => evaluate(`!document.querySelector('[data-prism-windows-top-band],[data-prism-windows-thread-footer]')`));
  assert.equal(await evaluate(footerPaint), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-app-shell-main-surface]')).backgroundImage`), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint'), '::after').backgroundColor`), 'rgb(255, 255, 255)');

  function openFloatingChat() {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="float-shell"><div data-floating-chat-surface data-floating-chat-dock-position="bottom-right">
      <header>新聊天</header>
      <div data-composer-placement="floating"><div class="ComposerLayoutBody_fixture"
        data-composer-layout="multiline" data-composer-surface-variant="default">
        <div data-composer-body><div class="ProseMirror" contenteditable="true"></div></div>
      </div></div></div></div>
      <div id="tavern-container" style="position:fixed;inset:52px 0 0 190px;z-index:20;background:#eee">
        <webview title="打开酒馆"></webview>
      </div>`);
    return true;
  }
  await evaluate(`(${openFloatingChat.toString()})()`);
  await eventually(() => evaluate(`${rim}?.parentElement.matches('[data-floating-chat-surface] [data-composer-layout]')`));
  await eventually(() => evaluate(`(() => {
    const pet = document.querySelector('[data-prism-native-pets]');
    const float = document.querySelector('[data-floating-chat-surface]').getBoundingClientRect();
    return !pet.hidden && Math.abs(pet.getBoundingClientRect().bottom - float.top + 2) <= 1;
  })()`));
  // The actor can settle a frame after the stage moves to the floating composer.
  await eventually(() => evaluate(`(() => {
    const r = ${actor}.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.hasAttribute('data-prism-native-pets');
  })()`));
  await evaluate(`document.querySelector('#float-shell').remove(); true;`);
  await eventually(() => evaluate(`document.querySelector('[data-prism-native-pets]').style.zIndex === ''`));
  await evaluate(`PrismWindowsBundle.mount().dispose(); true;`);
  assert.deepEqual(await evaluate(counts), [0, 0, 0]);

  // Home paints the rounded input on the body. Threads and joined cards paint it on the root.
  await evaluate(`document.body.replaceChildren(savedComposer);
    savedComposer.dataset.composerPlacement = 'home';
    savedComposer.innerHTML = \`
      <div data-composer-layout="multiline" data-composer-surface-variant="default"
           data-composer-radius-variant="default" style="position:relative;width:736px">
        <div data-composer-body data-composer-layout="multiline"
             style="position:relative;border-radius:22px;height:98px">
          <div class="ProseMirror" contenteditable="true"></div>
        </div>
      </div>\`;
    globalThis.surface = savedComposer.firstElementChild;
    globalThis.inputBody = surface.firstElementChild;
    PrismWindowsBundle.mount(); true;`);
  async function checkRim(target, radius) {
    await eventually(() => evaluate(`${rim}?.parentElement === ${target}`));
    assert.equal(await evaluate(`getComputedStyle(${rim}).pointerEvents`), 'none');
    assert.equal(await evaluate(`getComputedStyle(${rim}).borderRadius`), radius);
    assert.deepEqual(await evaluate(`${rim}.getBoundingClientRect().toJSON()`),
      await evaluate(`${target}.getBoundingClientRect().toJSON()`));
  }
  await checkRim('inputBody', '22px');
  await evaluate(`savedComposer.removeAttribute('data-codex-composer-root');
    savedComposer.setAttribute('data-chatgpt-composer', '');
    inputBody.dataset.composerLayout = 'single-line';
    inputBody.style.height = '44px'; inputBody.style.borderRadius = '999px'; true;`);
  await checkRim('inputBody', '999px');
  await evaluate(`inputBody.dataset.composerLayout = 'multiline';
    inputBody.style.height = '118px'; inputBody.style.borderRadius = '20px'; true;`);
  await checkRim('inputBody', '20px');
  await evaluate(`surface.dataset.composerRadiusVariant = 'joined';
    surface.style.borderRadius = '0 0 18px 18px'; inputBody.style.borderRadius = '0'; true;`);
  await checkRim('surface', '0px 0px 18px 18px');
  await evaluate(`surface.dataset.composerRadiusVariant = 'default';
    surface.style.borderRadius = '0'; inputBody.style.borderRadius = '22px'; true;`);
  await checkRim('inputBody', '22px');
  await evaluate(`savedComposer.dataset.composerPlacement = 'thread';
    surface.style.borderRadius = '22px'; inputBody.style.borderRadius = '0';
    delete inputBody.dataset.composerLayout; true;`);
  await checkRim('surface', '22px');
  await evaluate(`PrismWindowsBundle.mount().dispose(); true;`);
});

test('composer light reaches the pet stage and prism bubbles preserve native text and layout', async t => {
  const root = await mkdtemp(join(PRISM_TEST_TMP, 'prism-windows-accents-'));
  const html = join(root, 'accents.html');
  await writeFile(html, fixture);
  const { send, evaluate } = await openRenderer(t, root, pathToFileURL(html).href);
  const state = { ...settings.windowsDefaults, roster: 'r:c1', ambientGlow: 100 };
  const bundle = await readFile(PRISM_RENDERER_BUNDLE, 'utf8');
  const refresh = patch => evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({ ...state, ...patch })})`);
  const move = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await evaluate(`document.querySelector('#content').innerHTML = \`
    <div data-user-message-bubble data-user-message-has-prompt id="prompt"
      style="position:relative;overflow:hidden;border-radius:22px;padding:10px 16px;width:fit-content;margin:auto">
      <a href="#example">查看这段代码</a>
    </div>
    <div data-user-message-bubble id="attachment">附件</div>
    <div data-markdown-text-style="assistant-message" id="reply">回复</div>\`;
    globalThis.bubble = document.querySelector('#prompt'); true;`);
  const geometry = 'bubble.getBoundingClientRect().toJSON()';
  const original = await evaluate(geometry);
  await evaluate(`${bundle}\nPrismWindowsBundle.mount().refresh(${JSON.stringify(state)})`);
  const heartbeat = setInterval(() => void evaluate('globalThis.__prismChatGptWindows?.refresh(null)').catch(() => {}), 750);
  t.after(() => clearInterval(heartbeat));
  const actor = `document.querySelector('[data-prism-native-pets]')?.shadowRoot.querySelector('.ag-v2-mascot-actor')`;
  await eventually(() => evaluate(`${actor}?.getBoundingClientRect().width > 0`));
  await evaluate(`Promise.all(${actor}.getAnimations().map(animation => animation.finished)).then(() => true)`);
  // Track only the rig's source-atop light pass. Comparing whole frames
  // would also count a blink or idle animation as a successful reflection.
  function traceLight(actor) {
    const ctx = actor.querySelector('canvas').getContext('2d');
    const { clearRect, createRadialGradient } = ctx;
    globalThis.lit = false;
    ctx.clearRect = function (...args) { globalThis.lit = false; return clearRect.apply(this, args); };
    ctx.createRadialGradient = function (...args) {
      if (this.globalCompositeOperation === 'source-atop') globalThis.lit = true;
      return createRadialGradient.apply(this, args);
    };
    return true;
  }
  await evaluate(`(${traceLight})(${actor})`);
  const pet = await evaluate(`${actor}.getBoundingClientRect().toJSON()`);
  const card = await evaluate(`document.querySelector('[data-composer-layout]').getBoundingClientRect().toJSON()`);
  await move(pet.left + pet.width / 2, card.top + 16);
  await eventually(() => evaluate('lit'));
  await move(pet.left > card.left + card.width / 2 ? card.left + 12 : card.right - 12, card.top + 16);
  await eventually(() => evaluate('!lit'));
  await move(pet.left + pet.width / 2, card.top + 16);
  await eventually(() => evaluate('lit'));
  await move(original.left + original.width / 2, original.top + original.height / 2);
  await eventually(() => evaluate(`!lit && getComputedStyle(bubble, '::before').opacity === '1'`));
  assert.equal(await evaluate(`getComputedStyle(bubble, '::after').pointerEvents`), 'none');
  assert.equal(await evaluate(`document.elementFromPoint(${original.left + original.width / 2},
    ${original.top + original.height / 2}) === bubble.querySelector('a')`), true);
  assert.deepEqual(await evaluate(geometry), original);
  assert.equal(await evaluate(`['#attachment', '#reply'].every(s => getComputedStyle(document.querySelector(s)).backgroundImage === 'none')`), true);
  assert.equal(await evaluate(`(() => {
    const range = document.createRange();
    range.selectNodeContents(bubble);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    return getSelection().toString().trim();
  })()`), '查看这段代码');
  const rim = `getComputedStyle(bubble, '::before').backgroundImage`;
  const darkRim = await evaluate(rim);
  assert.match(darkRim, /linear-gradient/);
  await refresh({ accentTone: 'iris', reducedMotion: true });
  await eventually(() => evaluate(`getComputedStyle(bubble, '::before').transitionDuration === '0s'`));
  assert.notEqual(await evaluate(rim), darkRim);
  await evaluate(`document.documentElement.className = 'light'; true`);
  await eventually(() => evaluate(`getComputedStyle(bubble).backgroundColor === 'rgb(250, 251, 253)'`));
  assert.match(await evaluate('getComputedStyle(bubble).backgroundImage'), /rgba\(0, 0, 0, 0\)/);
  for (const patch of [{ theme: 'host' }, { ambientGlow: 0 }, { backgroundRipples: false }]) {
    await refresh(patch);
    await eventually(() => evaluate(`getComputedStyle(bubble).backgroundImage === 'none'`));
    await refresh({});
    await eventually(() => evaluate(`getComputedStyle(bubble).backgroundImage !== 'none'`));
  }
  await evaluate('PrismWindowsBundle.mount().dispose(); true');
  assert.equal(await evaluate(`getComputedStyle(bubble).backgroundImage`), 'none');
  assert.deepEqual(await evaluate(geometry), original);
});

function runTavernHost(initial, edition) {
  const frame = document.querySelector('iframe');
  const key = 'prism-fixture-' + edition;
  let state = JSON.parse(sessionStorage.getItem(key)) ?? initial;
  let pendingSave, holdNextSave, failNextSave;
  const appearanceRequests = [];
  const post = message => frame.contentWindow.postMessage({ jsonrpc: '2.0', ...message }, location.origin);
  window.fixture = {
    theme: () => state.theme,
    appearanceRequests: () => appearanceRequests,
    preference: name => state[name],
    changeHostTheme: theme => post({ method: 'ui/notifications/host-context-changed', params: { theme } }),
    resize: (width, height, displayMode) => {
      frame.style.width = width + 'px';
      frame.style.height = height + 'px';
      post({ method: 'ui/notifications/host-context-changed', params: { displayMode } });
    },
    holdSave: () => { holdNextSave = true; },
    saveIsHeld: () => Boolean(pendingSave),
    releaseSave: () => {
      const save = pendingSave;
      pendingSave = null;
      save();
    },
    failSave: () => { failNextSave = true; },
  };
  const snapshot = () => ({ content: [], structuredContent: { state } });
  window.addEventListener('message', ({ source, data: request }) => {
    if (source !== frame.contentWindow || request?.id == null) return;
    const reply = result => post({ id: request.id, result });
    switch (request.method) {
      case 'ui/initialize':
        window.fixture.appVersion = request.params.appInfo.version;
        reply({
          protocolVersion: request.params.protocolVersion,
          hostInfo: { name: 'Tavern fixture', version: '1' },
          hostCapabilities: { serverTools: {} },
          hostContext: { displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'] },
        });
        break;
      case 'tools/call': {
        if (request.params.name !== 'save_prism_preferences') {
          reply(snapshot());
          break;
        }
        if (failNextSave) {
          failNextSave = false;
          reply({ content: [], isError: true });
          break;
        }
        const save = () => {
          const { syncHostAppearance, ...preferences } = request.params.arguments;
          state = { ...state, ...preferences };
          sessionStorage.setItem(key, JSON.stringify(state));
          const result = snapshot();
          if (syncHostAppearance) {
            appearanceRequests.push(preferences.theme);
            if (preferences.theme !== 'auto') result.structuredContent.hostAppearance = 'applied';
          }
          reply(result);
        };
        if (holdNextSave) {
          holdNextSave = false;
          pendingSave = save;
        } else save();
        break;
      }
      default:
        reply({});
    }
  });
  frame.src = '/tavern?edition=' + edition;
}

test('packaged Windows Tavern follows the host scheme while saving independent chat palettes',
  { timeout: 45000, skip: !PRISM_WINDOWS_PLUGIN }, async t => {
    assert.ok(PRISM_CHROME && PRISM_TEST_TMP && PRISM_LEGACY_TAVERN,
      'Set PRISM_CHROME, PRISM_TEST_TMP, and PRISM_LEGACY_TAVERN for the Tavern test.');
    const [windowsHtml, legacyHtml] = await Promise.all([
      readFile(join(PRISM_WINDOWS_PLUGIN, 'dist', 'tavern.html'), 'utf8'),
      readFile(PRISM_LEGACY_TAVERN, 'utf8'),
    ]);
    const server = createServer((request, response) => {
      const url = new URL(request.url, 'http://localhost');
      const windows = url.searchParams.get('edition') === 'windows';
      const edition = windows ? 'windows' : 'legacy';
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(url.pathname === '/tavern' ? windows ? windowsHtml : legacyHtml :
        `<!doctype html><style>body{margin:0}iframe{border:0;width:420px;height:480px}</style>
          <iframe></iframe><script>(${runTavernHost})(${JSON.stringify(windows ? settings.windowsDefaults : settings.defaults)},'${edition}')</script>`);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => {
      server.close();
      server.closeAllConnections();
    });
    const url = 'http://127.0.0.1:' + server.address().port;
    const windowsPage = url + '/?edition=windows';
    const root = await mkdtemp(join(PRISM_TEST_TMP, 'prism-tavern-ui-'));
    const { send, evaluate } = await openRenderer(t, root, windowsPage);
    const inTavern = fn => evaluate(`(${fn})(document.querySelector('iframe')?.contentDocument)`);
    const media = (scheme, motion = 'no-preference') => send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: motion },
    ] });
    const isTheme = theme => evaluate(`document.querySelector('iframe')?.contentDocument?.documentElement.dataset.theme === '${theme}'`);
    const click = selector => evaluate(`
      document.querySelector('iframe').contentDocument.querySelector(${JSON.stringify(selector)}).click();
      true;
    `);
    const select = (name, value) => click(`input[name="${name}"][value="${value}"]`);
    const choose = theme => select('theme', theme);
    const saved = (name, value) => eventually(() => evaluate(`fixture.preference('${name}') === ${JSON.stringify(value)}`));
    const hint = id => evaluate(`document.querySelector('iframe').contentDocument.getElementById('${id}').textContent`);
    const disabled = selector => evaluate(`document.querySelector('iframe').contentDocument.querySelector(${JSON.stringify(selector)}).matches(':disabled')`);
    const resize = async (width, height, mode) => {
      await evaluate(`fixture.resize(${width}, ${height}, '${mode}'); true;`);
      await eventually(() => evaluate(`document.querySelector('iframe').contentWindow.innerWidth === ${width} &&
        document.querySelector('iframe').contentWindow.innerHeight === ${height}`));
    };
    const screenshot = async name => {
      if (!PRISM_RENDERER_EVIDENCE) return;
      const clip = await evaluate(`(() => {
        const bounds = document.querySelector('iframe').getBoundingClientRect();
        return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, scale: 1 };
      })()`);
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip });
      await writeFile(join(PRISM_RENDERER_EVIDENCE, name + '.png'), Buffer.from(data, 'base64'));
    };
    await media('dark');
    await eventually(() => inTavern(d => d?.querySelector('input[name=theme]:enabled')?.checked));
    const manifest = JSON.parse(await readFile(join(PRISM_WINDOWS_PLUGIN, 'plugin.json'), 'utf8'));
    assert.equal(await evaluate('fixture.appVersion'), manifest.version);
    await eventually(() => isTheme('obsidian'));
    await click('#tab-settings');
    assert.match(await hint('theme-application'), /按 ChatGPT 的明暗外观适配/);
    await media('light');
    await eventually(() => isTheme('crystal'));
    assert.doesNotMatch(await hint('dark-aura-style-description'), /宿主报告/);

    const appearance = () => inTavern(d => {
      const style = d.defaultView.getComputedStyle.bind(d.defaultView);
      return {
        base: style(d.documentElement).backgroundColor,
        aura: style(d.body, '::before').backgroundImage,
        card: style(d.querySelector('.settings-card')).backgroundColor,
        track: style(d.querySelector('.setting-segments')).backgroundColor,
        radii: ['.settings-card', '.scene-preset-btn', '.setting-segments', '.setting-segments span', '.view-tabs', '.view-tabs [role=tab]']
          .map(selector => style(d.querySelector(selector)).borderRadius),
        stageRadii: ['[data-ag-stage-frame]', '[data-ag-stage-slot]'].map(selector => style(d.querySelector(selector)).borderRadius),
      };
    });

    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 852, mobile: false, deviceScaleFactor: 1 });
    for (const [scheme, mediaScheme, panelTheme, card, track] of [
      ['light', 'dark', 'crystal', 'rgb(255, 255, 255)', 'rgb(241, 241, 243)'],
      ['dark', 'light', 'obsidian', 'rgb(19, 20, 24)', 'rgb(13, 14, 18)'],
    ]) {
      await media(mediaScheme);
      await evaluate(`fixture.changeHostTheme('${scheme}'); true;`);
      await eventually(() => isTheme(panelTheme));
      const initial = await appearance();
      assert.equal(initial.card, card);
      assert.equal(initial.track, track);
      assert.deepEqual(initial.radii, ['14px', '12px', '10px', '7px', '10px', '7px']);
      assert.deepEqual(initial.stageRadii, ['12px', '10px']);
      for (const theme of ['obsidian', 'warm', 'crystal', 'alabaster', 'host', 'auto']) {
        await choose(theme);
        await saved('theme', theme);
        assert.equal(await inTavern(d => d.querySelector('input[name=theme]:checked').value), theme);
        assert.deepEqual(await appearance(), initial);
      }
      assert.match(await hint('theme-application'), scheme === 'light' ? /按宿主报告的浅色/ : /按宿主报告的深色/);
      await choose('crystal');
      await saved('theme', 'crystal');
      assert.match(await hint('theme-application'), scheme === 'light' ? /浅色版本/ : /深色版本/);
      await resize(1388, 762, 'fullscreen');
      assert.equal(await isTheme(panelTheme), true);
      await screenshot(`tavern-${scheme}-1388`);
    }
    const previousRequests = await evaluate('fixture.appearanceRequests().length');
    await choose('crystal');
    await eventually(() => evaluate(`fixture.appearanceRequests().length === ${previousRequests + 1}`));
    assert.equal(await evaluate('fixture.appearanceRequests().at(-1)'), 'crystal');
    assert.match(await hint('preference-status'), /已保存并应用 ChatGPT 外观/);

    for (const [width, height, mode] of [[1100, 762, 'fullscreen'], [420, 480, 'inline'], [350, 480, 'inline']]) {
      await resize(width, height, mode);
      const layout = await inTavern(d => {
        const group = d.querySelector('#theme-title').closest('[role="radiogroup"]');
        const rows = Array.from(group.querySelectorAll('.setting-segments'), row =>
          Array.from(row.querySelectorAll('input'), input => input.value));
        const spectrum = d.querySelector('.spectrum-segments span');
        return {
          rows,
          groups: group.querySelectorAll('[role="radiogroup"]').length,
          label: d.getElementById(group.getAttribute('aria-labelledby')).textContent,
          dot: d.defaultView.getComputedStyle(spectrum, '::before').width,
          overflow: d.documentElement.scrollWidth > d.defaultView.innerWidth,
        };
      });
      assert.deepEqual(layout, {
        rows: [['auto', 'host', 'obsidian', 'warm', 'crystal', 'alabaster']], groups: 0,
        label: '主题配色', dot: '8px', overflow: false,
      });
      if (width === 420) await screenshot('tavern-dark-420');
    }
    await choose('warm');
    await saved('theme', 'warm');
    await inTavern(d => { d.querySelector('input[name=theme]:checked').focus(); return true; });
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await saved('theme', 'crystal');
    assert.deepEqual(await inTavern(d => Array.from(d.querySelectorAll('input[name=theme]:checked'), input => input.value)), ['crystal']);
    assert.equal(await inTavern(d => d.activeElement.value), 'crystal');

    await click('#chat-background');
    await saved('backgroundRipples', false);
    assert.equal(await inTavern(d => Array.from(d.querySelectorAll('[data-background-controls] input')).every(input => input.matches(':disabled'))), true);
    await select('ambientGlow', 0);
    assert.equal(await evaluate(`fixture.preference('ambientGlow')`), 35);
    assert.match(await hint('theme-application'), /配色和光谱仍可预设/);
    assert.equal(await disabled('input[name=theme]:checked'), false);
    await click('#chat-background');
    await saved('backgroundRipples', true);
    await select('ambientGlow', 0);
    await saved('ambientGlow', 0);
    assert.match(await hint('dark-aura-style-description'), /氛围光已关闭，可预设/);
    assert.match(await hint('dark-glow-description'), /氛围光已关闭，可预设/);
    await select('darkAuraStyle', 'neon');
    await saved('darkAuraStyle', 'neon');
    await select('darkGlowRange', 'wide');
    await saved('darkGlowRange', 'wide');
    await select('ambientGlow', 100);
    await saved('ambientGlow', 100);
    await evaluate(`fixture.changeHostTheme('light'); true;`);
    await eventually(() => isTheme('crystal'));
    assert.match(await hint('dark-aura-style-description'), /宿主报告为浅色，可预设/);
    assert.equal(await inTavern(d => {
      const control = d.querySelector('input[name=darkAuraStyle]:checked');
      const group = control.closest('.settings-row');
      return control.value === 'neon' && !control.matches(':disabled') && !group.hasAttribute('aria-disabled') &&
        d.defaultView.getComputedStyle(group).opacity === '1';
    }), true);
    await evaluate(`fixture.changeHostTheme('dark'); true;`);
    await eventually(() => isTheme('obsidian'));
    await select('accentTone', 'cobalt');
    await saved('accentTone', 'cobalt');
    assert.match(await hint('dark-aura-style-description'), /切回「随主题」/);
    assert.doesNotMatch(await hint('dark-glow-description'), /可预设/);
    assert.equal(await disabled('input[name=darkGlowRange]:checked'), false);

    await select('rippleTrigger', 'typing');
    await saved('rippleTrigger', 'typing');
    assert.match(await hint('pointer-aura-description'), /波纹仅由打字触发，可预设/);
    await click('#pointer-aura');
    await saved('pointerAura', true);
    await select('rippleTrigger', 'both');
    await saved('rippleTrigger', 'both');
    await select('rippleStrength', 'off');
    await saved('rippleStrength', 'off');
    assert.match(await hint('pointer-aura-description'), /波纹强度已关闭，可预设/);
    await select('rippleStrength', 'subtle');
    await saved('rippleStrength', 'subtle');
    await media('dark', 'reduce');
    await eventually(async () => /系统正在减弱动画，可预设/.test(await hint('pointer-aura-description')));
    assert.equal(await disabled('#ignore-reduced-motion'), false);
    await click('#ignore-reduced-motion');
    await saved('ignoreReducedMotion', true);
    assert.doesNotMatch(await hint('pointer-aura-description'), /可预设/);
    await click('#motion');
    await saved('reducedMotion', true);
    assert.equal(await disabled('input[name=targetFps]:checked'), true);
    assert.equal(await disabled('#ignore-reduced-motion'), true);
    assert.match(await hint('pointer-aura-description'), /已开启减少动态效果，可预设/);
    assert.equal(await disabled('#pointer-aura'), false);
    await click('#motion');
    await saved('reducedMotion', false);

    await evaluate('fixture.holdSave(); true;');
    await choose('warm');
    await eventually(() => evaluate('fixture.saveIsHeld()'));
    await choose('obsidian');
    await choose('alabaster');
    await evaluate('fixture.releaseSave(); true;');
    await eventually(() => evaluate(`fixture.theme() === 'alabaster'`));
    await evaluate('fixture.failSave(); true;');
    await choose('warm');
    await eventually(() => inTavern(d => d.querySelector('input[name=theme]:checked').value === 'alabaster'));
    assert.equal(await isTheme('obsidian'), true);

    await send('Page.navigate', { url: windowsPage });
    await eventually(() => inTavern(d => d?.querySelector('input[name=theme]:checked:enabled')?.value === 'alabaster'));
    assert.equal(await isTheme('obsidian'), true);
    await send('Page.navigate', { url: url + '/?edition=legacy' });
    await eventually(() => inTavern(d => d?.querySelector('#theme:enabled')?.value === 'auto'));
    assert.equal(await inTavern(d => d.querySelector('#start, #enabled') === null), true);
    await inTavern(d => {
      const theme = d.querySelector('#theme');
      theme.value = 'warm';
      theme.dispatchEvent(new d.defaultView.Event('change', { bubbles: true }));
      return true;
    });
    await eventually(() => evaluate(`fixture.theme() === 'warm'`));
    assert.equal(await isTheme('warm'), true);
  });
