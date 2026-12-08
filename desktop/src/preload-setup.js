"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("salesAssistSetup", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  save: (values) => ipcRenderer.invoke("config:save", values),
  done: () => ipcRenderer.invoke("setup:done"),
  openLog: () => ipcRenderer.invoke("setup:open-log"),
  quit: () => ipcRenderer.invoke("app:quit"),
});
