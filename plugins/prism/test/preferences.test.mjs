import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('the installed MCP contract merges concurrent processes and repairs a corrupt preference file', async t => {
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
  const entry = inventory.tools.find(tool => tool.name === 'open_prism_tavern');
  assert.deepEqual(entry._meta['openai/ui'].entrypoints, [{ type: 'global' }, { type: 'thread' }]);
  const { contents: [view] } = await first.readResource({ uri: 'ui://prism/tavern' });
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
});
