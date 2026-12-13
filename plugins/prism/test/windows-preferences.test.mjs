import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const plugin = process.env.PRISM_WINDOWS_PLUGIN;
const scratch = process.env.PRISM_TEST_TMP;

async function isolatedBundle(directory, root) {
  const bundle = await realpath(directory);
  const location = relative(await realpath(root), bundle);
  assert.ok(location && !isAbsolute(location) && location.split(sep)[0] !== '..',
    'Use a Windows test bundle inside PRISM_TEST_TMP.');
  const parts = bundle.toLowerCase().split(sep);
  assert.ok(!parts.some((part, index) => part === 'plugins' && parts[index + 1] === 'cache'),
    'Use an unpacked Windows test bundle outside the Codex plugin cache.');
  return bundle;
}

test('Windows regression fixture rejects a Codex cache before starting MCP', { skip: !scratch }, async t => {
  const local = await mkdtemp(join(scratch, 'prism-windows-cache-'));
  t.after(() => rm(local, { recursive: true, force: true }));
  const cache = join(local, '.codex', 'plugins', 'cache', 'prism-windows-preview', 'prism', '0.2.0-preview.12');
  const unpacked = join(local, 'unpacked');
  await mkdir(cache, { recursive: true });
  await mkdir(unpacked);
  await assert.rejects(isolatedBundle(cache, local), /outside the Codex plugin cache/);
  await assert.rejects(isolatedBundle(local, unpacked), /inside PRISM_TEST_TMP/);
  assert.equal(await isolatedBundle(unpacked, local), await realpath(unpacked));
});

