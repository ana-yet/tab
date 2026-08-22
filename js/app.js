import { store } from './state.js';
import { initClock } from './modules/clock.js';
import { initWallpaper } from './modules/wallpaper.js';
import { initSearch } from './modules/search.js';
import { initFavorites } from './modules/favorites.js';
import { initShortcutsModal } from './modules/shortcuts-modal.js';
import { initContextMenu } from './modules/context-menu.js';
import { initCommandPalette } from './modules/command-palette.js';
import { initSettings } from './modules/settings.js';

document.addEventListener('DOMContentLoaded', async () => {
  // 1. Load persisted store state
  await store.init();

  // 2. Initialize feature modules
  initWallpaper();
  initClock();
  initSearch();
  initShortcutsModal();
  initContextMenu();
  initFavorites();
  initCommandPalette();
  initSettings();

  // 3. Register global keyboard hotkeys
  document.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const isTyping = activeEl && (
      activeEl.tagName === 'INPUT' ||
      activeEl.tagName === 'TEXTAREA' ||
      activeEl.isContentEditable
    );

    if (isTyping) {
      if (e.key === 'Escape') {
        activeEl.blur();
      }
      return;
    }

    // '/' -> Focus Search
    if (e.key === '/') {
      e.preventDefault();
      const searchInput = document.querySelector('#searchInput');
      if (searchInput) searchInput.focus();
    }

    // 'n' or 'N' -> Add Shortcut
    if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (window.openAddShortcutModal) window.openAddShortcutModal();
    }

    // 'c' or 'C' -> Open Customization Drawer
    if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (window.openSettingsDrawer) window.openSettingsDrawer();
    }

    // 1-9 -> Quick open shortcut in first folder
    if (e.key >= '1' && e.key <= '9' && !e.ctrlKey && !e.metaKey) {
      const idx = parseInt(e.key, 10) - 1;
      const ws = store.getActiveWorkspace();
      if (ws && ws.folders[0] && ws.folders[0].shortcuts[idx]) {
        const sc = ws.folders[0].shortcuts[idx];
        window.location.href = sc.url;
      }
    }
  });

  // Handle section visibility
  store.subscribe((state) => {
    const clockSec = document.querySelector('.header');
    const searchSec = document.querySelector('.search-section');

    if (clockSec) {
      clockSec.style.display = state.settings.visibleSections.clock ? 'block' : 'none';
    }
    if (searchSec) {
      searchSec.style.display = state.settings.visibleSections.search ? 'block' : 'none';
    }
  }, 'settings');
});
