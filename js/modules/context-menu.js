import { store } from '../state.js';
import { confirmDialog, promptDialog, showToast } from '../utils/ui.js';

let activeMenu = null;

export function initContextMenu() {
  document.addEventListener('click', closeContextMenu);
  document.addEventListener('scroll', closeContextMenu, true);
  window.addEventListener('resize', closeContextMenu);
}

export function closeContextMenu() {
  if (activeMenu) {
    activeMenu.remove();
    activeMenu = null;
  }
}

export function showShortcutContextMenu(e, shortcutId) {
  e.preventDefault();
  e.stopPropagation();
  closeContextMenu();

  const ws = store.getActiveWorkspace();
  let targetShortcut = null;
  let currentFolder = null;

  for (const f of ws.folders) {
    const sc = f.shortcuts.find(s => s.id === shortcutId);
    if (sc) {
      targetShortcut = sc;
      currentFolder = f;
      break;
    }
  }

  if (!targetShortcut) return;

  const menu = document.createElement('div');
  menu.className = 'custom-context-menu';

  const items = [
    {
      label: 'Open',
      icon: '↗',
      action: () => { window.location.href = targetShortcut.url; }
    },
    {
      label: 'Open in new tab',
      icon: '❐',
      action: () => { window.open(targetShortcut.url, '_blank'); }
    },
    { type: 'separator' },
    {
      label: 'Edit shortcut',
      icon: '✎',
      action: () => { window.openEditShortcutModal(shortcutId); }
    },
    {
      label: 'Copy URL',
      icon: '📋',
      action: () => { navigator.clipboard.writeText(targetShortcut.url); }
    },
    { type: 'separator' },
    {
      label: 'Delete',
      icon: '🗑',
      danger: true,
      action: async () => {
        const confirmed = await confirmDialog({
          title: 'Delete Shortcut?',
          message: `"${targetShortcut.title}" will be removed.`,
          confirmLabel: 'Delete',
          danger: true
        });
        if (confirmed) {
          store.deleteShortcut(shortcutId);
          showToast('Shortcut deleted');
        }
      }
    }
  ];

  items.forEach(item => {
    if (item.type === 'separator') {
      const sep = document.createElement('div');
      sep.className = 'context-menu-separator';
      menu.appendChild(sep);
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `context-menu-item ${item.danger ? 'danger' : ''}`;
    // DOM APIs (not innerHTML): labels may contain user data (folder names)
    const iconSpan = document.createElement('span');
    iconSpan.className = 'context-item-icon';
    iconSpan.textContent = item.icon;
    const labelSpan = document.createElement('span');
    labelSpan.textContent = item.label;
    btn.append(iconSpan, labelSpan);
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeContextMenu();
      item.action();
    });
    menu.appendChild(btn);
  });

  document.body.appendChild(menu);
  positionMenu(menu, e.clientX, e.clientY);
  activeMenu = menu;
}

export function showFolderContextMenu(e, folderId) {
  e.preventDefault();
  e.stopPropagation();
  closeContextMenu();

  const ws = store.getActiveWorkspace();
  const folder = ws.folders.find(f => f.id === folderId);
  if (!folder) return;

  const menu = document.createElement('div');
  menu.className = 'custom-context-menu';

  const items = [
    {
      label: 'Add shortcut here',
      icon: '+',
      action: () => { window.openAddShortcutModal(folderId); }
    },
    {
      label: 'Rename folder',
      icon: '✎',
      action: async () => {
        const newName = await promptDialog({
          title: 'Rename Folder',
          initialValue: folder.name,
          confirmLabel: 'Rename'
        });
        if (newName) {
          store.updateFolder(folderId, { name: newName });
          showToast(`Folder renamed to "${newName}"`);
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Delete folder',
      icon: '🗑',
      danger: true,
      action: async () => {
        const confirmed = await confirmDialog({
          title: 'Delete Folder?',
          message: `"${folder.name}" and its ${folder.shortcuts.length} shortcut${folder.shortcuts.length === 1 ? '' : 's'} will be permanently removed.`,
          confirmLabel: 'Delete',
          danger: true
        });
        if (confirmed) {
          store.deleteFolder(folderId);
          showToast('Folder deleted');
        }
      }
    }
  ];

  items.forEach(item => {
    if (item.type === 'separator') {
      const sep = document.createElement('div');
      sep.className = 'context-menu-separator';
      menu.appendChild(sep);
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `context-menu-item ${item.danger ? 'danger' : ''}`;
    btn.innerHTML = `<span class="context-item-icon">${item.icon}</span><span>${item.label}</span>`;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeContextMenu();
      item.action();
    });
    menu.appendChild(btn);
  });

  document.body.appendChild(menu);
  positionMenu(menu, e.clientX, e.clientY);
  activeMenu = menu;
}

function positionMenu(menu, x, y) {
  const rect = menu.getBoundingClientRect();
  let left = x;
  let top = y;

  if (x + rect.width > window.innerWidth - 10) {
    left = window.innerWidth - rect.width - 10;
  }
  if (y + rect.height > window.innerHeight - 10) {
    top = window.innerHeight - rect.height - 10;
  }

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}
