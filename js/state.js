import StorageAdapter, { DEFAULT_STATE } from './storage.js';

class StateStore {
  constructor() {
    this.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    this.listeners = new Map(); // key -> { fn, filter }
    this._saveTimer = null;
    this._notifyTimer = null;
  }

  async init() {
    this.state = await StorageAdapter.loadState();
    this._notifyAll();
  }

  /**
   * Subscribe with an optional filter key so the listener only fires
   * when that part of state is dirty. Keys: 'workspace', 'settings', 'all'.
   * Default 'all' fires on every change.
   */
  subscribe(listener, filter = 'all') {
    const id = Symbol();
    this.listeners.set(id, { fn: listener, filter });
    return () => this.listeners.delete(id);
  }

  _notifyAll() {
    for (const { fn } of this.listeners.values()) {
      try { fn(this.state); } catch (err) { console.error('Subscriber error:', err); }
    }
  }

  _notifyFiltered(dirtyKey) {
    for (const { fn, filter } of this.listeners.values()) {
      if (filter === 'all' || filter === dirtyKey) {
        try { fn(this.state); } catch (err) { console.error('Subscriber error:', err); }
      }
    }
    this._scheduleSave();
  }

  _scheduleSave() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      StorageAdapter.saveState(this.state);
    }, 300);
  }

  getState() {
    return this.state;
  }

  // Workspace Actions
  getActiveWorkspace() {
    const ws = this.state.workspaces.find(w => w.id === this.state.activeWorkspaceId);
    return ws || this.state.workspaces[0];
  }

  setActiveWorkspace(workspaceId) {
    if (this.state.workspaces.some(w => w.id === workspaceId)) {
      this.state.activeWorkspaceId = workspaceId;
      this._notifyFiltered('workspace');
    }
  }

  addWorkspace(name, icon = '✦') {
    const newWs = {
      id: 'ws-' + Date.now(),
      name,
      icon,
      folders: [
        {
          id: 'folder-' + Date.now(),
          name: 'Main Shortcuts',
          icon: '⚡',
          order: 0,
          collapsed: false,
          shortcuts: []
        }
      ]
    };
    this.state.workspaces.push(newWs);
    this.state.activeWorkspaceId = newWs.id;
    this._notifyFiltered('workspace');
    return newWs;
  }

  renameWorkspace(workspaceId, name, icon) {
    const ws = this.state.workspaces.find(w => w.id === workspaceId);
    if (ws) {
      if (name) ws.name = name;
      if (icon) ws.icon = icon;
      this._notifyFiltered('workspace');
    }
  }

  deleteWorkspace(workspaceId) {
    if (this.state.workspaces.length <= 1) return false;
    this.state.workspaces = this.state.workspaces.filter(w => w.id !== workspaceId);
    if (this.state.activeWorkspaceId === workspaceId) {
      this.state.activeWorkspaceId = this.state.workspaces[0].id;
    }
    this._notifyFiltered('workspace');
    return true;
  }

  // Folder Actions
  addFolder(name, icon = '📁') {
    const ws = this.getActiveWorkspace();
    const newFolder = {
      id: 'folder-' + Date.now(),
      name: name || 'New Folder',
      icon,
      order: ws.folders.length,
      collapsed: false,
      shortcuts: []
    };
    ws.folders.push(newFolder);
    this._notifyFiltered('workspace');
    return newFolder;
  }

  updateFolder(folderId, { name, icon, collapsed }) {
    const ws = this.getActiveWorkspace();
    const folder = ws.folders.find(f => f.id === folderId);
    if (folder) {
      if (name !== undefined) folder.name = name;
      if (icon !== undefined) folder.icon = icon;
      if (collapsed !== undefined) folder.collapsed = collapsed;
      this._notifyFiltered('workspace');
    }
  }

  deleteFolder(folderId) {
    const ws = this.getActiveWorkspace();
    ws.folders = ws.folders.filter(f => f.id !== folderId);
    this._notifyFiltered('workspace');
  }

  reorderFolders(newOrderIds) {
    const ws = this.getActiveWorkspace();
    const folderMap = new Map(ws.folders.map(f => [f.id, f]));
    const reordered = [];
    newOrderIds.forEach((id, index) => {
      const folder = folderMap.get(id);
      if (folder) {
        folder.order = index;
        reordered.push(folder);
      }
    });
    ws.folders = reordered;
    this._notifyFiltered('workspace');
  }

  // Shortcut Actions
  addShortcut(folderId, { title, url, iconType = 'favicon', iconValue = '' }) {
    const ws = this.getActiveWorkspace();
    let folder = ws.folders.find(f => f.id === folderId);
    if (!folder) {
      folder = ws.folders[0];
    }
    if (!folder) return null;

    let formattedUrl = url.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = 'https://' + formattedUrl;
    }

    const shortcut = {
      id: 'sc-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      title: title.trim() || 'New Shortcut',
      url: formattedUrl,
      iconType,
      iconValue,
      order: folder.shortcuts.length
    };

    folder.shortcuts.push(shortcut);
    this._notifyFiltered('workspace');
    return shortcut;
  }

  updateShortcut(shortcutId, { title, url, iconType, iconValue, targetFolderId }) {
    const ws = this.getActiveWorkspace();
    let currentFolder = null;
    let shortcutIndex = -1;

    for (const f of ws.folders) {
      const idx = f.shortcuts.findIndex(s => s.id === shortcutId);
      if (idx !== -1) {
        currentFolder = f;
        shortcutIndex = idx;
        break;
      }
    }

    if (!currentFolder || shortcutIndex === -1) return;

    const shortcut = currentFolder.shortcuts[shortcutIndex];

    if (title !== undefined) shortcut.title = title.trim();
    if (url !== undefined) {
      let formattedUrl = url.trim();
      if (!/^https?:\/\//i.test(formattedUrl)) {
        formattedUrl = 'https://' + formattedUrl;
      }
      shortcut.url = formattedUrl;
    }
    if (iconType !== undefined) shortcut.iconType = iconType;
    if (iconValue !== undefined) shortcut.iconValue = iconValue;

    // Move folder if changed
    if (targetFolderId && targetFolderId !== currentFolder.id) {
      const newFolder = ws.folders.find(f => f.id === targetFolderId);
      if (newFolder) {
        currentFolder.shortcuts.splice(shortcutIndex, 1);
        shortcut.order = newFolder.shortcuts.length;
        newFolder.shortcuts.push(shortcut);
      }
    }

    this._notifyFiltered('workspace');
  }

  deleteShortcut(shortcutId) {
    const ws = this.getActiveWorkspace();
    for (const folder of ws.folders) {
      const idx = folder.shortcuts.findIndex(s => s.id === shortcutId);
      if (idx !== -1) {
        folder.shortcuts.splice(idx, 1);
        this._notifyFiltered('workspace');
        return true;
      }
    }
    return false;
  }

  moveShortcut(shortcutId, targetFolderId, targetIndex = 0) {
    const ws = this.getActiveWorkspace();
    let sourceFolder = null;
    let shortcutToMove = null;

    for (const f of ws.folders) {
      const idx = f.shortcuts.findIndex(s => s.id === shortcutId);
      if (idx !== -1) {
        sourceFolder = f;
        shortcutToMove = f.shortcuts.splice(idx, 1)[0];
        break;
      }
    }

    if (!shortcutToMove) return;

    const targetFolder = ws.folders.find(f => f.id === targetFolderId) || sourceFolder;
    if (!targetFolder) return;

    targetFolder.shortcuts.splice(targetIndex, 0, shortcutToMove);

    // Update order values
    targetFolder.shortcuts.forEach((sc, idx) => {
      sc.order = idx;
    });

    this._notifyFiltered('workspace');
  }

  reorderShortcutsInFolder(folderId, shortcutIds) {
    const ws = this.getActiveWorkspace();
    const folder = ws.folders.find(f => f.id === folderId);
    if (!folder) return;

    const map = new Map(folder.shortcuts.map(s => [s.id, s]));
    const reordered = [];
    shortcutIds.forEach((id, idx) => {
      const item = map.get(id);
      if (item) {
        item.order = idx;
        reordered.push(item);
      }
    });
    folder.shortcuts = reordered;
    this._notifyFiltered('workspace');
  }

  // Settings & Customization
  updateSettings(newSettings) {
    // Shallow no-op guard: slider 'input' events fire continuously while
    // dragging; skipping identical values avoids cascading notifications,
    // CSS token writes and debounced storage saves for unchanged state.
    const current = this.state.settings;
    const changed = Object.keys(newSettings).some((key) => {
      const next = newSettings[key];
      if (typeof next === 'object' && next !== null) {
        return Object.keys(next).some((k) => current[key][k] !== next[k]);
      }
      return current[key] !== next;
    });
    if (!changed) return;

    this.state.settings = {
      ...this.state.settings,
      ...newSettings,
      clock: {
        ...this.state.settings.clock,
        ...(newSettings.clock || {})
      },
      visibleSections: {
        ...this.state.settings.visibleSections,
        ...(newSettings.visibleSections || {})
      },
      wallpaper: {
        ...this.state.settings.wallpaper,
        ...(newSettings.wallpaper || {})
      }
    };
    this._notifyFiltered('settings');
  }

  // Import / Export
  importFullState(newState) {
    this.state = StorageAdapter.mergeWithDefaults(newState);
    this._notifyAll();
    this._scheduleSave();
  }

  resetToDefaults() {
    this.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    this._notifyAll();
    this._scheduleSave();
  }
}

export const store = new StateStore();
