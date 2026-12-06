import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';

const { PRISM_CHROME, PRISM_RENDERER_BUNDLE, PRISM_TEST_TMP, PRISM_RENDERER_EVIDENCE } = process.env;
const fixture = `<!doctype html><html class="dark"><meta charset="utf-8"><style>
  html,body { margin:0; height:100%; color:#ebf0f6; background:#191c24; font:16px system-ui }
  #shell { display:grid; grid-template-columns:190px minmax(0,1fr); grid-template-rows:minmax(0,1fr); height:100% }
  aside { padding:20px; background:#11141a }
  main { display:flex; flex-direction:column; align-items:center; height:100%; min-height:0; background:#191c24 }
  #content { flex:1; min-height:0; width:min(100%,760px); overflow:auto; align-content:center; text-align:center }
  #content:has(article) { align-content:start }
  article { min-height:1100px; padding:30px }
  .ComposerLayoutBody_fixture { padding:16px; box-sizing:border-box; background:#353945;
    width:620px; border-radius:18px; margin-bottom:75px; border:1px solid #616577 }
  .ProseMirror { min-height:25px; outline-offset:5px }
</style><div id="shell"><aside>示例工作区</aside><main><div id="content"><h1>今天一起做什么？</h1></div>
<div data-composer-placement="center" id="composer"><section class="ComposerLayoutBody_fixture">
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

test('isolated renderer paints behind native content and cleans up on each mount', { timeout: 35000 }, async t => {
  assert.ok(PRISM_CHROME && PRISM_RENDERER_BUNDLE && PRISM_TEST_TMP,
    'Set PRISM_CHROME, PRISM_RENDERER_BUNDLE, and PRISM_TEST_TMP for the isolated test.');
  const root = await mkdtemp(join(PRISM_TEST_TMP, 'prism-windows-ui-'));
  const html = join(root, 'fixture.html');
  const profile = join(root, 'chrome');
  const url = pathToFileURL(html).href;
  await writeFile(html, fixture);
  const child = spawn(PRISM_CHROME, ['--headless=new', '--disable-background-networking', '--no-first-run',
    '--disable-extensions', '--window-size=1160,820', '--remote-debugging-port=0', `--user-data-dir=${profile}`, url],
  { stdio: 'ignore', windowsHide: true });
  const closed = once(child, 'exit');
  let socket, heartbeat;
  t.after(async () => {
    clearInterval(heartbeat);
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
  async function screenshot(name, clip) {
    const reply = await send('Page.captureScreenshot', { format: 'png', ...(clip && { clip }) });
    const image = Buffer.from(reply.data, 'base64');
    if (PRISM_RENDERER_EVIDENCE && name) await writeFile(join(PRISM_RENDERER_EVIDENCE, name + '.png'), image);
    return createHash('sha256').update(image).digest('hex');
  }
  async function mouse(x, y, type, buttons) {
    return send('Input.dispatchMouseEvent', { x, y, type, buttons, button: 'left', clickCount: 1 });
  }

  await send('Runtime.enable');
  await eventually(() => evaluate('!!document.querySelector("main")'));
  const bundle = await readFile(PRISM_RENDERER_BUNDLE, 'utf8');
  const counts = `Array.from(['[data-prism-windows-ripples]', '[data-prism-native-pets]', '[data-prism-windows-background]'], s => document.querySelectorAll(s).length)`;
  const card = `document.querySelector('.ComposerLayoutBody_fixture').getBoundingClientRect().toJSON()`;
  const original = await evaluate(card);
  await screenshot('fixture-before');
  await evaluate(`${bundle}\nPrismWindowsBundle.mount(); PrismWindowsBundle.mount(); true;`);
  heartbeat = setInterval(() => {
    void evaluate('globalThis.__prismChatGptWindows?.refresh(null)').catch(() => {});
  }, 750);
  await eventually(() => evaluate(`${counts}.every(count => count === 1)`));
  assert.deepEqual(await evaluate(card), original);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-prism-windows-ripples]')).pointerEvents`), 'none');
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
    ['dark', 'host', 'rgba(0, 0, 0, 0)'],
    ['light', 'auto', 'rgb(244, 247, 251)'], ['light', 'alabaster', 'rgb(246, 244, 238)'],
    ['light', 'warm', 'rgb(248, 240, 232)'], ['light', 'obsidian', 'rgb(244, 243, 247)'],
    ['light', 'host', 'rgba(0, 0, 0, 0)'],
  ];
  for (const [scheme, theme, base] of paints) {
    await evaluate(`globalThis.prismPreviousCanvas = ${glyphCanvas};
      globalThis.prismPreviousHorizonDraws = prismHorizonDraws;
      document.documentElement.classList.toggle('dark', '${scheme}' === 'dark');
      document.documentElement.dataset.theme = '${scheme}';
      PrismWindowsBundle.mount().refresh(${JSON.stringify({ ...state, theme, desktopPets: false })});`);
    await eventually(() => evaluate(`getComputedStyle(${layer}).backgroundColor === '${base}' &&
      ${glyphCanvas} !== globalThis.prismPreviousCanvas`));
    assert.equal(await evaluate(`${horizon} === prismTestHorizon &&
      (!prismHorizonGl || (!prismHorizonGl.isContextLost() && prismHorizonDraws > prismPreviousHorizonDraws))`), true);
    assert.deepEqual(await evaluate(card), original);
  }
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

  const typingArea = { x: original.x + 4, y: original.y - 76, width: 235, height: 70, scale: 1 };
  await paintBackground({ ambientGlow: 0, rippleStrength: 'subtle', rippleTrigger: 'typing' });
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

  await paintBackground({ rippleStrength: 'off' });
  await paintBackground({ rippleStrength: 'full', rippleTrigger: 'typing' });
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
  const reducedPixels = await screenshot(null, area);
  await clickBackground();
  await wait(120);
  assert.equal(await screenshot(null, area), reducedPixels);
  await paintBackground({ rippleStrength: 'full', ignoreReducedMotion: true });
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
  await evaluate(`document.querySelector('main').append(savedComposer); true;`);
  await eventually(() => evaluate(`!document.querySelector('[data-prism-native-pets]').hidden`));
  await evaluate(`Object.defineProperty(document, 'hidden', { configurable:true, value:true }); document.dispatchEvent(new Event('visibilitychange')); true;`);
  assert.equal(await evaluate(`document.querySelector('[data-prism-native-pets]').hidden`), true);
  await evaluate(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); true;`);
  await eventually(() => evaluate(`!document.querySelector('[data-prism-native-pets]').hidden`));
  for (let i = 0; i < 3; i++) {
    await evaluate(`PrismWindowsBundle.mount().dispose(); true;`);
    assert.deepEqual(await evaluate(counts), [0, 0, 0]);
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
      .thread-scroll-container { height:calc(100% - 52px); margin-top:52px; overflow:auto }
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
      <header data-app-shell-titlebar><div data-app-shell-main-titlebar>聊天标题</div></header>
      <div id="thread-page"><section class="thread-scroll-container">
        <div id="transcript"><div data-thread-user-message-navigation-content>测试会话</div></div>
        <div id="footer-paint"><div data-thread-scroll-footer><div data-thread-composer-backdrop>
          <div data-composer-placement="thread"><div class="ComposerLayoutBody_fixture">
            <div class="ProseMirror" contenteditable="true"></div>
          </div></div>
        </div></div></div>
      </section></div>
    </div>`;
    return true;
  }
  await evaluate(`(${installHostLayout.toString()})()`);
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({
    ...state, focusDefaultsRevision: undefined, ambientGlow: 100, rippleStrength: 'medium', pointerAura: true, targetFps: '180',
  })});`);
  await eventually(() => evaluate(`document.querySelector('[data-prism-windows-thread-footer]')?.id === 'footer-paint'`));
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#thread-page')).backgroundImage.includes('rgb(244, 247, 251)')`), true);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint'), '::before').backgroundImage`), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint'), '::after').backgroundColor`), 'rgba(0, 0, 0, 0)');
  assert.equal(await evaluate(`getComputedStyle(${layer}.firstElementChild).opacity`), '0.35');
  const fade = `document.querySelector('#transcript').style.getPropertyValue('--prism-windows-fade-start')`;
  const beforeScroll = await evaluate(fade);
  await evaluate(`document.querySelector('.thread-scroll-container').scrollTop = 150; true;`);
  await eventually(() => evaluate(`${fade} !== ${JSON.stringify(beforeScroll)}`));
  await evaluate(`PrismWindowsBundle.mount().refresh(${JSON.stringify({ ...state, theme: 'host' })});`);
  await eventually(() => evaluate(`!document.querySelector('[data-prism-windows-top-band],[data-prism-windows-thread-footer],[data-prism-windows-transcript]')`));
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#footer-paint'), '::after').backgroundColor`), 'rgb(255, 255, 255)');

  function openFloatingChat() {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="float-shell"><div data-floating-chat-surface data-floating-chat-dock-position="bottom-right">
      <header>新聊天</header>
      <div data-composer-placement="floating"><div class="ComposerLayoutBody_fixture">
        <div class="ProseMirror" contenteditable="true"></div>
      </div></div></div></div>
      <div id="tavern-container" style="position:fixed;inset:52px 0 0 190px;z-index:20;background:#eee">
        <webview title="打开酒馆"></webview>
      </div>`);
    return true;
  }
  await evaluate(`(${openFloatingChat.toString()})()`);
  await eventually(() => evaluate(`(() => {
    const pet = document.querySelector('[data-prism-native-pets]');
    const float = document.querySelector('[data-floating-chat-surface]').getBoundingClientRect();
    return !pet.hidden && Math.abs(pet.getBoundingClientRect().bottom - float.top + 2) <= 1;
  })()`));
  assert.equal(await evaluate(`(() => {
    const r = ${actor}.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.hasAttribute('data-prism-native-pets');
  })()`), true);
  await evaluate(`document.querySelector('#float-shell').remove(); true;`);
  await eventually(() => evaluate(`document.querySelector('[data-prism-native-pets]').style.zIndex === ''`));
  await evaluate(`PrismWindowsBundle.mount().dispose(); true;`);
  assert.deepEqual(await evaluate(counts), [0, 0, 0]);
});
