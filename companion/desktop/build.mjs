import { build } from 'esbuild';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import actors from '../../vendor/prism/dual-mascot-rig.js';

await mkdir('dist/overlay', { recursive: true });
await Promise.all([
  build({ entryPoints: ['settings.cjs'], bundle: true, platform: 'node', outfile: 'dist/settings.cjs' }),
  build({ entryPoints: ['overlay.mjs'], bundle: true, minify: true, outfile: 'dist/overlay/overlay.js' }),
  copyFile('overlay.html', 'dist/overlay/index.html'),
  copyFile('overlay.css', 'dist/overlay/overlay.css'),
]);

// Standard 32-bit Windows icon data. The tray uses the same whale as the overlay.
const icon = Buffer.alloc(22 + 40 + (32 * 32 * 4) + (32 * 4));
icon.writeUInt16LE(1, 2);
icon.writeUInt16LE(1, 4);
icon[6] = icon[7] = 32;
icon.writeUInt16LE(1, 10);
icon.writeUInt16LE(32, 12);
icon.writeUInt32LE(icon.length - 22, 14);
icon.writeUInt32LE(22, 18);
icon.writeUInt32LE(40, 22);
icon.writeInt32LE(32, 26);
icon.writeInt32LE(64, 30);
icon.writeUInt16LE(1, 34);
icon.writeUInt16LE(32, 36);
const painter = {
  fillStyle: '#000000',
  fillRect(x, y, width, height) {
    const rgb = Number.parseInt(this.fillStyle.slice(1), 16);
    for (let iy = Math.max(0, y); iy < Math.min(32, y + height); iy++) {
      for (let ix = Math.max(0, x); ix < Math.min(32, x + width); ix++) {
        icon.writeUInt32LE((0xff000000 | rgb) >>> 0, 62 + ((31 - iy) * 32 + ix) * 4);
      }
    }
  },
};
actors.mascotArt.drawMainActor(painter, 'whale', 'idle', 0, 0, 1, 1);
await writeFile('dist/overlay/prism.ico', icon);
