'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hae', {
  getState: () => ipcRenderer.invoke('state:get'),
  setSettings: (settings) => ipcRenderer.invoke('settings:set', settings),
  setProfile: (profile) => ipcRenderer.invoke('profile:set', profile),
  addAccount: (name, proxy, avatar) => ipcRenderer.invoke('account:add', { name, proxy, avatar }),
  updateAccount: (id, name, proxy, avatar) => ipcRenderer.invoke('account:update', { id, name, proxy, avatar }),
  removeAccount: (id, clearSession) => ipcRenderer.invoke('account:remove', { id, clearSession }),
  activateAccount: (id) => ipcRenderer.invoke('account:activate', { id }),
  unloadAccount: (id) => ipcRenderer.invoke('account:unload', { id }),
  reloadAccount: (id) => ipcRenderer.invoke('account:reload', { id }),
  homeAccount: (id) => ipcRenderer.invoke('account:home', { id }),
  setOverlay: (open) => ipcRenderer.invoke('overlay:set', { open }),
  setView: (mode) => ipcRenderer.invoke('view:set', { mode }),
  listSessions: (id) => ipcRenderer.invoke('sessions:list', { id }),
  broadcast: (targets, message) => ipcRenderer.invoke('broadcast:run', { targets, message }),
  chatUtamaRecipients: (ids) => ipcRenderer.invoke('chatutama:recipients', { ids }),
  chatUtamaSend: (ids, message) => ipcRenderer.invoke('chatutama:send', { ids, message }),
  chatUtamaClear: () => ipcRenderer.invoke('chatutama:clear'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onBroadcastProgress: (cb) => ipcRenderer.on('broadcast:progress', (_e, p) => cb(p)),
  onChatUtamaProgress: (cb) => ipcRenderer.on('chatutama:progress', (_e, p) => cb(p)),
});
