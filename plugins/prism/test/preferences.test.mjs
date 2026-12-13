import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('the installed MCP contract merges concurrent preference and roster updates', async t => {
  const local = await mkdtemp(join(process.env.PRISM_TEST_TMP || tmpdir(), 'prism-mcp-'));
  const profile = join(local, 'PrismChatGPT');
  const filename = join(profile, 'preferences.json');
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map(client => client.close()));
    await rm(local, { recursive: true, force: true });
  });

  async function connect() {
    const client = new Client({ name: 'prism-tests', version: '1' });
    clients.push(client);
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: ['dist/server.cjs'],
      env: { LOCALAPPDATA: local },
    }));
    return client;
  }
  const [first, second] = await Promise.all([connect(), connect()]);
  const inventory = await first.listTools();
  assert.equal(first.getServerVersion().version, JSON.parse(await readFile('plugin.json', 'utf8')).version);
  assert.ok(!inventory.tools.some(tool => tool.name === 'start_prism_companion'));
  const entry = inventory.tools.find(tool => tool.name === 'open_prism_tavern');
  assert.deepEqual(entry._meta['openai/ui'].entrypoints, [{ type: 'global' }, { type: 'thread' }]);
  const { contents: [view] } = await first.readResource({ uri: entry._meta.ui.resourceUri });
  assert.equal(view.mimeType, 'text/html;profile=mcp-app');
  assert.match(view.text, /Prism 酒馆/);

  await mkdir(profile);
  await writeFile(filename, '{broken');
  const initial = await first.callTool({ name: 'read_prism_preferences', arguments: {} });
  assert.equal(initial.structuredContent.repaired, true);
  assert.equal(initial.structuredContent.state.roster, 'quad');

  const updates = await Promise.all([
    first.callTool({ name: 'save_prism_preferences', arguments: { roster: 'r:w1' } }),
    second.callTool({ name: 'save_prism_preferences', arguments: { theme: 'warm', reducedMotion: true } }),
  ]);
  assert.ok(updates.every(result => !result.isError));
  const saved = { version: 1, roster: 'r:w1', theme: 'warm', enabled: true, reducedMotion: true };
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), saved);
  const invalid = await first.callTool({ name: 'save_prism_preferences', arguments: { roster: 'r:j1', path: 'another.json' } });
  assert.equal(invalid.isError, true);
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), saved);

  async function save(client, args) {
    const result = await client.callTool({ name: 'save_prism_preferences', arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    return result.structuredContent.state;
  }

  const stale = await save(first, { roster: 'quad' });
  assert.equal(stale.roster, 'quad');
  assert.equal((await save(second, { rosterSlots: { k: false } })).roster, 'r:c1,d1,w1');
  const whaleResting = { rosterSlots: { w: false } };
  assert.equal((await save(first, whaleResting)).roster, 'r:c1,d1');
  assert.equal((await save(first, whaleResting)).roster, 'r:c1,d1');

  await Promise.all([
    save(first, { rosterSlots: { w: true }, theme: 'auto' }),
    save(second, { rosterSlots: { k: true, m: true } }),
  ]);
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), { ...saved, roster: 'quad-minis', theme: 'auto' });

  const presetWithSlots = await save(first, { roster: 'off', rosterSlots: { w: true, m: true } });
  assert.deepEqual(presetWithSlots, { ...saved, roster: 'r:w1+m', theme: 'auto' });
  for (const rosterSlots of [{}, { k: 1 }, { unknown: true }, [true]]) {
    const result = await second.callTool({ name: 'save_prism_preferences', arguments: { rosterSlots } });
    assert.equal(result.isError, true);
  }
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), presetWithSlots);
});
