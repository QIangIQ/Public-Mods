'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('qiq', {
  onFrame: (fn) => ipcRenderer.on('frame', (_e, d) => fn(d)),
  onSlow: (fn) => ipcRenderer.on('slow', (_e, d) => fn(d)),
  onStatus: (fn) => ipcRenderer.on('status', (_e, s) => fn(s)),
  onInput: (fn) => ipcRenderer.on('input', (_e, s) => fn(s)),
  onPath: (fn) => ipcRenderer.on('path', (_e, s) => fn(s)),
  onGame: (fn) => ipcRenderer.on('game', (_e, s) => fn(s)),
  onProc: (fn) => ipcRenderer.on('proc', (_e, s) => fn(s)),
  onRelay: (fn) => ipcRenderer.on('relay', (_e, s) => fn(s)),
  relay: {
    get: () => ipcRenderer.invoke('relay:get'),
    share: (on) => ipcRenderer.invoke('relay:share', !!on),
    watch: (addr, key) => ipcRenderer.invoke('relay:watch', addr || '', key || ''),
  },
  game: () => ipcRenderer.invoke('state:game'),
  path: () => ipcRenderer.invoke('state:path'),
  status: () => ipcRenderer.invoke('state:status'),
  slow: () => ipcRenderer.invoke('state:slow'),
  settings: () => ipcRenderer.invoke('settings:get'),
  setTab: (t) => ipcRenderer.invoke('settings:tab', t),
  setOption: (k, v) => ipcRenderer.invoke('settings:option', k, v),
  getMap: (m) => ipcRenderer.invoke('map:get', m),
  minimize: () => ipcRenderer.invoke('win:minimize'),
  toggleMax: () => ipcRenderer.invoke('win:toggleMax'),
  close: () => ipcRenderer.invoke('win:close'),
  alwaysOnTop: (on) => ipcRenderer.invoke('win:alwaysOnTop', on),
  reports: {
    list: () => ipcRenderer.invoke('reports:list'),
    read: (n) => ipcRenderer.invoke('reports:read', n),
    current: () => ipcRenderer.invoke('reports:current'),
    summaries: () => ipcRenderer.invoke('reports:summaries'),
  },
  mods: {
    list: () => ipcRenderer.invoke('mods:list'),
    installFile: (file) => ipcRenderer.invoke('mods:install', webUtils.getPathForFile(file)),
    pickZip: () => ipcRenderer.invoke('mods:pickZip'),
    pickFolder: () => ipcRenderer.invoke('mods:pickFolder'),
    openFolder: () => ipcRenderer.invoke('mods:openFolder'),
  },
});
