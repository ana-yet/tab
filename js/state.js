import StorageAdapter, { DEFAULT_STATE } from './storage.js';
import { cloneState, createEntityId, DATA_LIMITS, normalizeHttpUrl, normalizeState } from './local-data-schema.js';

const cleanText = (value, fallback, max) => {
  const cleaned = String(value ?? '').trim();
  return (cleaned || fallback).slice(0, max);
};

const formatUrl = (value, path = 'url') => {
  let url = String(value ?? '').trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return normalizeHttpUrl(url, path);
};

class StateStore {
  constructor() {
    this.state = cloneState(DEFAULT_STATE);
    this.listeners = new Map();
    this._saveTimer = null;
    this._saveInFlight = null;
    this._savePending = false;
    this._storageErrorVisible = false;
  }

  async init() {
    this.state = await StorageAdapter.loadState();
    this._notifyAll();
    const notice = StorageAdapter.consumeNotice();
    if (notice) this._emitPersistenceNotice(notice);
  }

  subscribe(listener, filter = 'all') {
    const id = Symbol();
    this.listeners.set(id, { fn: listener, filter });
    return () => this.listeners.delete(id);
  }

  _notifyAll() {
    for (const { fn } of this.listeners.values()) {
      try { fn(this.state); } catch (error) { console.error('Subscriber error:', error); }
    }
  }

  _notifyFiltered(dirtyKey) {
    for (const { fn, filter } of this.listeners.values()) {
      if (filter === 'all' || filter === dirtyKey) {
        try { fn(this.state); } catch (error) { console.error('Subscriber error:', error); }
      }
    }
    this._scheduleSave();
  }

