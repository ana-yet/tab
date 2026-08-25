import { store } from '../state.js';
import { PRESET_WALLPAPERS } from './wallpaper.js';
import { exportStateToFile, validateImportedJSON } from '../utils/export-import.js';
import { confirmDialog, showToast } from '../utils/ui.js';
import { DATA_LIMITS, normalizeHttpUrl } from '../local-data-schema.js';

export function initSettings() {
  const drawer = document.querySelector('#settingsDrawer');
  const closeButton = document.querySelector('#closeSettingsBtn');
  const openButton = document.querySelector('#openSettingsBtn');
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

  if (openButton) openButton.addEventListener('click', openDrawer);
  if (closeButton) closeButton.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen && !document.querySelector('.dialog-overlay')) closeDrawer();
  });
  drawer.addEventListener('click', (event) => { if (event.target === drawer) closeDrawer(); });
  window.openSettingsDrawer = openDrawer;

  function applyCSSTokens() {
    const settings = store.getState().settings;
    const root = document.documentElement.style;
    root.setProperty('--glass-opacity', `${settings.glassOpacity / 100}`);
    root.setProperty('--glass-blur', `${settings.glassBlur}px`);
    root.setProperty('--accent-color', settings.accentColor || '#3b82f6');
    root.setProperty('--border-radius-base', `${settings.borderRadius || 14}px`);
  }

  function bindListeners() {
    if (!tabListenersAttached) {
      const tabButtons = drawer.querySelectorAll('.settings-tab-btn');
      const tabContents = drawer.querySelectorAll('.settings-tab-content');
      tabButtons.forEach((button) => {
        button.addEventListener('click', () => {
          tabButtons.forEach((item) => item.classList.remove('active'));
          tabContents.forEach((item) => item.classList.add('hidden'));
          button.classList.add('active');
          const target = drawer.querySelector(`#tab-${button.dataset.tab}`);
          if (target) target.classList.remove('hidden');
        });
      });
      tabListenersAttached = true;
    }

    const accentPicker = drawer.querySelector('#accentColorPicker');
    if (accentPicker) accentPicker.addEventListener('input', (event) => {
      store.updateSettings({ accentColor: event.target.value });
    });

    const blurSlider = drawer.querySelector('#glassBlurSlider');
    const blurValue = drawer.querySelector('#glassBlurVal');
    if (blurSlider) blurSlider.addEventListener('input', (event) => {
      if (blurValue) blurValue.textContent = `${event.target.value}px`;
      store.updateSettings({ glassBlur: parseInt(event.target.value, 10) });
    });

    const opacitySlider = drawer.querySelector('#glassOpacitySlider');
    const opacityValue = drawer.querySelector('#glassOpacityVal');
    if (opacitySlider) opacitySlider.addEventListener('input', (event) => {
      if (opacityValue) opacityValue.textContent = `${event.target.value}%`;
      store.updateSettings({ glassOpacity: parseInt(event.target.value, 10) });
    });

    const customUrlInput = drawer.querySelector('#customWpUrlInput');
    const customUrlButton = drawer.querySelector('#applyCustomWpBtn');
    if (customUrlButton) customUrlButton.addEventListener('click', () => {
      try {
        const customUrl = normalizeHttpUrl(customUrlInput.value, 'wallpaper URL');
        store.updateSettings({ wallpaper: { mode: 'custom', customUrl, dataUrl: '' } });
      } catch (error) {
        showToast(error.message, 'error');
        customUrlInput.focus();
      }
    });

    const wallpaperUpload = drawer.querySelector('#wpFileUpload');
    if (wallpaperUpload) wallpaperUpload.addEventListener('change', (event) => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('Wallpaper must be an image file.', 'error');
        return;
      }
      if (file.size > DATA_LIMITS.wallpaperFileBytes) {
        showToast('Wallpaper images must be 5 MB or smaller.', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        try {
          store.updateSettings({ wallpaper: { mode: 'upload', dataUrl: loadEvent.target.result } });
        } catch (error) {
          showToast(`Wallpaper could not be saved: ${error.message}`, 'error');
        }
      };
      reader.onerror = () => showToast('Wallpaper file could not be read.', 'error');
      reader.readAsDataURL(file);
    });

    const overlaySlider = drawer.querySelector('#wpOverlaySlider');
    const overlayValue = drawer.querySelector('#wpOverlayVal');
    if (overlaySlider) overlaySlider.addEventListener('input', (event) => {
      if (overlayValue) overlayValue.textContent = `${event.target.value}%`;
      store.updateSettings({ wallpaper: { overlayOpacity: parseInt(event.target.value, 10) } });
    });

    bindCheckbox('#format24hCheck', (value) => store.updateSettings({ clock: { format24h: value } }));
    bindCheckbox('#showSecondsCheck', (value) => store.updateSettings({ clock: { showSeconds: value } }));
    bindCheckbox('#showDateCheck', (value) => store.updateSettings({ clock: { showDate: value } }));
    bindCheckbox('#showGreetingCheck', (value) => store.updateSettings({ clock: { showGreeting: value } }));
    bindCheckbox('#visClock', (value) => store.updateSettings({ visibleSections: { clock: value } }));
    bindCheckbox('#visSearch', (value) => store.updateSettings({ visibleSections: { search: value } }));
    bindCheckbox('#visFavorites', (value) => store.updateSettings({ visibleSections: { favorites: value } }));

    const exportButton = drawer.querySelector('#exportDataBtn');
    if (exportButton) exportButton.addEventListener('click', () => exportStateToFile(store.getState()));

    const importInput = drawer.querySelector('#importFileInput');
    if (importInput) importInput.addEventListener('change', (event) => {
      const file = event.target.files[0];
      importInput.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (loadEvent) => {
        let parsed;
        try {
          parsed = validateImportedJSON(JSON.parse(loadEvent.target.result));
        } catch (error) {
          showToast(`Import failed: ${error.message}`, 'error');
          return;
        }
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
      reader.onerror = () => showToast('Import failed: the backup file could not be read.', 'error');
      reader.readAsText(file);
    });

    const resetButton = drawer.querySelector('#resetDefaultsBtn');
    if (resetButton) resetButton.addEventListener('click', async () => {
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

  function bindCheckbox(selector, callback) {
    const element = drawer.querySelector(selector);
    if (element) element.addEventListener('change', (event) => callback(event.target.checked));
  }

  function syncValues() {
    const settings = store.getState().settings;
    setValue('#accentColorPicker', settings.accentColor || '#3b82f6');
    setValue('#glassBlurSlider', settings.glassBlur);
    setText('#glassBlurVal', `${settings.glassBlur}px`);
    setValue('#glassOpacitySlider', settings.glassOpacity);
    setText('#glassOpacityVal', `${settings.glassOpacity}%`);
    setValue('#wpOverlaySlider', settings.wallpaper.overlayOpacity ?? 35);
    setText('#wpOverlayVal', `${settings.wallpaper.overlayOpacity ?? 35}%`);
    setValue('#customWpUrlInput', settings.wallpaper.customUrl || '');
    setChecked('#format24hCheck', settings.clock.format24h);
    setChecked('#showSecondsCheck', settings.clock.showSeconds);
    setChecked('#showDateCheck', settings.clock.showDate);
    setChecked('#showGreetingCheck', settings.clock.showGreeting);
    setChecked('#visClock', settings.visibleSections.clock);
    setChecked('#visSearch', settings.visibleSections.search);
    setChecked('#visFavorites', settings.visibleSections.favorites);
    renderWallpaperPresets(settings);
  }

  function renderWallpaperPresets(settings) {
    const presetGrid = drawer.querySelector('#wallpaperPresetsGrid');
    if (!presetGrid) return;
    presetGrid.innerHTML = '';
    PRESET_WALLPAPERS.forEach((preset) => {
      const card = document.createElement('div');
      card.className = `wallpaper-preset-card ${settings.wallpaper.mode === 'preset' && settings.wallpaper.presetId === preset.id ? 'active' : ''}`;
      const image = document.createElement('img');
      image.src = preset.url;
      image.alt = preset.name;
      image.loading = 'lazy';
      const label = document.createElement('span');
      label.textContent = preset.name;
      card.append(image, label);
      card.addEventListener('click', () => {
        store.updateSettings({ wallpaper: { mode: 'preset', presetId: preset.id, dataUrl: '' } });
        renderWallpaperPresets(store.getState().settings);
      });
      presetGrid.appendChild(card);
    });
  }

  function setValue(selector, value) {
    const element = drawer.querySelector(selector);
    if (element) element.value = value;
  }

  function setText(selector, value) {
    const element = drawer.querySelector(selector);
    if (element) element.textContent = value;
  }

  function setChecked(selector, checked) {
    const element = drawer.querySelector(selector);
    if (element) element.checked = checked;
  }

  bindListeners();
  store.subscribe(() => {
    applyCSSTokens();
    if (isOpen) syncValues();
  }, 'settings');
  applyCSSTokens();
}
