'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('SoundboardDesktop', {
  installCable: () => ipcRenderer.invoke('installer-cable'),
  getStartup: () => ipcRenderer.invoke('demarrage'),
  setStartup: on => ipcRenderer.invoke('demarrage', !!on),
});
