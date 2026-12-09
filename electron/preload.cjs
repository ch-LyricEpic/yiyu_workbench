const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('yiyuDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: process.versions.electron,
  openExternal: (url) => ipcRenderer.invoke('desktop:openExternal', url),
  openPath: (path) => ipcRenderer.invoke('desktop:openPath', path),
  pickApplication: () => ipcRenderer.invoke('desktop:pickApplication'),
  fetchIcon: (url) => ipcRenderer.invoke('desktop:fetchIcon', url),
  getFileIcon: (path) => ipcRenderer.invoke('desktop:getFileIcon', path),
  setZoom: (factor) => ipcRenderer.invoke('desktop:setZoom', factor),
  chooseLanUploadDirectory: () => ipcRenderer.invoke('lanUpload:chooseDirectory'),
  startLanUpload: (options) => ipcRenderer.invoke('lanUpload:start', options),
  stopLanUpload: () => ipcRenderer.invoke('lanUpload:stop'),
  getLanUploadStatus: () => ipcRenderer.invoke('lanUpload:status'),
  onLanUploadEvent: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('lanUpload:event', listener)
    return () => ipcRenderer.removeListener('lanUpload:event', listener)
  },
  fetchBilibiliWatchLater: (cookie) => ipcRenderer.invoke('bilibili:fetchWatchLater', cookie),
  loginBilibiliWatchLater: () => ipcRenderer.invoke('bilibili:loginAndFetch'),
})
