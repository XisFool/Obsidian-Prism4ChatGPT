const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, screen } = require('electron');
const { spawn } = require('node:child_process');
const { watch } = require('node:fs');
const { mkdir, readFile } = require('node:fs/promises');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { placeStage, WINDOW } = require('./placement.cjs');
const { defaults, preferenceDirectory, validateSnapshot } = require('./dist/settings.cjs');

const prefsDir = preferenceDirectory();
app.setPath('userData', path.join(prefsDir, 'companion'));
app.setAppUserModelId('org.obsidianprism.chatgpt');

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(run).catch(error => {
  console.error('Could not open Prism ChatGPT:', error.message);
  app.quit();
});

async function run() {
  await mkdir(prefsDir, { recursive: true });
  let prefs = defaults;
  let paused = false;
  let closing = false;
  let locator = null;
  let lastSample = 0;
  let lastPaint = '';
  let layoutRevision = 0;
  let shapeKey = '';
  let pendingPress;
  let pressTimer;
  let frame = null;
  let watchTimer;
  let watchHandle;
  let restart;
  let watcherRevision = 0;
  const overlay = new BrowserWindow({
    ...WINDOW,
    title: 'Prism ChatGPT Overlay',
    useContentSize: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    focusable: false,
    alwaysOnTop: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  overlay.setIgnoreMouseEvents(true);
  overlay.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlay.webContents.on('will-navigate', event => event.preventDefault());
  await overlay.loadFile(path.join(__dirname, 'dist', 'overlay', 'index.html'));
  overlay.webContents.on('render-process-gone', () => app.quit());

  const tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'dist', 'overlay', 'prism.ico')));
  tray.setToolTip('Prism ChatGPT');

  function canShow() {
    return !closing && !paused && prefs.enabled && prefs.roster !== 'off';
  }

  function forgetPress() {
    clearTimeout(pressTimer);
    pendingPress = undefined;
  }

  function deliverPress(released = false) {
    const press = pendingPress;
    forgetPress();
    if (!press || closing || overlay.isDestroyed() || !shapeKey) return;
    if (released) {
      overlay.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...press.local });
    } else if (locator?.stdin.writable) {
      locator.stdin.write(`left-down ${press.physical.x} ${press.physical.y}\n`);
    }
  }

  // Chromium can discard the first press on a window that cannot activate.
  overlay.hookWindowMessage(0x0021, (_, message) => { // WM_MOUSEACTIVATE
    if (!shapeKey || message.readUInt16LE(2) !== 0x0201) return; // WM_LBUTTONDOWN
    const point = screen.getCursorScreenPoint();
    const bounds = overlay.getContentBounds();
    forgetPress();
    pendingPress = {
      local: { x: point.x - bounds.x, y: point.y - bounds.y },
      physical: screen.dipToScreenPoint(point),
    };
    pressTimer = setTimeout(deliverPress, 8);
  });
  overlay.hookWindowMessage(0x0201, forgetPress); // WM_LBUTTONDOWN
  overlay.hookWindowMessage(0x0202, () => deliverPress(true)); // WM_LBUTTONUP

  function clearShape() {
    forgetPress();
    if (!shapeKey) return;
    overlay.setIgnoreMouseEvents(true);
    overlay.setShape([]);
    shapeKey = '';
  }

  function updateShape(event, revision, rectangles) {
    if (closing || overlay.isDestroyed() || event.sender !== overlay.webContents ||
        revision !== layoutRevision || !overlay.isVisible() || !lastPaint) return;
    if (!Array.isArray(rectangles) || !rectangles.length || rectangles.length > 1024 || !rectangles.every(rect =>
      rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isInteger) &&
      rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0 &&
      rect.x + rect.width <= WINDOW.width && rect.y + rect.height <= WINDOW.height)) {
      clearShape();
      return;
    }
    const key = JSON.stringify(rectangles);
    if (key === shapeKey) return;
    overlay.setShape(rectangles);
    if (!shapeKey) overlay.setIgnoreMouseEvents(false);
    shapeKey = key;
  }
  ipcMain.on('prism:shape', updateShape);

  function paint() {
    if (closing || overlay.isDestroyed()) return;
    const seat = canShow() && Date.now() - lastSample < 1400 ? placeStage(frame) : null;
    if (!seat) {
      if (overlay.isVisible()) {
        clearShape();
        overlay.webContents.send('prism:render', null);
        overlay.hide();
      }
      lastPaint = '';
      return;
    }

    const dip = screen.screenToDipPoint({ x: seat.x, y: seat.bottom });
    const anchor = { x: Math.round(dip.x), y: Math.round(dip.y) };
    const display = screen.getDisplayNearestPoint({ x: anchor.x, y: anchor.y - 1 });
    const area = display.bounds;
    const x = Math.max(area.x, Math.min(anchor.x, area.x + area.width - WINDOW.width));
    const y = Math.max(area.y, anchor.y - WINDOW.height);

    const pixelsPerDip = frame.dpi / 96;
    const next = {
      x: anchor.x - x,
      bottom: anchor.y - y,
      width: Math.round(seat.width / pixelsPerDip),
      height: Math.round(seat.height / pixelsPerDip),
      compact: seat.compact,
      ...prefs,
    };
    const serialized = JSON.stringify([x, y, display.id, frame.dpi, next]);
    if (serialized !== lastPaint) {
      clearShape();
      const bounds = overlay.getBounds();
      if (bounds.x !== x || bounds.y !== y) overlay.setPosition(x, y);
      lastPaint = serialized;
      overlay.webContents.send('prism:render', { ...next, revision: ++layoutRevision });
    }
    if (!overlay.isVisible()) overlay.showInactive();
  }

  function activateLocator() {
    if (!canShow()) {
      clearTimeout(restart);
      frame = null;
      lastSample = 0;
      if (locator) {
        const current = locator;
        locator = null;
        current.stdin.end();
      }
      paint();
      return;
    }
    if (locator) return;
    const locatorExe = app.isPackaged
      ? path.join(process.resourcesPath, 'locator', 'PrismLocator.exe')
      : path.resolve(__dirname, '../windows/bin/Release/net10.0-windows/win-x64/publish/PrismLocator.exe');
    const handle = overlay.getNativeWindowHandle().readBigUInt64LE().toString();
    const current = spawn(locatorExe, ['--overlay', handle, String(process.pid)], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    locator = current;
    current.stdin.on('error', () => {});
    const lines = createInterface({ input: current.stdout });
    lines.on('line', line => {
      if (locator !== current) return;
      try {
        frame = JSON.parse(line);
        lastSample = Date.now();
      } catch {
        frame = null;
      }
      paint();
    });
    current.on('error', error => console.error('Could not open the Prism locator:', error.message));
    current.on('close', () => {
      lines.close();
      if (locator !== current) return;
      locator = null;
      frame = null;
      paint();
      if (canShow()) restart = setTimeout(activateLocator, 1750);
    });
  }

  async function refresh() {
    const revision = ++watcherRevision;
    let next;
    try {
      next = validateSnapshot(JSON.parse(await readFile(path.join(prefsDir, 'preferences.json'), 'utf8')));
    } catch (error) {
      if (error.code === 'ENOENT') next = defaults;
    }
    if (!next || revision !== watcherRevision || closing) return;
    prefs = next;
    activateLocator();
    paint();
  }

  function updateTray() {
    tray.setContextMenu(Menu.buildFromTemplate([
      {
        label: paused ? '恢复浮层' : '暂停浮层',
        click: () => {
          paused = !paused;
          updateTray();
          activateLocator();
          paint();
        },
      },
      { type: 'separator' },
      { label: '退出 Prism ChatGPT', click: () => app.quit() },
    ]));
  }
  updateTray();

  try {
    watchHandle = watch(prefsDir, (_, filename) => {
      if (filename && filename !== 'preferences.json') return;
      clearTimeout(watchTimer);
      watchTimer = setTimeout(refresh, 40);
    });
    watchHandle.on('error', () => watchHandle.close());
  } catch { /* The refresh timer also handles directory replacement. */ }
  const refreshTimer = setInterval(refresh, 1400);
  const visibilityTimer = setInterval(paint, 225);
  screen.on('display-metrics-changed', paint);
  app.once('before-quit', () => {
    closing = true;
    forgetPress();
    ipcMain.removeListener('prism:shape', updateShape);
    clearInterval(visibilityTimer);
    clearInterval(refreshTimer);
    clearTimeout(watchTimer);
    clearTimeout(restart);
    watchHandle?.close();
    locator?.kill();
    tray.destroy();
  });
  await refresh();
  activateLocator();
}
