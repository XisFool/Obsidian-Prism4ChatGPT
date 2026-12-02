const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('prismOverlay', {
  onRender(render) {
    ipcRenderer.on('prism:render', (_, frame) => render(frame));
  },
});
