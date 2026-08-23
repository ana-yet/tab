import { store } from '../state.js';
import { PRESET_WALLPAPERS } from './wallpaper.js';
import { exportStateToFile, validateImportedJSON } from '../utils/export-import.js';
import { confirmDialog, showToast } from '../utils/ui.js';

export function initSettings() {
  const drawer = document.querySelector('#settingsDrawer');
  const closeBtn = document.querySelector('#closeSettingsBtn');
  const openBtn = document.querySelector('#openSettingsBtn');

  if (!drawer) return;

  let isOpen = false;
  let tabListenersAttached = false;

  function openDrawer() {
    isOpen = true;
    syncValues();
    drawer.classList.remove('hidden');
  }

  function closeDrawer() {
    isOpen = false;
    drawer.classList.add('hidden');
  }

  if (openBtn) openBtn.addEventListener('click', openDrawer);
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);

  // Escape closes the drawer — consistent with modals, palette, and dialogs
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) {
      // Don't fight with confirm/prompt dialogs layered on top of the drawer
      if (!document.querySelector('.dialog-overlay')) {
        closeDrawer();
      }
    }
  });

  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) closeDrawer();
  });

  window.openSettingsDrawer = openDrawer;

  // Apply CSS custom properties — this runs on every settings change
  function applyCSSTokens() {
    const settings = store.getState().settings;
    const root = document.documentElement.style;
    root.setProperty('--glass-opacity', `${settings.glassOpacity / 100}`);
    root.setProperty('--glass-blur', `${settings.glassBlur}px`);
    root.setProperty('--accent-color', settings.accentColor || '#3b82f6');
    root.setProperty('--border-radius-base', `${settings.borderRadius || 14}px`);
  }

  // Bind event listeners ONCE, not on every render
  function bindListeners() {
    // Tab navigation
    if (!tabListenersAttached) {
      const tabBtns = drawer.querySelectorAll('.settings-tab-btn');
      const tabContents = drawer.querySelectorAll('.settings-tab-content');
      tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.tab;
          tabBtns.forEach(b => b.classList.remove('active'));
          tabContents.forEach(c => c.classList.add('hidden'));
          btn.classList.add('active');
          const targetEl = drawer.querySelector(`#tab-${target}`);
          if (targetEl) targetEl.classList.remove('hidden');
        });
      });
      tabListenersAttached = true;
    }

    // Appearance
    const accentPicker = drawer.querySelector('#accentColorPicker');
    if (accentPicker) {
      accentPicker.addEventListener('input', (e) => {
        store.updateSettings({ accentColor: e.target.value });
      });
    }

    const blurSlider = drawer.querySelector('#glassBlurSlider');
    const blurVal = drawer.querySelector('#glassBlurVal');
    if (blurSlider) {
      blurSlider.addEventListener('input', (e) => {
        if (blurVal) blurVal.textContent = `${e.target.value}px`;
        store.updateSettings({ glassBlur: parseInt(e.target.value, 10) });
      });
    }

    const opacitySlider = drawer.querySelector('#glassOpacitySlider');
    const opacityVal = drawer.querySelector('#glassOpacityVal');
    if (opacitySlider) {
      opacitySlider.addEventListener('input', (e) => {
        if (opacityVal) opacityVal.textContent = `${e.target.value}%`;
        store.updateSettings({ glassOpacity: parseInt(e.target.value, 10) });
      });
    }

    // Wallpaper custom URL
    const customWpUrlInput = drawer.querySelector('#customWpUrlInput');
    const applyCustomWpBtn = drawer.querySelector('#applyCustomWpBtn');
    if (applyCustomWpBtn) {
      applyCustomWpBtn.addEventListener('click', () => {
        const url = customWpUrlInput.value.trim();
        if (url) {
          store.updateSettings({ wallpaper: { mode: 'custom', customUrl: url } });
        }
      });
    }

    // Wallpaper file upload
    const wpFileUpload = drawer.querySelector('#wpFileUpload');
    if (wpFileUpload) {
      wpFileUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            store.updateSettings({ wallpaper: { mode: 'upload', dataUrl: event.target.result } });
          };
          reader.readAsDataURL(file);
        }
      });
    }

    // Wallpaper overlay slider
    const overlaySlider = drawer.querySelector('#wpOverlaySlider');
    const overlayVal = drawer.querySelector('#wpOverlayVal');
    if (overlaySlider) {
      overlaySlider.addEventListener('input', (e) => {
        if (overlayVal) overlayVal.textContent = `${e.target.value}%`;
        store.updateSettings({ wallpaper: { overlayOpacity: parseInt(e.target.value, 10) } });
      });
    }

    // Clock & Visibility toggles — bind once with addEventListener
    bindCheckbox('#format24hCheck', (v) => store.updateSettings({ clock: { format24h: v } }));
    bindCheckbox('#showSecondsCheck', (v) => store.updateSettings({ clock: { showSeconds: v } }));
    bindCheckbox('#showDateCheck', (v) => store.updateSettings({ clock: { showDate: v } }));
    bindCheckbox('#showGreetingCheck', (v) => store.updateSettings({ clock: { showGreeting: v } }));
    bindCheckbox('#visClock', (v) => store.updateSettings({ visibleSections: { clock: v } }));
    bindCheckbox('#visSearch', (v) => store.updateSettings({ visibleSections: { search: v } }));
    bindCheckbox('#visFavorites', (v) => store.updateSettings({ visibleSections: { favorites: v } }));

    // Export
    const exportBtn = drawer.querySelector('#exportDataBtn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => exportStateToFile(store.getState()));
    }

    // Import
    const importInput = drawer.querySelector('#importFileInput');
    if (importInput) {
      importInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        importInput.value = ''; // allow re-selecting the same file
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (evt) => {
          let parsed;
          try {
            parsed = JSON.parse(evt.target.result);
            validateImportedJSON(parsed);
          } catch (err) {
            showToast(`Import failed: ${err.message}`, 'error');
            return;
          }

          // Make replacement explicit BEFORE touching any data
          const confirmed = await confirmDialog({
            title: 'Import Backup?',
            message: 'This will REPLACE your current workspaces, shortcuts, and settings with the contents of this backup. This cannot be undone.',
            confirmLabel: 'Replace My Data',
            danger: true
          });
          if (!confirmed) return;

          store.importFullState(parsed);
          syncValues();
          showToast('Backup imported successfully', 'success');
        };
        reader.readAsText(file);
      });
    }

    // Reset
    const resetBtn = drawer.querySelector('#resetDefaultsBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        const confirmed = await confirmDialog({
          title: 'Reset Everything?',
          message: 'All workspaces, folders, shortcuts, and settings will be restored to their original defaults. This cannot be undone.',
          confirmLabel: 'Reset to Defaults',
          danger: true
        });
        if (confirmed) {
          store.resetToDefaults();
          syncValues();
          showToast('Settings reset to defaults');
        }
      });
    }
  }

  function bindCheckbox(selector, callback) {
    const el = drawer.querySelector(selector);
    if (el) {
      el.addEventListener('change', (e) => callback(e.target.checked));
    }
  }

  // Only sync INPUT VALUES — never re-bind listeners or rebuild DOM
  function syncValues() {
    const settings = store.getState().settings;

    setVal('#accentColorPicker', settings.accentColor || '#3b82f6');
    setVal('#glassBlurSlider', settings.glassBlur);
    setText('#glassBlurVal', `${settings.glassBlur}px`);
    setVal('#glassOpacitySlider', settings.glassOpacity);
    setText('#glassOpacityVal', `${settings.glassOpacity}%`);
    setVal('#wpOverlaySlider', settings.wallpaper.overlayOpacity ?? 35);
    setText('#wpOverlayVal', `${settings.wallpaper.overlayOpacity ?? 35}%`);
    setVal('#customWpUrlInput', settings.wallpaper.customUrl || '');

    setChecked('#format24hCheck', settings.clock.format24h);
    setChecked('#showSecondsCheck', settings.clock.showSeconds);
    setChecked('#showDateCheck', settings.clock.showDate);
    setChecked('#showGreetingCheck', settings.clock.showGreeting);
    setChecked('#visClock', settings.visibleSections.clock);
    setChecked('#visSearch', settings.visibleSections.search);
    setChecked('#visFavorites', settings.visibleSections.favorites);

    // Wallpaper presets
    renderWallpaperPresets(settings);
  }

  function renderWallpaperPresets(settings) {
    const presetGrid = drawer.querySelector('#wallpaperPresetsGrid');
    if (!presetGrid) return;
    presetGrid.innerHTML = '';
    PRESET_WALLPAPERS.forEach(p => {
      const card = document.createElement('div');
      card.className = `wallpaper-preset-card ${settings.wallpaper.mode === 'preset' && settings.wallpaper.presetId === p.id ? 'active' : ''}`;
      card.innerHTML = `<img src="${p.url}" alt="${p.name}" loading="lazy"><span>${p.name}</span>`;
      card.addEventListener('click', () => {
        store.updateSettings({ wallpaper: { mode: 'preset', presetId: p.id } });
        renderWallpaperPresets(store.getState().settings);
      });
      presetGrid.appendChild(card);
    });
  }

  function setVal(selector, value) {
    const el = drawer.querySelector(selector);
    if (el) el.value = value;
  }

  function setText(selector, text) {
    const el = drawer.querySelector(selector);
    if (el) el.textContent = text;
  }

  function setChecked(selector, checked) {
    const el = drawer.querySelector(selector);
    if (el) el.checked = checked;
  }

  // Bind listeners exactly once
  bindListeners();

  // Apply CSS tokens on settings changes — lightweight, no DOM rebuild
  store.subscribe(() => {
    applyCSSTokens();
    // Only sync drawer input values if the drawer is actually visible
    if (isOpen) {
      syncValues();
    }
  }, 'settings');

  // Initial CSS token application
  applyCSSTokens();
}