  _emitPersistenceNotice(detail) {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('newtab:persistence-notice', { detail }));
    }
  }

  _scheduleSave() {
    this._savePending = true;
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      void this._flushSave();
    }, 300);
  }

  async _flushSave() {
    if (this._saveInFlight) return this._saveInFlight;
    this._saveInFlight = (async () => {
      while (this._savePending) {
        this._savePending = false;
        const saved = await StorageAdapter.saveState(cloneState(this.state));
        if (!saved) {
          if (!this._storageErrorVisible) {
            this._storageErrorVisible = true;
            this._emitPersistenceNotice({
              type: 'error',
              message: 'Changes could not be saved locally. Check extension storage and export a backup if the problem continues.'
            });
          }
          return false;
        }
        this._storageErrorVisible = false;
      }
      return true;
    })();

    try { return await this._saveInFlight; }
    finally { this._saveInFlight = null; }
  }

  async flush() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    return this._flushSave();
  }

  getState() { return this.state; }

  getActiveWorkspace() {
    return this.state.workspaces.find((workspace) => workspace.id === this.state.activeWorkspaceId)
      || this.state.workspaces[0];
  }

  setActiveWorkspace(workspaceId) {
    if (this.state.workspaces.some((workspace) => workspace.id === workspaceId)) {
      this.state.activeWorkspaceId = workspaceId;
      this._notifyFiltered('workspace');
    }
  }

  addWorkspace(name, icon = '✦') {
    if (this.state.workspaces.length >= DATA_LIMITS.workspaces) return null;
    const newWorkspace = {
      id: createEntityId('ws'),
      name: cleanText(name, 'New Workspace', DATA_LIMITS.nameLength),
      icon: cleanText(icon, '✦', DATA_LIMITS.iconLength),
      folders: [{
        id: createEntityId('folder'), name: 'Main Shortcuts', icon: '⚡', order: 0,
        collapsed: false, shortcuts: []
      }]
    };
    this.state.workspaces.push(newWorkspace);
    this.state.activeWorkspaceId = newWorkspace.id;
    this._notifyFiltered('workspace');
    return newWorkspace;
  }

  renameWorkspace(workspaceId, name, icon) {
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) return false;
    if (name !== undefined) workspace.name = cleanText(name, workspace.name, DATA_LIMITS.nameLength);
    if (icon !== undefined) workspace.icon = cleanText(icon, workspace.icon, DATA_LIMITS.iconLength);
    this._notifyFiltered('workspace');
    return true;
  }

  deleteWorkspace(workspaceId) {
    if (this.state.workspaces.length <= 1) return false;
    this.state.workspaces = this.state.workspaces.filter((workspace) => workspace.id !== workspaceId);
    if (this.state.activeWorkspaceId === workspaceId) this.state.activeWorkspaceId = this.state.workspaces[0].id;
    this._notifyFiltered('workspace');
    return true;
  }

  addFolder(name, icon = '📁') {
    const workspace = this.getActiveWorkspace();
    if (!workspace || workspace.folders.length >= DATA_LIMITS.foldersPerWorkspace) return null;
    const folder = {
      id: createEntityId('folder'),
      name: cleanText(name, 'New Folder', DATA_LIMITS.nameLength),
      icon: cleanText(icon, '📁', DATA_LIMITS.iconLength),
      order: workspace.folders.length, collapsed: false, shortcuts: []
    };
    workspace.folders.push(folder);
    this._notifyFiltered('workspace');
    return folder;
  }

  updateFolder(folderId, { name, icon, collapsed }) {
    const folder = this.getActiveWorkspace().folders.find((item) => item.id === folderId);
    if (!folder) return false;
    if (name !== undefined) folder.name = cleanText(name, folder.name, DATA_LIMITS.nameLength);
    if (icon !== undefined) folder.icon = cleanText(icon, folder.icon, DATA_LIMITS.iconLength);
    if (collapsed !== undefined) folder.collapsed = Boolean(collapsed);
    this._notifyFiltered('workspace');
    return true;
  }

  deleteFolder(folderId) {
    const workspace = this.getActiveWorkspace();
    const length = workspace.folders.length;
    workspace.folders = workspace.folders.filter((folder) => folder.id !== folderId);
    if (workspace.folders.length === length) return false;
    this._notifyFiltered('workspace');
    return true;
  }

  reorderFolders(newOrderIds) {
    const workspace = this.getActiveWorkspace();
    const folderMap = new Map(workspace.folders.map((folder) => [folder.id, folder]));
    const orderedIds = [...new Set(newOrderIds)].filter((id) => folderMap.has(id));
    for (const folder of workspace.folders) if (!orderedIds.includes(folder.id)) orderedIds.push(folder.id);
    workspace.folders = orderedIds.map((id, order) => ({ ...folderMap.get(id), order }));
    this._notifyFiltered('workspace');
  }

  addShortcut(folderId, { title, url, iconType = 'favicon', iconValue = '' }) {
    const workspace = this.getActiveWorkspace();
    const folder = workspace.folders.find((item) => item.id === folderId) || workspace.folders[0];
    if (!folder || folder.shortcuts.length >= DATA_LIMITS.shortcutsPerFolder) return null;
    let normalizedUrl;
    try { normalizedUrl = formatUrl(url, 'shortcut.url'); } catch { return null; }
    const allowedIconTypes = ['favicon', 'emoji', 'custom-url'];
    const normalizedIconType = allowedIconTypes.includes(iconType) ? iconType : 'favicon';
    let normalizedIconValue = cleanText(iconValue, '',
      normalizedIconType === 'custom-url' ? DATA_LIMITS.urlLength : DATA_LIMITS.iconLength);
    if (normalizedIconType === 'custom-url' && normalizedIconValue) {
      try { normalizedIconValue = formatUrl(normalizedIconValue, 'shortcut.iconValue'); } catch { return null; }
    }
    const shortcut = {
      id: createEntityId('sc'),
      title: cleanText(title, 'New Shortcut', DATA_LIMITS.titleLength),
      url: normalizedUrl, iconType: normalizedIconType, iconValue: normalizedIconValue,
      order: folder.shortcuts.length
    };
    folder.shortcuts.push(shortcut);
    this._notifyFiltered('workspace');
    return shortcut;
  }

  updateShortcut(shortcutId, { title, url, iconType, iconValue, targetFolderId }) {
    const workspace = this.getActiveWorkspace();
    let currentFolder;
    let shortcutIndex = -1;
    for (const folder of workspace.folders) {
      const index = folder.shortcuts.findIndex((shortcut) => shortcut.id === shortcutId);
      if (index !== -1) { currentFolder = folder; shortcutIndex = index; break; }
    }
    if (!currentFolder) return false;

    const shortcut = currentFolder.shortcuts[shortcutIndex];
    const nextIconType = iconType === undefined ? shortcut.iconType : iconType;
    if (!['favicon', 'emoji', 'custom-url'].includes(nextIconType)) return false;
    let nextUrl = shortcut.url;
    let nextIconValue = iconValue === undefined ? shortcut.iconValue : cleanText(iconValue, '',
      nextIconType === 'custom-url' ? DATA_LIMITS.urlLength : DATA_LIMITS.iconLength);
    try {
      if (url !== undefined) nextUrl = formatUrl(url, 'shortcut.url');
      if (nextIconType === 'custom-url' && nextIconValue) nextIconValue = formatUrl(nextIconValue, 'shortcut.iconValue');
    } catch { return false; }

    if (title !== undefined) shortcut.title = cleanText(title, shortcut.title, DATA_LIMITS.titleLength);
    shortcut.url = nextUrl;
    shortcut.iconType = nextIconType;
    shortcut.iconValue = nextIconValue;

    if (targetFolderId && targetFolderId !== currentFolder.id) {
      const targetFolder = workspace.folders.find((folder) => folder.id === targetFolderId);
      if (targetFolder && targetFolder.shortcuts.length < DATA_LIMITS.shortcutsPerFolder) {
        currentFolder.shortcuts.splice(shortcutIndex, 1);
        shortcut.order = targetFolder.shortcuts.length;
        targetFolder.shortcuts.push(shortcut);
      }
    }
    this._notifyFiltered('workspace');
    return true;
  }

  deleteShortcut(shortcutId) {
    for (const folder of this.getActiveWorkspace().folders) {
      const index = folder.shortcuts.findIndex((shortcut) => shortcut.id === shortcutId);
      if (index !== -1) {
        folder.shortcuts.splice(index, 1);
        folder.shortcuts.forEach((shortcut, order) => { shortcut.order = order; });
        this._notifyFiltered('workspace');
        return true;
      }
    }
    return false;
  }

  moveShortcut(shortcutId, targetFolderId, targetIndex = 0) {
    const workspace = this.getActiveWorkspace();
    let sourceFolder;
    let shortcut;
    for (const folder of workspace.folders) {
      const index = folder.shortcuts.findIndex((item) => item.id === shortcutId);
      if (index !== -1) { sourceFolder = folder; shortcut = folder.shortcuts.splice(index, 1)[0]; break; }
    }
    if (!shortcut) return false;
    const targetFolder = workspace.folders.find((folder) => folder.id === targetFolderId) || sourceFolder;
    const index = Math.max(0, Math.min(Number(targetIndex) || 0, targetFolder.shortcuts.length));
    targetFolder.shortcuts.splice(index, 0, shortcut);
    for (const folder of new Set([sourceFolder, targetFolder])) {
      folder.shortcuts.forEach((item, order) => { item.order = order; });
    }
    this._notifyFiltered('workspace');
    return true;
  }

  reorderShortcutsInFolder(folderId, shortcutIds) {
    const folder = this.getActiveWorkspace().folders.find((item) => item.id === folderId);
    if (!folder) return false;
    const shortcutMap = new Map(folder.shortcuts.map((shortcut) => [shortcut.id, shortcut]));
    const orderedIds = [...new Set(shortcutIds)].filter((id) => shortcutMap.has(id));
    for (const shortcut of folder.shortcuts) if (!orderedIds.includes(shortcut.id)) orderedIds.push(shortcut.id);
    folder.shortcuts = orderedIds.map((id, order) => ({ ...shortcutMap.get(id), order }));
    this._notifyFiltered('workspace');
    return true;
  }

  updateSettings(newSettings) {
    const current = this.state.settings;
    const changed = Object.keys(newSettings).some((key) => {
      const next = newSettings[key];
      if (typeof next === 'object' && next !== null) {
        return Object.keys(next).some((nestedKey) => current[key][nestedKey] !== next[nestedKey]);
      }
      return current[key] !== next;
    });
    if (!changed) return false;

    const settings = {
      ...current, ...newSettings,
      clock: { ...current.clock, ...(newSettings.clock || {}) },
      visibleSections: { ...current.visibleSections, ...(newSettings.visibleSections || {}) },
      wallpaper: { ...current.wallpaper, ...(newSettings.wallpaper || {}) }
    };
    this.state.settings = normalizeState({ ...this.state, settings }).settings;
    this._notifyFiltered('settings');
    return true;
  }

  importFullState(newState) {
    this.state = StorageAdapter.mergeWithDefaults(newState);
    this._notifyAll();
    this._scheduleSave();
    return true;
  }

  resetToDefaults() {
    this.state = cloneState(DEFAULT_STATE);
    this._notifyAll();
    this._scheduleSave();
  }
}

export const store = new StateStore();
