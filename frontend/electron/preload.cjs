const { contextBridge, ipcRenderer } = require('electron');

// 简单克隆以移除 Vue Proxy 等非 POJO 对象，防止 "An object could not be cloned"
const clone = (obj) => {
  if (obj === null || typeof obj !== 'object') return obj;
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch (e) {
    return obj;
  }
};

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  backupDatabase: () => ipcRenderer.invoke('backup-database'),
  // Auth
  login: (data) => ipcRenderer.invoke('auth:login', clone(data)),
  register: (data) => ipcRenderer.invoke('auth:register', clone(data)),
  // Users
  getUsers: (params) => ipcRenderer.invoke('users:getList', clone(params)),
  createUser: (data) => ipcRenderer.invoke('users:create', clone(data)),
  updateUser: (data) => ipcRenderer.invoke('users:update', clone(data)),
  deleteUser: (id) => ipcRenderer.invoke('users:delete', id),
  // Logs
  getLogs: (params) => ipcRenderer.invoke('logs:getList', clone(params)),
  // Dashboard
  getStats: () => ipcRenderer.invoke('dashboard:getStats')
});
