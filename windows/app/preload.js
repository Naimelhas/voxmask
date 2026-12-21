'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const SEND = new Set(['engine:status', 'engine:ready', 'engine:level', 'ui:set', 'ui:set-agent', 'ui:action']);
const RECEIVE = new Set(['engine:config', 'engine:recheck', 'state', 'level']);

contextBridge.exposeInMainWorld('vox', {
  send(channel, ...args) {
    if (SEND.has(channel)) ipcRenderer.send(channel, ...args);
  },
  on(channel, cb) {
    if (!RECEIVE.has(channel)) return () => {};
    const fn = (_e, ...args) => cb(...args);
    ipcRenderer.on(channel, fn);
    return () => ipcRenderer.removeListener(channel, fn);
  },
  getState() {
    return ipcRenderer.invoke('ui:get-state');
  },
});
