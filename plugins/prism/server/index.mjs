import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import { themes } from '../../../shared/settings.cjs';
import { preferenceDirectory } from '../../../shared/preference-path.cjs';
import { preferenceStore } from './preferences.mjs';

const identity = { name: 'Prism Tavern', version: '0.1.0' };
const uri = 'ui://prism/tavern';
const server = new McpServer(identity);
const store = preferenceStore(preferenceDirectory());
const appOnly = { ui: { visibility: ['app'] } };
const noSideEffects = { readOnlyHint: true, openWorldHint: false };

function result(text, structuredContent, isError = false) {
  return { content: [{ type: 'text', text }], structuredContent, isError };
}

async function readPreferences() {
  try {
    return result('Prism settings loaded.', await store.read());
  } catch {
    return result('Could not read local Prism preferences.', { reason: 'read-failed' }, true);
  }
}

registerAppResource(server, 'Prism Tavern', uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
  contents: [{
    uri,
    mimeType: RESOURCE_MIME_TYPE,
    text: await readFile(join(__dirname, 'tavern.html'), 'utf8'),
  }],
}));

registerAppTool(server, 'open_prism_tavern', {
  title: 'Prism Tavern',
  description: 'Open the Prism Tavern to choose your Windows pixel companions.',
  inputSchema: {},
  annotations: noSideEffects,
  _meta: {
    ui: { resourceUri: uri },
    'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] },
  },
}, readPreferences);

registerAppTool(server, 'read_prism_preferences', {
  description: 'Read the current local Prism settings.',
  inputSchema: {},
  annotations: noSideEffects,
  _meta: appOnly,
}, readPreferences);

registerAppTool(server, 'save_prism_preferences', {
  description: 'Set the selected lineup, palette, overlay switch, or reduced-motion preference.',
  inputSchema: z.strictObject({
    roster: z.string().max(48).refine(actors.isValidMascotValue).optional(),
    theme: z.enum(themes).optional(),
    enabled: z.boolean().optional(),
    reducedMotion: z.boolean().optional(),
  }).refine(patch => Object.keys(patch).length > 0),
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: appOnly,
}, async patch => {
  try {
    return result('Prism settings saved locally.', await store.update(patch));
  } catch {
    return result('Could not save local Prism preferences.', { reason: 'write-failed' }, true);
  }
});

registerAppTool(server, 'start_prism_companion', {
  description: 'Start the installed Windows companion in response to a Tavern button press.',
  inputSchema: {},
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: appOnly,
}, async () => {
  if (process.platform !== 'win32') return result('Use Prism ChatGPT in the Windows Start menu.', { reason: 'not-windows' }, true);
  const exe = join(preferenceDirectory(), '..', 'Programs', 'prism-chatgpt-companion', 'Prism ChatGPT.exe');
  try {
    await access(exe, constants.F_OK);
  } catch {
    return result('The Windows companion was not found at its default installation path.', { reason: 'not-installed' }, true);
  }
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: true });
      child.once('error', reject);
      child.once('spawn', () => { child.unref(); resolve(); });
    });
    return result('Windows accepted the companion launch.', { launched: true });
  } catch {
    return result('Open Prism ChatGPT in the Windows Start menu.', { reason: 'launch-failed' }, true);
  }
});

server.connect(new StdioServerTransport()).catch(() => {
  process.stderr.write('Prism could not start its MCP server.\n');
  process.exitCode = 1;
});
