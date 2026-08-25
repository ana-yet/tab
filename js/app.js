import { store } from './state.js';
import { initClock } from './modules/clock.js';
import { initWallpaper } from './modules/wallpaper.js';
import { initSearch } from './modules/search.js';
import { initFavorites } from './modules/favorites.js';
import { initShortcutsModal } from './modules/shortcuts-modal.js';
import { initContextMenu } from './modules/context-menu.js';
import { initCommandPalette } from './modules/command-palette.js';
import { initSettings } from './modules/settings.js';
import { initLocalSyncBridge } from './sync/local-sync-bridge.js';
import { showKeyboardHelp, showToast } from './utils/ui.js';

document.addEventListener('DOMContentLoaded', async () => {
  window.addEventListener('newtab:persistence-notice', (event) => {
    const notice = event.detail || {};
    showToast(notice.message || 'A local storage error occurred.', notice.type || 'error');
  });

  await store.init();
  await initLocalSyncBridge(store);

  initWallpaper();
  initClock();
  initSearch();
  initShortcutsModal();
  initContextMenu();
  initFavorites();
  initCommandPalette();
  initSettings();

  document.addEventListener('keydown', (event) => {
    const activeElement = document.activeElement;
    const isTyping = activeElement && (
      activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.isContentEditable
    );

    if (event.key === '?') {
      event.preventDefault();
      if (!document.querySelector('.dialog-overlay')) showKeyboardHelp();
      return;
    }

    const dialogOpen = Boolean(document.querySelector('.dialog-overlay'));
    if (isTyping || dialogOpen) {
      if (event.key === 'Escape') activeElement.blur();
      return;
    }

    if (event.key === '/') {
      event.preventDefault();
      const searchInput = document.querySelector('#searchInput');
      if (searchInput) searchInput.focus();
    }

    if (event.key.toLowerCase() === 'n' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (window.openAddShortcutModal) window.openAddShortcutModal();
    }

    if (event.key.toLowerCase() === 'c' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (window.openSettingsDrawer) window.openSettingsDrawer();
    }

    if (event.key >= '1' && event.key <= '9' && !event.ctrlKey && !event.metaKey) {
      const index = parseInt(event.key, 10) - 1;
      const workspace = store.getActiveWorkspace();
      if (workspace && workspace.folders[0] && workspace.folders[0].shortcuts[index]) {
        window.location.href = workspace.folders[0].shortcuts[index].url;
      }
    }
  });

  let lastClockVisible = null;
  let lastSearchVisible = null;
  store.subscribe((state) => {
    const clockSection = document.querySelector('.header');
    const searchSection = document.querySelector('.search-section');
    const clockVisible = Boolean(state.settings.visibleSections.clock);
    if (clockSection && clockVisible !== lastClockVisible) {
      clockSection.style.display = clockVisible ? 'block' : 'none';
      lastClockVisible = clockVisible;
    }
    const searchVisible = Boolean(state.settings.visibleSections.search);
    if (searchSection && searchVisible !== lastSearchVisible) {
      searchSection.style.display = searchVisible ? 'block' : 'none';
      lastSearchVisible = searchVisible;
    }
  }, 'settings');
});
