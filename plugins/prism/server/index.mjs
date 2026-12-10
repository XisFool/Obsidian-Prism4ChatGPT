import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import actors from '../../../vendor/prism/dual-mascot-rig.js';
import {
  themes, windowsThemes, ambientGlowLevels, darkGlowRanges, darkAuraStyles,
  accentTones, rippleStrengths, rippleTriggers, targetFpsOptions,
} from '../../../shared/settings.cjs';
import { preferenceDirectory } from '../../../shared/preference-path.cjs';
import { preferenceStore } from './preferences.mjs';
import { disableWindows, enableWindows } from './enable-windows.mjs';

const windowsEdition = typeof __PRISM_WINDOWS__ !== 'undefined' && __PRISM_WINDOWS__;
const identity = { name: 'Prism Tavern', version: windowsEdition ? '0.2.0-preview.10' : '0.1.2' };
const uri = `ui://prism/tavern-v${identity.version}.html`;
const server = new McpServer(identity);
const directory = preferenceDirectory(windowsEdition);
const store = preferenceStore(directory, windowsEdition ? preferenceDirectory() : undefined);
const appOnly = { ui: { visibility: ['app'] } };
const noSideEffects = { readOnlyHint: true, openWorldHint: false };
const localWrite = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const booleanSettings = {
  backgroundRipples: { title: '聊天背景', description: '关闭后恢复 ChatGPT 原生背景。' },
  desktopPets: { title: '显示输入卡桌宠', description: '让已上场的桌宠出现在聊天输入框上沿。' },
  pointerAura: { title: '光标微澜与光斑', description: '鼠标划过空白区域时产生微澜与局部光斑。' },
  reducedMotion: { title: '减少动态效果', description: '停用连续波纹与舞台动画。' },
  ignoreReducedMotion: { title: '忽略系统减弱动画', description: '忽略系统“减弱动画效果”设置以启用波纹与舞台动效。' },
};
const enumSettings = {
  theme: {
    title: '主题配色',
    description: '聊天背景与光效按 ChatGPT 明暗适配。随系统优先跟随 ChatGPT 外观，宿主原色保留底色和已启用的光效。',
    options: [['auto', '随系统'], ['host', '宿主原色'], ['obsidian', '深空黑曜'], ['warm', '暖炭玄岩'], ['crystal', '白昼冷晶'], ['alabaster', '暖白画册']],
  },
  ambientGlow: {
    title: '氛围光亮度',
    description: '同时控制底部极光与字符星云的整体亮度。',
    options: [[0, '关闭'], [35, '35%'], [70, '70%'], [100, '100%']],
  },
  darkAuraStyle: {
    title: '深色极光风格',
    description: '在 ChatGPT 深色外观下生效。手选光效色调优先。',
    options: [['prism', '极夜琉纱'], ['neon', '幽邃光晕']],
  },
  darkGlowRange: {
    title: '深色光晕范围',
    description: '在深色外观下调节底部极光展开宽度。',
    options: [['narrow', '窄'], ['standard', '标准'], ['wide', '宽']],
  },
  accentTone: {
    title: '波纹光谱色调',
    description: '调整聊天背景中的字符光效、极光与波纹色调。',
    options: [['follow', '随主题'], ['cobalt', '钴蓝'], ['iris', '虹彩'], ['amber', '琥珀'], ['mono', '单色']],
  },
  rippleStrength: {
    title: '波纹强度',
    description: '关闭波纹时保留静态字符背景。',
    options: [['off', '关闭'], ['subtle', '微光'], ['medium', '标准'], ['full', '鲜明']],
  },
  rippleTrigger: {
    title: '波纹触发',
    description: '选择触发水波特效的交互方式。',
    options: [['both', '点击与打字'], ['click', '仅点击'], ['typing', '仅打字']],
  },
  targetFps: {
    title: '目标帧率',
    description: '限制动态波纹的最高渲染帧率以平衡功耗。',
    options: [['60', '60'], ['120', '120'], ['180', '180'], ['native', '原生']],
  },
};

function enumChoices(options) {
  return [...new Set(options.flatMap(([raw, label]) => [String(raw), label]))];
}

function decodeEnumSetting(key, input) {
  const match = enumSettings[key]?.options.find(([raw, label]) => label === input || raw === input || String(raw) === input);
  return match ? match[0] : undefined;
}

function encodeEnumSetting(key, value) {
  const match = enumSettings[key]?.options.find(([raw]) => raw === value);
  return match ? match[1] : String(value);
}

