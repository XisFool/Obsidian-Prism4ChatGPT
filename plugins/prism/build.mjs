import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const windowsEdition = process.argv[2] === '--windows';
const output = windowsEdition ? process.argv[3] : 'dist';
if (!output) throw new Error('Supply an output directory for the Windows bundle.');
const version = windowsEdition
  ? (await readFile('../../windows/Prism.Windows.csproj', 'utf8')).match(/<Version>([^<]+)<\/Version>/)?.[1]
  : JSON.parse(await readFile('plugin.json', 'utf8')).version;
if (!version) throw new Error('Missing Prism version.');
const define = { __PRISM_WINDOWS__: JSON.stringify(windowsEdition), __PRISM_VERSION__: JSON.stringify(version) };

const [html, css] = await Promise.all([
  readFile('ui/tavern.html', 'utf8'),
  readFile('ui/tavern.css', 'utf8'),
]);
await mkdir(output, { recursive: true });

const [view, server] = await Promise.all([
  build({
    entryPoints: ['ui/app.mjs'],
    bundle: true,
    format: 'iife',
    target: 'chrome130',
    supported: { 'inline-script': false },
    minify: true,
    legalComments: 'inline',
    metafile: true,
    define,
    write: false,
  }),
  build({
    entryPoints: ['server/index.mjs'],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    legalComments: 'inline',
    metafile: true,
    define,
    outfile: join(output, 'server.cjs'),
  }),
]);

await writeFile(join(output, 'tavern.html'), html
  .replace('<!-- prism-style -->', () => `<style>${css}</style>`)
  .replace('<!-- prism-app -->', () => `<script>${view.outputFiles[0].text}</script>`));

const packageDirs = new Set();
for (const { metafile } of [view, server]) {
  for (const path of Object.keys(metafile.inputs)) {
    const relative = path.replaceAll('\\', '/');
    const root = relative.match(/^(.*node_modules\/)(@[^/]+\/[^/]+|[^/@]+)\//);
    if (root) packageDirs.add(root[1] + root[2]);
  }
}
const notices = await Promise.all([...packageDirs].sort().map(async directory => {
  const pkg = JSON.parse(await readFile(directory + '/package.json', 'utf8'));
  const names = (await readdir(directory)).filter(name => /^(license|licence|copying|notice)(\.|$)/i.test(name));
  const files = await Promise.all(names.map(name => readFile(directory + '/' + name, 'utf8')));
  return [`${pkg.name} ${pkg.version} (${pkg.license ?? 'see package license'})`, ...files].join('\n\n');
}));
await writeFile(join(output, 'npm-notices.txt'), notices.join('\n\n' + '-'.repeat(70) + '\n\n') + '\n');
