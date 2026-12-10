import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import lock from 'proper-lockfile';
import { applyPreferencePatch, defaults, validateSnapshot, windowsDefaults, validateWindowsSnapshot } from '../../../shared/settings.cjs';

const hostModes = { obsidian: 'dark', warm: 'dark', crystal: 'light', alabaster: 'light', host: 'restore' };

function pendingAppearanceRequest(value) {
  if (!value || typeof value.id !== 'string' || !['dark', 'light', 'restore'].includes(value.mode) ||
      !Number.isSafeInteger(value.expiresAt) || Date.now() >= value.expiresAt) return undefined;
  return { id: value.id, mode: value.mode, expiresAt: value.expiresAt };
}

export function preferenceStore(directory, legacyDirectory) {
  const filename = join(directory, 'preferences.json');
  const initial = legacyDirectory ? windowsDefaults : defaults;
  const validate = legacyDirectory ? validateWindowsSnapshot : validateSnapshot;

  async function readFileState(path, validator) {
    try {
      const raw = JSON.parse(await readFile(path, 'utf8'));
      const state = validator(raw);
      return {
        state,
        migrated: Boolean(state?.focusDefaultsRevision && state.focusDefaultsRevision !== raw.focusDefaultsRevision),
        hostAppearanceRequest: legacyDirectory && state ? pendingAppearanceRequest(raw.hostAppearanceRequest) : undefined,
      };
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      if (error instanceof SyntaxError) return { state: null };
      throw error;
    }
  }

  async function load() {
    const record = await readFileState(filename, validate);
    return record && { ...record, state: record.state ?? initial, repaired: !record.state };
  }

  async function withLock(operation) {
    await mkdir(directory, { recursive: true });
    const release = await lock.lock(filename, {
      realpath: false,
      stale: 10_000,
      retries: { retries: 44, minTimeout: 50, maxTimeout: 270, factor: 1.5 },
    });
    try {
      return await operation();
    } finally {
      await release();
    }
  }

  async function write(state, hostAppearanceRequest) {
    const temp = join(directory, `.preferences-${randomUUID()}.tmp`);
    const handle = await open(temp, 'wx', 0o600);
    try {
      try {
        const document = hostAppearanceRequest ? { ...state, hostAppearanceRequest } : state;
        await handle.writeFile(JSON.stringify(document, null, 2) + '\n');
        await handle.sync();
      } finally {
        await handle.close();
      }
      for (let attempt = 0; ; attempt++) {
        try {
          await rename(temp, filename);
          break;
        } catch (error) {
          if (!['EACCES', 'EPERM', 'EBUSY'].includes(error.code) || attempt >= 4) throw error;
          await delay(30 * (attempt + 1));
        }
      }
    } finally {
      await unlink(temp).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
  }

  async function migrate() {
    const previous = await readFileState(join(legacyDirectory, 'preferences.json'), validateSnapshot);
    return previous?.state ? { ...initial, roster: previous.state.roster } : initial;
  }

  async function read() {
    const current = await load();
    if (current && !current.migrated) return { state: current.state, repaired: current.repaired };
    if (!legacyDirectory) return { state: initial, repaired: false };
    return withLock(async () => {
      const existing = await load();
      const state = existing?.state ?? await migrate();
      if (!existing || existing.migrated) await write(state, existing?.hostAppearanceRequest);
      return { state, repaired: existing?.repaired ?? false };
    });
  }

  async function update(patch, syncHostAppearance = false) {
    return withLock(async () => {
      const previous = await load();
      const base = previous?.state ?? (legacyDirectory ? await migrate() : initial);
      const state = validate(applyPreferencePatch(base, patch));
      if (!state) throw new Error('Invalid Prism preferences');
      const mode = legacyDirectory && syncHostAppearance ? hostModes[patch.theme] : undefined;
      const request = mode ? { id: randomUUID(), mode, expiresAt: Date.now() + 6500 } : undefined;
      await write(state, Object.hasOwn(patch, 'theme') ? request : previous?.hostAppearanceRequest);
      return { state, repaired: previous?.repaired ?? false, ...(request && { request }) };
    });
  }

  return { read, update };
}
