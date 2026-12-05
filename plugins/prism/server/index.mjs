import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import { themes, ambientGlowLevels, darkGlowRanges, rippleStrengths, rippleTriggers } from '../../../shared/settings.cjs';
import { preferenceDirectory } from '../../../shared/preference-path.cjs';
import { preferenceStore } from './preferences.mjs';

const windowsEdition = typeof __PRISM_WINDOWS__ !== 'undefined' && __PRISM_WINDOWS__;
const identity = { name: 'Prism Tavern', version: windowsEdition ? '0.2.0-preview.9' : '0.1.2' };
const uri = `ui://prism/tavern-v${identity.version}.html`;
const server = new McpServer(identity);
const store = preferenceStore(preferenceDirectory(windowsEdition), windowsEdition ? preferenceDirectory() : undefined);
const appOnly = { ui: { visibility: ['app'] } };
const noSideEffects = { readOnlyHint: true, openWorldHint: false };
const localWrite = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const toggles = {
  backgroundRipples: '聊天背景',
  desktopPets: '显示输入卡桌宠',
  reducedMotion: '减少动态效果',
};
const togglePatch = z.strictObject({
  backgroundRipples: z.boolean().optional(),
  desktopPets: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
}).refine(patch => Object.keys(patch).length > 0);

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

async function savePreferences(patch) {
  try {
    return result('Prism settings saved locally.', await store.update(patch));
  } catch {
    return result('Could not save local Prism preferences.', { reason: 'write-failed' }, true);
  }
}

function registerWindowsSettings() {
  server.server.registerCapabilities({ experimental: {
    'openai/settings': { readTool: 'read_prism_settings', updateTool: 'update_prism_settings' },
  } });
  const keys = Object.keys(toggles);
  server.registerTool('read_prism_settings', {
    inputSchema: {},
    outputSchema: {
      schema: z.object({
        type: z.literal('object'),
        properties: z.record(z.string(), z.object({ type: z.literal('boolean'), title: z.string() })),
        required: z.array(z.string()),
      }),
      values: z.record(z.string(), z.boolean()),
      layout: z.array(z.object({
        kind: z.literal('group'),
        title: z.string(),
        items: z.array(z.union([
          z.object({ kind: z.literal('property'), property: z.string() }),
          z.object({ kind: z.literal('tool'), tool: z.string() }),
        ])),
      })),
    },
    annotations: noSideEffects,
    _meta: appOnly,
  }, async () => {
    const loaded = await readPreferences();
    if (loaded.isError) return loaded;
    return result('Prism settings loaded.', {
      schema: {
        type: 'object',
        properties: Object.fromEntries(keys.map(key => [key, { type: 'boolean', title: toggles[key] }])),
        required: keys,
      },
      values: Object.fromEntries(keys.map(key => [key, loaded.structuredContent.state[key]])),
      layout: [{ kind: 'group', title: 'Prism', items: [
        { kind: 'tool', tool: 'open_prism_tavern' },
        ...keys.map(property => ({ kind: 'property', property })),
      ] }],
    });
  });
  server.registerTool('update_prism_settings', {
    inputSchema: z.strictObject({ set: togglePatch }),
    annotations: localWrite,
    _meta: appOnly,
  }, ({ set }) => savePreferences(set));
}

if (windowsEdition) registerWindowsSettings();

registerAppResource(server, 'Prism Tavern', uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
  contents: [{
    uri,
    mimeType: RESOURCE_MIME_TYPE,
    text: await readFile(join(__dirname, 'tavern.html'), 'utf8'),
    ...(windowsEdition && { _meta: { 'openai/ui': { availableDisplayModes: ['inline', 'fullscreen'] } } }),
  }],
}));

registerAppTool(server, 'open_prism_tavern', {
  title: windowsEdition ? '打开酒馆' : 'Prism Tavern',
  description: 'Open the Prism Tavern to choose your Windows pixel companions.',
  inputSchema: {},
  annotations: noSideEffects,
  _meta: {
    ui: { resourceUri: uri },
    'openai/ui': { entrypoints: windowsEdition ? [{ type: 'global' }] : [{ type: 'global' }, { type: 'thread' }] },
  },
}, readPreferences);

registerAppTool(server, 'read_prism_preferences', {
  description: 'Read the current local Prism settings.',
  inputSchema: {},
  annotations: noSideEffects,
  _meta: appOnly,
}, readPreferences);

registerAppTool(server, 'save_prism_preferences', {
  description: 'Set the lineup, selected role states, palette, overlay switch, or reduced-motion preference.',
  inputSchema: z.strictObject({
    roster: z.string().max(48).refine(actors.isValidMascotValue).optional(),
    rosterSlots: z.strictObject({
      c: z.boolean().optional(),
      k: z.boolean().optional(),
      d: z.boolean().optional(),
      w: z.boolean().optional(),
      m: z.boolean().optional(),
    }).refine(slots => Object.keys(slots).length > 0).optional(),
    theme: z.enum(themes).optional(),
    enabled: z.boolean().optional(),
    reducedMotion: z.boolean().optional(),
    ...(windowsEdition && {
      backgroundRipples: z.boolean().optional(),
      desktopPets: z.boolean().optional(),
      ambientGlow: z.literal(ambientGlowLevels).optional(),
      darkGlowRange: z.enum(darkGlowRanges).optional(),
      rippleStrength: z.enum(rippleStrengths).optional(),
      rippleTrigger: z.enum(rippleTriggers).optional(),
    }),
  }).refine(patch => Object.keys(patch).length > 0),
  annotations: localWrite,
  _meta: appOnly,
}, savePreferences);

if (!windowsEdition) registerAppTool(server, 'start_prism_companion', {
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

const start = windowsEdition && process.argv[2] === '--initialize-preferences'
  ? store.read() : server.connect(new StdioServerTransport());
start.catch(() => {
  process.stderr.write('Prism could not initialize local preferences or start its MCP server.\n');
  process.exitCode = 1;
});