const settingsPatch = z.strictObject({
  ...Object.fromEntries(Object.keys(booleanSettings).map(key => [key, z.boolean().optional()])),
  ...Object.fromEntries(Object.entries(enumSettings).map(([key, spec]) => {
    const strings = z.enum(enumChoices(spec.options));
    return [key, (key === 'ambientGlow' ? z.union([z.literal(ambientGlowLevels), strings]) : strings).optional()];
  })),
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

async function waitForHostAppearance(request, signal) {
  const filename = join(directory, 'host-appearance.json');
  while (Date.now() < request.expiresAt && !signal?.aborted) {
    try {
      const state = JSON.parse(await readFile(filename, 'utf8'));
      if (state.requestId === request.id && ['applied', 'failed'].includes(state.status)) return state.status;
    } catch (error) {
      if (error.code !== 'ENOENT') return 'failed';
    }
    await delay(125);
  }
  return 'unavailable';
}

async function savePreferences(patch, syncHostAppearance = false, signal) {
  try {
    const { request, ...saved } = await store.update(patch, syncHostAppearance);
    if (request) saved.hostAppearance = await waitForHostAppearance(request, signal);
    return result('Prism settings saved locally.', saved);
  } catch {
    return result('Could not save local Prism preferences.', { reason: 'write-failed' }, true);
  }
}

function registerWindowsSettings() {
  server.server.registerCapabilities({ experimental: {
    'openai/settings': { readTool: 'read_prism_settings', updateTool: 'update_prism_settings' },
  } });
  server.registerTool('enable_prism', {
    title: '启用 Prism（必要时重启 ChatGPT）',
    description: '在当前窗口启用 Prism。需要重开时，ChatGPT 会正常退出并自动打开。',
    inputSchema: z.strictObject({}),
    annotations: { ...localWrite, idempotentHint: false },
    _meta: appOnly,
  }, async (_args, { signal }) => {
    const { status, text } = await enableWindows(__dirname, signal);
    return result(text, { status }, status !== 'accepted');
  });
  server.registerTool('disable_prism', {
    title: '关闭 Prism 效果',
    description: '关闭当前聊天窗口的 Prism 效果，无需重启 ChatGPT。',
    inputSchema: z.strictObject({}),
    annotations: localWrite,
    _meta: appOnly,
  }, async (_args, { signal }) => {
    const { status, text } = await disableWindows(__dirname, signal);
    return result(text, { status }, status !== 'stopped');
  });
  const keys = [...Object.keys(booleanSettings), ...Object.keys(enumSettings)];
  const valuesSchema = z.record(z.string(), z.union([z.boolean(), z.string()]));
  function settingsValues(snapshot) {
    return Object.fromEntries(keys.map(key => [
      key,
      key in enumSettings ? encodeEnumSetting(key, snapshot[key]) : snapshot[key],
    ]));
  }

  const schemaProperties = {
    ...Object.fromEntries(Object.entries(booleanSettings).map(([key, spec]) => [key, {
      type: 'boolean',
      title: spec.title,
      description: spec.description,
    }])),
    ...Object.fromEntries(Object.entries(enumSettings).map(([key, spec]) => [key, {
      type: 'string',
      title: spec.title,
      description: spec.description,
      enum: spec.options.map(([, label]) => label),
    }])),
  };
  server.registerTool('read_prism_settings', {
    inputSchema: {},
    outputSchema: {
      schema: z.object({
        type: z.literal('object'),
        properties: z.record(z.string(), z.union([
          z.object({ type: z.literal('boolean'), title: z.string(), description: z.string().optional() }),
          z.object({ type: z.literal('string'), title: z.string(), enum: z.array(z.string()), description: z.string().optional() }),
        ])),
        required: z.array(z.string()),
      }),
      values: valuesSchema,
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
        properties: schemaProperties,
        required: keys,
      },
      values: settingsValues(loaded.structuredContent.state),
      layout: [
        { kind: 'group', title: 'Prism', items: [
          { kind: 'tool', tool: 'enable_prism' },
          { kind: 'tool', tool: 'disable_prism' },
          { kind: 'tool', tool: 'open_prism_tavern' },
          { kind: 'property', property: 'theme' },
          { kind: 'property', property: 'backgroundRipples' },
          { kind: 'property', property: 'desktopPets' },
        ] },
        { kind: 'group', title: '背景与波纹特效', items: [
          { kind: 'property', property: 'ambientGlow' },
          { kind: 'property', property: 'darkAuraStyle' },
          { kind: 'property', property: 'darkGlowRange' },
          { kind: 'property', property: 'accentTone' },
          { kind: 'property', property: 'rippleStrength' },
          { kind: 'property', property: 'rippleTrigger' },
          { kind: 'property', property: 'pointerAura' },
        ] },
        { kind: 'group', title: '动效与性能', items: [
          { kind: 'property', property: 'reducedMotion' },
          { kind: 'property', property: 'ignoreReducedMotion' },
          { kind: 'property', property: 'targetFps' },
        ] },
      ],
    });
  });
  server.registerTool('update_prism_settings', {
    inputSchema: z.strictObject({ set: settingsPatch }),
    outputSchema: { values: valuesSchema },
    annotations: localWrite,
    _meta: appOnly,
  }, async ({ set }) => {
    const normalized = Object.fromEntries(Object.entries(set).map(([key, val]) => [
      key,
      key in enumSettings ? decodeEnumSetting(key, val) : val,
    ]));
    const saved = await savePreferences(normalized);
    if (saved.isError) return saved;
    return result('Prism settings saved locally.', { values: settingsValues(saved.structuredContent.state) });
  });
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
  description: 'Open the Prism Tavern casting stage and customize chat background, glow, and ripple effects.',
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
    theme: z.enum(windowsEdition ? windowsThemes : themes).optional(),
    enabled: z.boolean().optional(),
    reducedMotion: z.boolean().optional(),
    ...(windowsEdition && {
      backgroundRipples: z.boolean().optional(),
      desktopPets: z.boolean().optional(),
      ambientGlow: z.literal(ambientGlowLevels).optional(),
      darkGlowRange: z.enum(darkGlowRanges).optional(),
      darkAuraStyle: z.enum(darkAuraStyles).optional(),
      accentTone: z.enum(accentTones).optional(),
      rippleStrength: z.enum(rippleStrengths).optional(),
      rippleTrigger: z.enum(rippleTriggers).optional(),
      pointerAura: z.boolean().optional(),
      ignoreReducedMotion: z.boolean().optional(),
      targetFps: z.enum(targetFpsOptions).optional(),
      syncHostAppearance: z.literal(true).optional(),
    }),
  }).refine(patch => Object.keys(patch).length > 0 && (!patch.syncHostAppearance || patch.theme !== undefined)),
  annotations: localWrite,
  _meta: appOnly,
}, ({ syncHostAppearance, ...patch }, { signal }) => savePreferences(patch, syncHostAppearance, signal));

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
