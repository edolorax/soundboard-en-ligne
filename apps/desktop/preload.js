'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('SoundboardDesktop', { installCable: () => ipcRenderer.invoke('installer-cable') });
