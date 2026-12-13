'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hae', {
  getState: () => ipcRenderer.invoke('state:get'),
  setSettings: (settings) => ipcRenderer.invoke('settings:set', settings),
  pickWallpaper: (opts) => ipcRenderer.invoke('theme:pickWallpaper', opts),
  importWallpaper: (payload) => ipcRenderer.invoke('theme:importWallpaper', payload),
  selectWallpaper: (payload) => ipcRenderer.invoke('theme:selectWallpaper', payload),
  updateWallpaper: (id, patch) => ipcRenderer.invoke('theme:updateWallpaper', { id, patch }),
  deleteWallpaper: (id) => ipcRenderer.invoke('theme:deleteWallpaper', { id }),
  setThemeWallpaper: (themeId, wallpaperId) => ipcRenderer.invoke('theme:setThemeWallpaper', { themeId, wallpaperId }),
  clearWallpaper: (opts) => ipcRenderer.invoke('theme:clearWallpaper', opts),
  setProfile: (profile) => ipcRenderer.invoke('profile:set', profile),

  // Akun (mendukung payload objek baru maupun argumen lama untuk kompatibilitas)
  addAccount: (nameOrOpts, proxy, avatar) => {
    const payload = (nameOrOpts && typeof nameOrOpts === 'object')
      ? nameOrOpts
      : { kind: 'web', provider: 'muse', name: nameOrOpts, proxy, avatar };
    return ipcRenderer.invoke('account:add', payload);
  },
  updateAccount: (idOrOpts, name, proxy, avatar) => {
    const payload = (idOrOpts && typeof idOrOpts === 'object')
      ? idOrOpts
      : { id: idOrOpts, name, proxy, avatar };
    return ipcRenderer.invoke('account:update', payload);
  },
  removeAccount: (id, clearSession) => ipcRenderer.invoke('account:remove', { id, clearSession }),
  reorderAccounts: (orderedIds) => ipcRenderer.invoke('account:reorder', { orderedIds }),
  activateAccount: (id) => ipcRenderer.invoke('account:activate', { id }),
  unloadAccount: (id) => ipcRenderer.invoke('account:unload', { id }),
  wakeAccount: (id) => ipcRenderer.invoke('account:wake', { id }),
  resetAccount: (id) => ipcRenderer.invoke('account:reset', { id }),
  reloadAccount: (id) => ipcRenderer.invoke('account:reload', { id }),
  homeAccount: (id) => ipcRenderer.invoke('account:home', { id }),
  confirmWebLogin: (id) => ipcRenderer.invoke('account:confirmLogin', { id }),
  refreshWebQuota: (id) => ipcRenderer.invoke('account:refreshQuota', { id }),
  refreshAllQuotas: () => ipcRenderer.invoke('quota:refreshAll'),
  setPersona: (payload) => ipcRenderer.invoke('account:setPersona', payload),
  ackNeedsYou: (id) => ipcRenderer.invoke('account:ackNeedsYou', { id }),

  // View / Overlay
  setOverlay: (open) => ipcRenderer.invoke('overlay:set', { open }),
  setView: (mode) => ipcRenderer.invoke('view:set', { mode }),

  // Sesi & Broadcast
  listSessions: (id) => ipcRenderer.invoke('sessions:list', { id }),
  broadcast: (targets, message) => ipcRenderer.invoke('broadcast:run', { targets, message }),

  // Akun API: tes koneksi, folder proyek, @mention file, chat 1-on-1, reasoning effort
  testApiConnection: (opts) => ipcRenderer.invoke('api:testConnection', opts),
  pickProjectDir: (accountId) => ipcRenderer.invoke('api:pickProjectDir', { accountId }),
  clearProjectDir: (accountId) => ipcRenderer.invoke('api:clearProjectDir', { accountId }),
  listProjectFiles: (accountId, query) => ipcRenderer.invoke('api:listProjectFiles', { accountId, query }),
  setApiModel: (accountId, model) => ipcRenderer.invoke('api:setModel', { accountId, model }),
  setReasoningEffort: (accountId, effort) => ipcRenderer.invoke('api:setReasoningEffort', { accountId, effort }),
  apiChatGet: (accountId) => ipcRenderer.invoke('api:chatGet', { accountId }),
  apiChatSend: (accountId, message) => ipcRenderer.invoke('api:chatSend', { accountId, message }),
  apiChatStop: (accountId) => ipcRenderer.invoke('api:chatStop', { accountId }),
  apiChatRetry: (accountId, msgId) => ipcRenderer.invoke('api:chatRetry', { accountId, msgId }),
  apiChatClear: (accountId) => ipcRenderer.invoke('api:chatClear', { accountId }),

  // Orca: Hot-swap akun & Scheduled Automations terlihat
  hotSwapAccount: (payload) => ipcRenderer.invoke('hotswap:run', payload),
  clearHandoff: (accountId) => ipcRenderer.invoke('hotswap:clear', { accountId }),
  addAutomation: (payload) => ipcRenderer.invoke('automations:add', payload),
  updateAutomation: (payload) => ipcRenderer.invoke('automations:update', payload),
  toggleAutomation: (id, enabled) => ipcRenderer.invoke('automations:toggle', { id, enabled }),
  removeAutomation: (id) => ipcRenderer.invoke('automations:remove', { id }),
  runAutomationNow: (id) => ipcRenderer.invoke('automations:runNow', { id }),

  // Chat Utama lintas provider
  chatUtamaRecipients: (ids) => ipcRenderer.invoke('chatutama:recipients', { ids }),
  chatUtamaSend: (ids, message) => ipcRenderer.invoke('chatutama:send', { ids, message }),
  chatUtamaStopSlot: (turnId, slotId) => ipcRenderer.invoke('chatutama:stopSlot', { turnId, slotId }),
  chatUtamaRetrySlot: (turnId, slotId) => ipcRenderer.invoke('chatutama:retrySlot', { turnId, slotId }),
  chatUtamaClear: () => ipcRenderer.invoke('chatutama:clear'),

  // Backup terenkripsi (export/import)
  exportBackup: (password, includeWebCookies) =>
    ipcRenderer.invoke('backup:export', { password, includeWebCookies }),
  importBackup: (password) =>
    ipcRenderer.invoke('backup:import', { password }),

  // Events
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onBroadcastProgress: (cb) => ipcRenderer.on('broadcast:progress', (_e, p) => cb(p)),
  onChatUtamaProgress: (cb) => ipcRenderer.on('chatutama:progress', (_e, p) => cb(p)),
  onChatUtamaSlot: (cb) => ipcRenderer.on('chatutama:slot', (_e, p) => cb(p)),
  onApiChatProgress: (cb) => ipcRenderer.on('apichat:progress', (_e, p) => cb(p)),
});
