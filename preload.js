'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hae', {
  getState: () => ipcRenderer.invoke('state:get'),
  addAccount: (name, proxy) => ipcRenderer.invoke('account:add', { name, proxy }),
  updateAccount: (id, name, proxy) => ipcRenderer.invoke('account:update', { id, name, proxy }),
  removeAccount: (id, clearSession) => ipcRenderer.invoke('account:remove', { id, clearSession }),
  activateAccount: (id) => ipcRenderer.invoke('account:activate', { id }),
  unloadAccount: (id) => ipcRenderer.invoke('account:unload', { id }),
  reloadAccount: (id) => ipcRenderer.invoke('account:reload', { id }),
  homeAccount: (id) => ipcRenderer.invoke('account:home', { id }),
  setOverlay: (open) => ipcRenderer.invoke('overlay:set', { open }),
  broadcast: (ids, message) => ipcRenderer.invoke('broadcast:run', { ids, message }),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onBroadcastProgress: (cb) => ipcRenderer.on('broadcast:progress', (_e, p) => cb(p)),
});