test('Windows Tavern uses one local snapshot for migration and concurrent updates', { skip: !plugin }, async t => {
  assert.ok(scratch, 'Supply PRISM_TEST_TMP for the isolated test profile.');
  const bundle = await isolatedBundle(plugin, scratch);
  const local = await mkdtemp(join(scratch, 'prism-windows-mcp-'));
  const oldDirectory = join(local, 'PrismChatGPT');
  const oldFile = join(oldDirectory, 'preferences.json');
  const currentFile = join(local, 'PrismChatGPTWindows', 'preferences.json');
  const legacy = { version: 1, roster: 'r:c1,k1,w1', theme: 'warm', enabled: false, reducedMotion: true };
  const manifest = JSON.parse(await readFile(join(bundle, 'mcp.json'), 'utf8'));
  const runtime = manifest.mcpServers.prism_windows_preview;
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map(client => client.close()));
    await rm(local, { recursive: true, force: true });
  });
  await mkdir(oldDirectory);
  await writeFile(oldFile, JSON.stringify(legacy));

  async function connect() {
    const client = new Client({ name: 'prism-windows-tests', version: '1.0.0' });
    clients.push(client);
    await client.connect(new StdioClientTransport({
      command: resolve(bundle, runtime.command),
      args: runtime.args.map(arg => arg.replace('${PLUGIN_ROOT}', bundle)),
      cwd: bundle,
      env: { CODEX_HOME: join(local, 'codex'), LOCALAPPDATA: local, PATH: join(process.env.SystemRoot, 'System32') },
    }));
    return client;
  }

  async function call(client, name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    return result.structuredContent;
  }

  const [first, second] = await Promise.all([connect(), connect()]);
  const { version } = JSON.parse(await readFile(join(bundle, 'plugin.json'), 'utf8'));
  assert.equal(JSON.parse(await readFile(join(bundle, '.codex-plugin', 'plugin.json'), 'utf8')).version, version);
  assert.equal(first.getServerVersion().version, version);
  const settings = first.getServerCapabilities().experimental['openai/settings'];
  const [initial, nativeSettings] = await Promise.all([
    call(first, 'read_prism_preferences'), call(second, settings.readTool),
  ]);
  assert.deepEqual(nativeSettings.values, {
    backgroundRipples: true,
    desktopPets: true,
    pointerAura: false,
    reducedMotion: false,
    ignoreReducedMotion: false,
    theme: '随系统',
    ambientGlow: '35%',
    darkAuraStyle: '极夜琉纱',
    darkGlowRange: '标准',
    accentTone: '随主题',
    rippleStrength: '微光',
    rippleTrigger: '点击与打字',
    targetFps: '60',
  });
  assert.deepEqual(nativeSettings.layout[0].items.slice(0, 3), [
    { kind: 'tool', tool: 'enable_prism' },
    { kind: 'tool', tool: 'disable_prism' },
    { kind: 'tool', tool: 'open_prism_tavern' },
  ]);
  const { tools } = await first.listTools();
  const enable = tools.find(tool => tool.name === 'enable_prism');
  assert.equal(enable.title, '启用 Prism（必要时重启 ChatGPT）');
  assert.deepEqual(enable.inputSchema.properties, {});
  assert.deepEqual(enable._meta.ui, { visibility: ['app'] });
  const arbitraryTarget = await first.callTool({ name: enable.name, arguments: { executable: 'other.exe' } });
  assert.equal(arbitraryTarget.isError, true);
  const uninstalled = await first.callTool({ name: enable.name, arguments: {} });
  assert.equal(uninstalled.isError, true);
  assert.deepEqual(uninstalled.structuredContent, { status: 'install-unavailable' });
  const disable = tools.find(tool => tool.name === 'disable_prism');
  assert.equal(disable.title, '关闭 Prism 效果');
  assert.deepEqual(disable.inputSchema.properties, {});
  assert.deepEqual(disable._meta.ui, { visibility: ['app'] });
  const invalidStop = await first.callTool({ name: disable.name, arguments: { executable: 'other.exe' } });
  assert.equal(invalidStop.isError, true);
  const unavailableStop = await first.callTool({ name: disable.name, arguments: {} });
  assert.equal(unavailableStop.isError, true);
  assert.deepEqual(unavailableStop.structuredContent, { status: 'install-unavailable' });
  const nativeUpdate = tools.find(tool => tool.name === settings.updateTool);
  assert.deepEqual(nativeUpdate.outputSchema.required, ['values']);
  const tavern = tools.find(tool => tool.name === 'open_prism_tavern');
  assert.equal(tavern.title, '打开酒馆');
  assert.equal(tavern._meta.ui.resourceUri, `ui://prism/tavern-v${version}.html`);
  assert.deepEqual(tavern._meta['openai/ui'].entrypoints, [{ type: 'global' }]);
  const { contents: [view] } = await first.readResource({ uri: tavern._meta.ui.resourceUri });
  assert.deepEqual(view._meta['openai/ui'].availableDisplayModes, ['inline', 'fullscreen']);
  assert.match(view.text, /Prism 酒馆/);
  assert.ok(!tools.some(tool => tool.name === 'start_prism_companion'));
  assert.equal(initial.state.roster, legacy.roster);
  assert.equal(initial.state.theme, 'auto');
  assert.equal(initial.state.enabled, true);
  assert.deepEqual(JSON.parse(await readFile(oldFile, 'utf8')), legacy);
  const preview6 = {
    version: 1, roster: legacy.roster, theme: 'warm', enabled: true, reducedMotion: false,
    backgroundRipples: false, desktopPets: true,
  };
  await writeFile(currentFile, JSON.stringify(preview6));
  const [upgraded, concurrentRead] = await Promise.all([
    call(first, 'read_prism_preferences'), call(second, 'read_prism_preferences'),
  ]);
  assert.deepEqual(upgraded, {
    state: {
      ...preview6,
      focusDefaultsRevision: 1,
      ambientGlow: 35,
      darkGlowRange: 'standard',
      darkAuraStyle: 'prism',
      accentTone: 'follow',
      rippleStrength: 'subtle',
      rippleTrigger: 'both',
      pointerAura: false,
      ignoreReducedMotion: false,
      targetFps: '60',
    },
    repaired: false,
  });
  assert.deepEqual(concurrentRead, upgraded);
  assert.deepEqual(JSON.parse(await readFile(currentFile, 'utf8')), upgraded.state);
  const oldEffects = { ambientGlow: 100, rippleStrength: 'medium', pointerAura: true, targetFps: '180' };
  await writeFile(currentFile, JSON.stringify({ ...preview6, ...oldEffects }));
  const [upgradeWhileSaving] = await Promise.all([
    call(first, 'save_prism_preferences', { theme: 'crystal' }),
    call(second, 'read_prism_preferences'),
  ]);
  assert.deepEqual(upgradeWhileSaving.state, { ...upgraded.state, theme: 'crystal' });
  await call(first, 'save_prism_preferences', oldEffects);
  for (const [key, value] of Object.entries(oldEffects)) {
    assert.equal((await call(second, 'read_prism_preferences')).state[key], value);
  }
  await writeFile(currentFile, JSON.stringify({ ...preview6, ...oldEffects, rippleStrength: 'full' }));
  const customized = await call(first, 'read_prism_preferences');
  assert.deepEqual(customized.state, { ...upgraded.state, ...oldEffects, rippleStrength: 'full' });
  await writeFile(oldFile, JSON.stringify({ ...legacy, roster: 'off' }));

  await Promise.all([
    call(first, 'save_prism_preferences', {
      rosterSlots: { k: false, d: true },
      ambientGlow: 35,
      darkGlowRange: 'wide',
      accentTone: 'cobalt',
    }),
    call(second, settings.updateTool, {
      set: { backgroundRipples: true, reducedMotion: true, darkAuraStyle: '幽邃光晕', targetFps: '120' },
    }),
  ]);
  await Promise.all([
    call(first, settings.updateTool, { set: { desktopPets: false, backgroundRipples: false, pointerAura: false } }),
    call(second, 'save_prism_preferences', {
      rosterSlots: { m: true },
      rippleStrength: 'full',
      rippleTrigger: 'typing',
      ignoreReducedMotion: true,
    }),
  ]);
  const expected = {
    version: 1,
    roster: 'r:c1,d1,w1+m',
    theme: 'warm',
    enabled: true,
    reducedMotion: true,
    backgroundRipples: false,
    desktopPets: false,
    focusDefaultsRevision: 1,
    ambientGlow: 35,
    darkGlowRange: 'wide',
    darkAuraStyle: 'neon',
    accentTone: 'cobalt',
    rippleStrength: 'full',
    rippleTrigger: 'typing',
    pointerAura: false,
    ignoreReducedMotion: true,
    targetFps: '120',
  };
  const invalid = await first.callTool({ name: settings.updateTool, arguments: { set: { roster: 'off' } } });
  assert.equal(invalid.isError, true);
  for (const patch of [
    { ambientGlow: 50 },
    { darkGlowRange: 'auto' },
    { darkAuraStyle: 'lava' },
    { accentTone: 'pink' },
    { rippleStrength: 'high' },
    { rippleTrigger: 'drag' },
    { targetFps: '240' },
  ]) {
    const response = await first.callTool({ name: 'save_prism_preferences', arguments: patch });
    assert.equal(response.isError, true);
  }
  const hostTheme = await call(first, 'save_prism_preferences', { theme: 'host' });
  assert.equal(hostTheme.state.theme, 'host');
  const updated = await call(first, settings.updateTool, { set: { theme: 'warm' } });
  assert.equal(updated.values.theme, '暖炭玄岩');
  assert.equal(updated.values.ambientGlow, '35%');
  assert.equal(updated.values.backgroundRipples, false);
  assert.deepEqual(updated.values, (await call(second, settings.readTool)).values);
  const reopened = await connect();
  assert.deepEqual((await call(reopened, 'read_prism_preferences')).state, expected);
  assert.deepEqual(JSON.parse(await readFile(currentFile, 'utf8')), expected);

  const receipt = join(local, 'PrismChatGPTWindows', 'host-appearance.json');
  const readRequest = async () => JSON.parse(await readFile(currentFile, 'utf8')).hostAppearanceRequest;
  let previousId;
  for (const [theme, mode] of [
    ['obsidian', 'dark'], ['warm', 'dark'], ['warm', 'dark'],
    ['crystal', 'light'], ['alabaster', 'light'], ['host', 'restore'],
  ]) {
    const saving = call(first, 'save_prism_preferences', { theme, syncHostAppearance: true });
    const acknowledge = async () => {
      let request;
      for (let attempt = 0; attempt < 80; attempt++) {
        request = await readRequest();
        if (request && request.id !== previousId) break;
        await delay(20);
      }
      assert.ok(request && request.id !== previousId);
      assert.equal(request.mode, mode);
      previousId = request.id;
      await call(second, 'save_prism_preferences', { backgroundRipples: true });
      assert.deepEqual(await readRequest(), request);
      await writeFile(receipt + '.tmp', JSON.stringify({ requestId: request.id, status: 'applied' }));
      await rename(receipt + '.tmp', receipt);
    };
    const [saved] = await Promise.all([saving, acknowledge()]);
    assert.equal(saved.state.theme, theme);
    assert.equal(saved.hostAppearance, 'applied');
  }
  const automatic = await call(first, 'save_prism_preferences', { theme: 'auto', syncHostAppearance: true });
  assert.equal(automatic.state.theme, 'auto');
  assert.equal(automatic.hostAppearance, undefined);
  assert.equal(await readRequest(), undefined);
});
