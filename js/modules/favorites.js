import { store } from '../state.js';
import { getFaviconUrl, getDomainLabel, getFallbackEmoji } from '../utils/favicon.js';
import { showShortcutContextMenu, showFolderContextMenu } from './context-menu.js';
import { promptDialog, showToast } from '../utils/ui.js';

let draggedType = null;
let draggedId = null;
let draggedSourceFolderId = null;
let lastRenderHash = '';

export function initFavorites() {
  const container = document.querySelector('#workspaceContainer');
  if (!container) return;

  function getStateHash() {
    const state = store.getState();
    const ws = store.getActiveWorkspace();
    // Lightweight hash: workspace id + folder count + shortcut ids + visibility
    const parts = [
      state.activeWorkspaceId,
      state.settings.visibleSections.favorites,
      state.workspaces.length
    ];
    if (ws) {
      for (const f of ws.folders) {
        parts.push(f.id, f.name, f.icon, f.collapsed, f.shortcuts.length);
        for (const s of f.shortcuts) {
          parts.push(s.id, s.title, s.url, s.iconType, s.order);
        }
      }
    }
    // Also include workspace names for tab display
    for (const w of state.workspaces) {
      parts.push(w.id, w.name, w.icon);
    }
    return parts.join('|');
  }

  function render() {
    const hash = getStateHash();
    if (hash === lastRenderHash) return;
    lastRenderHash = hash;

    container.innerHTML = '';
    const state = store.getState();
    const ws = store.getActiveWorkspace();

    if (!state.settings.visibleSections.favorites) {
      container.style.display = 'none';
      return;
    }
    container.style.display = 'block';

    // Use DocumentFragment for batch DOM insertion
    const fragment = document.createDocumentFragment();

    // 1. Workspace Switcher Header
    const wsHeader = document.createElement('div');
    wsHeader.className = 'workspace-header';

    const wsTabs = document.createElement('div');
    wsTabs.className = 'workspace-tabs';

    state.workspaces.forEach(w => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `workspace-tab ${w.id === ws.id ? 'active' : ''}`;
      // DOM APIs (not innerHTML): workspace names are user-controlled
      const wsIcon = document.createElement('span');
      wsIcon.className = 'ws-icon';
      wsIcon.textContent = w.icon || '✦';
      const wsName = document.createElement('span');
      wsName.textContent = w.name;
      tab.append(wsIcon, wsName);
      tab.addEventListener('click', () => store.setActiveWorkspace(w.id));
      wsTabs.appendChild(tab);
    });

    const addWsBtn = document.createElement('button');
    addWsBtn.type = 'button';
    addWsBtn.className = 'add-workspace-btn';
    addWsBtn.title = 'Create new workspace';
    addWsBtn.innerHTML = '<span>+</span>';
    addWsBtn.addEventListener('click', async () => {
      const name = await promptDialog({
        title: 'New Workspace',
        message: 'Workspaces let you keep separate sets of folders and shortcuts.',
        placeholder: 'e.g. Work, Personal',
        confirmLabel: 'Create'
      });
      if (name) {
        store.addWorkspace(name);
        showToast(`Workspace "${name}" created`);
      }
    });
    wsTabs.appendChild(addWsBtn);

    wsHeader.appendChild(wsTabs);
    fragment.appendChild(wsHeader);

    // 2. Folders List
    const foldersContainer = document.createElement('div');
    foldersContainer.className = 'folders-container';

    ws.folders.forEach((folder) => {
      foldersContainer.appendChild(renderFolder(folder));
    });

    // Add Folder button
    const addFolderBtn = document.createElement('button');
    addFolderBtn.type = 'button';
    addFolderBtn.className = 'add-folder-button';
    addFolderBtn.innerHTML = '<span>+ Add Folder</span>';
    addFolderBtn.addEventListener('click', async () => {
      const name = await promptDialog({
        title: 'New Folder',
        placeholder: 'e.g. Design Tools',
        confirmLabel: 'Create'
      });
      if (name) {
        store.addFolder(name);
        showToast(`Folder "${name}" created`);
      }
    });
    foldersContainer.appendChild(addFolderBtn);

    fragment.appendChild(foldersContainer);
    container.appendChild(fragment);
  }

  function renderFolder(folder) {
    const folderEl = document.createElement('div');
    folderEl.className = `folder-card ${folder.collapsed ? 'collapsed' : ''}`;
    folderEl.dataset.folderId = folder.id;
    folderEl.draggable = true;

    folderEl.addEventListener('dragstart', (e) => {
      e.stopPropagation();
      draggedType = 'folder';
      draggedId = folder.id;
      folderEl.classList.add('dragging');
    });

    folderEl.addEventListener('dragend', () => {
      draggedType = null;
      draggedId = null;
      folderEl.classList.remove('dragging');
    });

    folderEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (draggedType === 'shortcut' && !folderEl.classList.contains('drag-over-folder')) {
        // dragover fires continuously; only mutate the class once
        folderEl.classList.add('drag-over-folder');
      }
    });

    folderEl.addEventListener('dragleave', () => {
      folderEl.classList.remove('drag-over-folder');
    });

    folderEl.addEventListener('drop', (e) => {
      e.preventDefault();
      folderEl.classList.remove('drag-over-folder');
      if (draggedType === 'shortcut' && draggedId) {
        store.moveShortcut(draggedId, folder.id, folder.shortcuts.length);
      }
    });

    // Folder Header
    const header = document.createElement('div');
    header.className = 'folder-header';

    const titleArea = document.createElement('div');
    titleArea.className = 'folder-title-area';
    // DOM APIs (not innerHTML): folder names are user-controlled
    const dragHandle = document.createElement('span');
    dragHandle.className = 'folder-drag-handle';
    dragHandle.textContent = '⋮⋮';
    dragHandle.setAttribute('aria-hidden', 'true');

    const folderIcon = document.createElement('span');
    folderIcon.className = 'folder-icon';
    folderIcon.textContent = folder.icon || '📁';

    const folderName = document.createElement('h3');
    folderName.className = 'folder-name';
    folderName.textContent = folder.name;

    const folderCount = document.createElement('span');
    folderCount.className = 'folder-count';
    folderCount.textContent = folder.shortcuts.length;

    titleArea.append(dragHandle, folderIcon, folderName, folderCount);

    const actionsArea = document.createElement('div');
    actionsArea.className = 'folder-actions';

    const addSiteBtn = document.createElement('button');
    addSiteBtn.type = 'button';
    addSiteBtn.className = 'folder-action-btn';
    addSiteBtn.title = 'Add shortcut to this folder';
    addSiteBtn.innerHTML = '+ Site';
    addSiteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.openAddShortcutModal(folder.id);
    });

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'folder-action-btn icon-only';
    moreBtn.title = 'Folder options';
    moreBtn.innerHTML = '⋮';
    moreBtn.addEventListener('click', (e) => {
      showFolderContextMenu(e, folder.id);
    });

    header.addEventListener('contextmenu', (e) => showFolderContextMenu(e, folder.id));

    actionsArea.appendChild(addSiteBtn);
    actionsArea.appendChild(moreBtn);
    header.appendChild(titleArea);
    header.appendChild(actionsArea);
    folderEl.appendChild(header);

    // Shortcuts Grid
    const grid = document.createElement('div');
    grid.className = 'shortcuts-grid';

    if (folder.shortcuts.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'empty-folder-state';
      const emptyText = document.createElement('span');
      emptyText.textContent = 'No shortcuts yet';
      const inlineAddBtn = document.createElement('button');
      inlineAddBtn.type = 'button';
      inlineAddBtn.className = 'inline-add-btn';
      inlineAddBtn.textContent = '+ Add shortcut';
      inlineAddBtn.addEventListener('click', () => {
        window.openAddShortcutModal(folder.id);
      });
      emptyState.append(emptyText, inlineAddBtn);
      grid.appendChild(emptyState);
    } else {
      folder.shortcuts.forEach((sc, scIndex) => {
        grid.appendChild(renderShortcut(sc, folder.id, scIndex));
      });
    }

    folderEl.appendChild(grid);
    return folderEl;
  }

  function renderShortcut(sc, folderId, index) {
    const card = document.createElement('a');
    card.className = 'shortcut-card';
    card.href = sc.url;
    card.dataset.shortcutId = sc.id;
    card.draggable = true;

    // Icon
    const iconWrapper = document.createElement('div');
    iconWrapper.className = 'shortcut-icon-wrapper';

    if (sc.iconType === 'emoji' && sc.iconValue) {
      iconWrapper.textContent = sc.iconValue;
    } else if (sc.iconType === 'custom-url' && sc.iconValue) {
      const img = document.createElement('img');
      img.src = sc.iconValue;
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => { iconWrapper.textContent = getFallbackEmoji(sc.title); };
      iconWrapper.appendChild(img);
    } else {
      const favUrl = getFaviconUrl(sc.url);
      if (favUrl) {
        const img = document.createElement('img');
        img.src = favUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => { iconWrapper.textContent = getFallbackEmoji(sc.title); };
        iconWrapper.appendChild(img);
      } else {
        iconWrapper.textContent = getFallbackEmoji(sc.title);
      }
    }

    // Text
    const textWrapper = document.createElement('div');
    textWrapper.className = 'shortcut-text';

    const titleEl = document.createElement('span');
    titleEl.className = 'shortcut-title';
    titleEl.textContent = sc.title;

    const domainEl = document.createElement('span');
    domainEl.className = 'shortcut-domain';
    domainEl.textContent = getDomainLabel(sc.url);

    textWrapper.appendChild(titleEl);
    textWrapper.appendChild(domainEl);
    card.appendChild(iconWrapper);
    card.appendChild(textWrapper);

    // Context menu
    card.addEventListener('contextmenu', (e) => showShortcutContextMenu(e, sc.id));

    // Drag events
    card.addEventListener('dragstart', (e) => {
      e.stopPropagation();
      draggedType = 'shortcut';
      draggedId = sc.id;
      draggedSourceFolderId = folderId;
      card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => {
      draggedType = null;
      draggedId = null;
      draggedSourceFolderId = null;
      card.classList.remove('dragging');
    });

    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (draggedType === 'shortcut' && !card.classList.contains('drag-target')) {
        // dragover fires continuously; only mutate the class once
        card.classList.add('drag-target');
      }
    });

    card.addEventListener('dragleave', () => {
      card.classList.remove('drag-target');
    });

    card.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      card.classList.remove('drag-target');
      if (draggedType === 'shortcut' && draggedId && draggedId !== sc.id) {
        store.moveShortcut(draggedId, folderId, index);
      }
    });

    return card;
  }

  // Only listen to workspace changes, skip settings-only updates
  store.subscribe(() => render(), 'workspace');
  render();
}
