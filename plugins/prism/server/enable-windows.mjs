import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, normalize, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const market = 'prism-windows-preview';
const registry = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PrismChatGPTWindows';
const installError = '找不到与当前 Codex 配置匹配的 Prism 安装，请重新安装 Prism。';

const samePath = (left, right) => typeof left === 'string' && isAbsolute(left)
  && !left.startsWith('\\\\') && resolve(left).toLowerCase() === resolve(right).toLowerCase();
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));

async function installedLauncher(dist, signal) {
  const version = dirname(dist);
  const cache = dirname(dirname(dirname(version)));
  const home = dirname(dirname(cache));
  if (process.platform !== 'win32' || basename(dist) !== 'dist' || basename(cache) !== 'cache'
      || basename(dirname(cache)) !== 'plugins'
      || !samePath(version, join(cache, market, 'prism', basename(version)))
      || (process.env.CODEX_HOME && !samePath(process.env.CODEX_HOME, home))) {
    throw new Error(installError);
  }

  let isolated = true;
  let installPath;
  try {
    ({ InstallPath: installPath } = await readJson(join(home, 'prism-windows-install.json')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    isolated = false;
    const powershell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const script = `$p = Get-ItemPropertyValue -LiteralPath '${registry}' -Name InstallLocation -ErrorAction Stop; `
      + 'if ($p) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$p)) }';
    const { stdout } = await run(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true, timeout: 2500, maxBuffer: 4096, signal,
    });
    installPath = Buffer.from(stdout.trim(), 'base64').toString('utf8');
  }

  if (typeof installPath !== 'string' || !isAbsolute(installPath) || !samePath(installPath, await realpath(installPath))) {
    throw new Error(installError);
  }
  const owner = await readJson(join(installPath, 'prism-install.json'));
  if (!samePath(owner.CodexHome, home) || (isolated ? !samePath(owner.Isolated, dirname(home)) : owner.Isolated !== null)) {
    throw new Error(installError);
  }
  const launcher = join(installPath, 'Prism.Windows.exe');
  if (!(await lstat(launcher)).isFile() || !samePath(launcher, await realpath(launcher))) throw new Error(installError);
  return { home, launcher };
}

async function receiptAt(path) {
  try { return await readJson(path); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export async function disableWindows(dist, signal) {
  let installation;
  try { installation = await installedLauncher(normalize(dist), signal); }
  catch { return { status: 'install-unavailable', text: installError }; }

  try {
    signal.throwIfAborted();
    await run(installation.launcher, ['--stop'], {
      windowsHide: true, timeout: 20000, maxBuffer: 4096, signal,
    });
    return { status: 'stopped', text: 'Prism 效果已关闭，ChatGPT 无需重启。' };
  } catch {
    return { status: 'stop-failed', text: 'Prism 未能关闭，请重试。' };
  }
}

export async function enableWindows(dist, signal) {
  let installation;
  try { installation = await installedLauncher(normalize(dist), signal); }
  catch { return { status: 'install-unavailable', text: installError }; }

  const id = randomUUID().replaceAll('-', '');
  const requests = join(installation.home, 'prism-windows-requests');
  const directory = join(requests, id);
  const receipt = join(directory, 'receipt.json');
  let created = false;
  let committed = false;
  try {
    signal.throwIfAborted();
    await mkdir(requests, { recursive: true });
    if (!samePath(requests, await realpath(requests))) throw new Error(installError);
    await mkdir(directory);
    created = true;
    try {
      await run(installation.launcher, ['--submit-plugin-enable', id], {
        windowsHide: true, timeout: 4000, maxBuffer: 4096, signal,
      });
    } catch {
      const failure = await receiptAt(receipt);
      return { status: 'submit-failed', text: failure?.State === 'failed' && typeof failure.Message === 'string'
        ? failure.Message : 'Windows 未能启动 Prism，请确认资源管理器正在运行后重试。' };
    }

    const deadline = performance.now() + 3000;
    while (performance.now() < deadline) {
      signal.throwIfAborted();
      const reply = await receiptAt(receipt);
      if (reply?.State === 'failed') return { status: 'handoff-failed', text: reply.Message };
      if (reply?.State === 'accepted') {
        signal.throwIfAborted();
        await writeFile(join(directory, 'commit'), '', { flag: 'wx' });
        committed = true;
        return { status: 'accepted', text: 'Prism 已接手，ChatGPT 可能会正常退出并重新打开。' };
      }
      await delay(75, undefined, { signal });
    }
    return { status: 'handoff-timeout', text: 'Windows 已收到启动请求，但 Prism 未及时接手。请重试。' };
  } catch {
    return { status: 'handoff-failed', text: '此次启用请求未完成，请重新点击启用 Prism。' };
  } finally {
    if (created && !committed) await rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}
