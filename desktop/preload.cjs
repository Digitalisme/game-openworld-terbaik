'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nusaKomputer', {
  keluar: () => ipcRenderer.send('nusa:keluar'),
  penuh: (on) => ipcRenderer.invoke('nusa:penuh', on),
  foto: (nama, data) => ipcRenderer.invoke('nusa:foto', nama, data),
});
