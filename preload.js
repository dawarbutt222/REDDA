const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('redda', {
  load: () => ipcRenderer.invoke('load-data'),
  save: data => ipcRenderer.invoke('save-data', data),
  notify: payload => ipcRenderer.invoke('notify', payload),
  alwaysOnTop: value => ipcRenderer.invoke('set-always-on-top', value),
  launchAtLogin: value => ipcRenderer.invoke('set-login', value),
  hide: () => ipcRenderer.invoke('window-hide'),
  minimize: () => ipcRenderer.invoke('window-minimize'),
  close: () => ipcRenderer.invoke('window-close'),
  onQuickAdd: callback => ipcRenderer.on('quick-add', callback)
});