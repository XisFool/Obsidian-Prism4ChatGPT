import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const plugin = process.env.PRISM_WINDOWS_PLUGIN;
const scratch = process.env.PRISM_TEST_TMP;

test('Windows Tavern uses one local snapshot for migration and concurrent updates', { skip: !plugin }, async t => {
  assert.ok(scratch, 'Supply PRISM_TEST_TMP for the isolated test profile.');
  const local = await mkdtemp(join(scratch, 'prism-windows-mcp-'));
  const oldDirectory = join(local, 'PrismChatGPT');
  const oldFile = join(oldDirectory, 'preferences.json');
  const currentFile = join(local, 'PrismChatGPTWindows', 'preferences.json');
  const legacy = { version: 1, roster: 'r:c1,k1,w1', theme: 'warm', enabled: false, reducedMotion: true };
  const manifest = JSON.parse(await readFile(join(plugin, 'mcp.json'), 'utf8'));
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
      command: resolve(plugin, runtime.command),
      args: runtime.args.map(arg => arg.replace('${PLUGIN_ROOT}', plugin)),
      cwd: plugin,
      env: { LOCALAPPDATA: local, PATH: join(process.env.SystemRoot, 'System32') },
    }));
    return client;
  }

  async function call(client, name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    return result.structuredContent;
  }

  const [first, second] = await Promise.all([connect(), connect()]);
  const settings = first.getServerCapabilities().experimental['openai/settings'];
  const [initial, nativeSettings] = await Promise.all([
    call(first, 'read_prism_preferences'), call(second, settings.readTool),
  ]);
  assert.deepEqual(nativeSettings.values, { backgroundRipples: true, desktopPets: true, reducedMotion: false });
  assert.deepEqual(nativeSettings.layout[0].items[0], { kind: 'tool', tool: 'open_prism_tavern' });
  const { tools } = await first.listTools();
  const tavern = tools.find(tool => tool.name === 'open_prism_tavern');
  assert.equal(tavern.title, '打开酒馆');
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
  const upgraded = await call(first, 'read_prism_preferences');
  assert.deepEqual(upgraded, {
    state: { ...preview6, ambientGlow: 100, darkGlowRange: 'standard', rippleStrength: 'medium', rippleTrigger: 'both' },
    repaired: false,
  });
  assert.deepEqual(JSON.parse(await readFile(currentFile, 'utf8')), preview6);
  await writeFile(oldFile, JSON.stringify({ ...legacy, roster: 'off' }));

  await Promise.all([
    call(first, 'save_prism_preferences', { rosterSlots: { k: false, d: true }, ambientGlow: 35, darkGlowRange: 'wide' }),
    call(second, settings.updateTool, { set: { backgroundRipples: true, reducedMotion: true } }),
  ]);
  await Promise.all([
    call(first, settings.updateTool, { set: { desktopPets: false, backgroundRipples: false } }),
    call(second, 'save_prism_preferences', { rosterSlots: { m: true }, rippleStrength: 'full', rippleTrigger: 'typing' }),
  ]);
  const expected = { version: 1, roster: 'r:c1,d1,w1+m', theme: 'warm', enabled: true, reducedMotion: true,
    backgroundRipples: false, desktopPets: false, ambientGlow: 35, darkGlowRange: 'wide', rippleStrength: 'full', rippleTrigger: 'typing' };
  const invalid = await first.callTool({ name: settings.updateTool, arguments: { set: { roster: 'off' } } });
  assert.equal(invalid.isError, true);
  for (const patch of [{ ambientGlow: 50 }, { darkGlowRange: 'auto' }, { rippleStrength: 'high' }, { rippleTrigger: 'drag' }]) {
    const response = await first.callTool({ name: 'save_prism_preferences', arguments: patch });
    assert.equal(response.isError, true);
  }
  const reopened = await connect();
  assert.deepEqual((await call(reopened, 'read_prism_preferences')).state, expected);
  assert.deepEqual(JSON.parse(await readFile(currentFile, 'utf8')), expected);
});
