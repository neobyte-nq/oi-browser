// v0.10 · Legatura dintre rama browserului (ui.html, splash.html) si procesul principal. Fara AI.
const { contextBridge, ipcRenderer } = require('electron');
const on = (canal) => (handler) => ipcRenderer.on(canal, (_event, data) => handler(data));
contextBridge.exposeInMainWorld('oi', {
  navigate: (address) => ipcRenderer.invoke('navigate', address),
  back: () => ipcRenderer.invoke('back'),
  forward: () => ipcRenderer.invoke('forward'),
  reload: () => ipcRenderer.invoke('reload'),
  home: () => ipcRenderer.invoke('home'),
  tab: (name) => ipcRenderer.invoke('tab', name),
  tabNew: () => ipcRenderer.invoke('tab-new'),
  tabClose: (id) => ipcRenderer.invoke('tab-close', id),
  tabActivate: (id) => ipcRenderer.invoke('tab-activate', id),
  tabMove: (id, index) => ipcRenderer.invoke('tab-move', id, index),
  sugestii: (text, rect) => ipcRenderer.invoke('sugestii', text, rect),
  sugestiiSel: (i) => ipcRenderer.invoke('sugestii-sel', i),
  sugestiiAscunde: () => ipcRenderer.invoke('sugestii-ascunde'),
  downloadsOpen: () => ipcRenderer.invoke('downloads-open'),
  prefs: () => ipcRenderer.invoke('ui-prefs'),
  setLang: (lang) => ipcRenderer.invoke('set-lang', lang),
  addCurrent: () => ipcRenderer.invoke('add-current'),
  legalToggle: () => ipcRenderer.invoke('legal-toggle'),
  legalStatus: () => ipcRenderer.invoke('legal-status'),
  legalQuery: (celex) => ipcRenderer.invoke('legal-query', celex),
  onState: on('browser-state'),
  onTabs: on('tabs'),
  onLegal: on('legal-state'),
  onLang: on('lang'),
  onFocusAddress: on('focus-address'),
  onSugestiiInchise: on('sugestii-inchise'),
  onDl: on('dl-state'),
  onDlNou: on('dl-nou')
});
