import { store } from '../state.js';
import { getDomainLabel } from '../utils/favicon.js';

export function initCommandPalette() {
  const palette = document.querySelector('#commandPalette');
  const input = document.querySelector('#cmdInput');
  const resultsContainer = document.querySelector('#cmdResults');
  let selectedIndex = 0;
  let itemsList = [];

  if (!palette || !input || !resultsContainer) return;

  function openPalette() {
    palette.classList.remove('hidden');
    input.value = '';
    renderResults('');
    setTimeout(() => input.focus(), 50);
  }

  function closePalette() {
    palette.classList.add('hidden');
  }

  function getSearchableItems(query) {
    const q = query.toLowerCase().trim();
    const state = store.getState();
    const ws = store.getActiveWorkspace();
    const results = [];

    // 1. Shortcuts in active workspace
    ws.folders.forEach(folder => {
      folder.shortcuts.forEach(sc => {
        if (!q || sc.title.toLowerCase().includes(q) || sc.url.toLowerCase().includes(q) || folder.name.toLowerCase().includes(q)) {
          results.push({
            type: 'shortcut',
            title: sc.title,
            subtitle: `${folder.name} • ${getDomainLabel(sc.url)}`,
            icon: '🔗',
            action: () => { window.location.href = sc.url; }
          });
        }
      });
    });

    // 2. Workspaces
    state.workspaces.forEach(w => {
      if (!q || w.name.toLowerCase().includes(q)) {
        results.push({
          type: 'workspace',
          title: `Switch Workspace: ${w.name}`,
          subtitle: `Workspace`,
          icon: w.icon || '✦',
          action: () => { store.setActiveWorkspace(w.id); }
        });
      }
    });

    // 3. Quick Actions
    const actions = [
      {
        title: 'Add New Shortcut',
        subtitle: 'Shortcuts',
        icon: '+',
        action: () => { window.openAddShortcutModal(); }
      },
      {
        title: 'Open Settings & Customization',
        subtitle: 'Appearance, Wallpapers, Layout',
        icon: '⚙',
        action: () => { window.openSettingsDrawer(); }
      }
    ];

    actions.forEach(act => {
      if (!q || act.title.toLowerCase().includes(q) || act.subtitle.toLowerCase().includes(q)) {
        results.push({
          type: 'action',
          title: act.title,
          subtitle: act.subtitle,
          icon: act.icon,
          action: act.action
        });
      }
    });

    return results;
  }

  function renderResults(query) {
    itemsList = getSearchableItems(query);
    selectedIndex = 0;
    resultsContainer.innerHTML = '';

    if (itemsList.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cmd-no-results';
      empty.textContent = 'No matching shortcuts or commands found';
      resultsContainer.appendChild(empty);
      return;
    }

    itemsList.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = `cmd-item ${idx === selectedIndex ? 'selected' : ''}`;
      row.setAttribute('role', 'option');
      // DOM APIs (not innerHTML): titles/subtitles come from user shortcuts
      const iconEl = document.createElement('span');
      iconEl.className = 'cmd-item-icon';
      iconEl.textContent = item.icon;
      const textEl = document.createElement('div');
      textEl.className = 'cmd-item-text';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'cmd-item-title';
      titleSpan.textContent = item.title;
      const subSpan = document.createElement('span');
      subSpan.className = 'cmd-item-subtitle';
      subSpan.textContent = item.subtitle;
      textEl.append(titleSpan, subSpan);
      row.append(iconEl, textEl);
      row.addEventListener('click', () => {
        closePalette();
        item.action();
      });
      resultsContainer.appendChild(row);
    });
  }

  function updateSelection() {
    const rows = resultsContainer.querySelectorAll('.cmd-item');
    rows.forEach((row, idx) => {
      if (idx === selectedIndex) {
        row.classList.add('selected');
        row.scrollIntoView({ block: 'nearest' });
      } else {
        row.classList.remove('selected');
      }
    });
  }

  input.addEventListener('input', (e) => renderResults(e.target.value));

  palette.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % Math.max(1, itemsList.length);
      updateSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + itemsList.length) % Math.max(1, itemsList.length);
      updateSelection();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (itemsList[selectedIndex]) {
        closePalette();
        itemsList[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      closePalette();
    }
  });

  palette.addEventListener('click', (e) => {
    if (e.target === palette) closePalette();
  });

  // Global hotkeys (Ctrl+K or Cmd+K)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (palette.classList.contains('hidden')) {
        openPalette();
      } else {
        closePalette();
      }
    }
  });

  window.openCommandPalette = openPalette;
}
