import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import lock from 'proper-lockfile';
import { defaults, validateSnapshot } from '../../../shared/settings.cjs';

export function preferenceStore(directory) {
  const filename = join(directory, 'preferences.json');

  async function read() {
    try {
      const state = validateSnapshot(JSON.parse(await readFile(filename, 'utf8')));
      return state ? { state, repaired: false } : { state: defaults, repaired: true };
    } catch (error) {
      if (error.code === 'ENOENT') return { state: defaults, repaired: false };
      if (error instanceof SyntaxError) return { state: defaults, repaired: true };
      throw error;
    }
  }

  async function update(patch) {
    await mkdir(directory, { recursive: true });
    const release = await lock.lock(filename, {
      realpath: false,
      stale: 10_000,
      retries: { retries: 44, minTimeout: 50, maxTimeout: 270, factor: 1.5 },
    });
    try {
      const previous = await read();
      const state = validateSnapshot({ ...previous.state, ...patch });
      if (!state) throw new Error('Invalid Prism preferences');
      const temp = join(directory, `.preferences-${randomUUID()}.tmp`);
      const handle = await open(temp, 'wx', 0o600);
      try {
        try {
          await handle.writeFile(JSON.stringify(state, null, 2) + '\n');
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
      return { state, repaired: previous.repaired };
    } finally {
      await release();
    }
  }

  return { read, update };
}
