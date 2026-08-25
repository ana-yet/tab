/**
 * Validated local persistence with last-known-good recovery.
 */

import { DEFAULT_STATE } from './default-state.js';
import { cloneState, normalizeState, validateWallpaperDataUrl } from './local-data-schema.js';

export { DEFAULT_STATE };

export const STORAGE_KEYS = Object.freeze({
  state: 'newtab_workspace_v2',
  wallpaper: 'newtab_wallpaper_data',
  lastGood: 'newtab_workspace_v2_last_good',
  quarantine: 'newtab_workspace_v2_quarantine'
});

const QUARANTINE_PREVIEW_CHARS = 32 * 1024;

function chromeGet(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (result) => {
      const error = chrome.runtime && chrome.runtime.lastError;
      if (error) reject(new Error(error.message || 'chrome.storage.local.get failed'));
      else resolve(result || {});
    });
  });
}

function chromeSet(value) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(value, () => {
      const error = chrome.runtime && chrome.runtime.lastError;
      if (error) reject(new Error(error.message || 'chrome.storage.local.set failed'));
      else resolve();
    });
  });
}

function leanSnapshot(state) {
  const normalized = normalizeState(state);
  const wallpaperData = normalized.settings.wallpaper.mode === 'upload'
    ? validateWallpaperDataUrl(normalized.settings.wallpaper.dataUrl)
    : '';
  const leanState = cloneState(normalized);
  leanState.settings.wallpaper.dataUrl = '';
  return { leanState, wallpaperData };
}

function hydrateAndNormalize(rawState, wallpaperData) {
  const candidate = cloneState(rawState);
  const mode = candidate && candidate.settings && candidate.settings.wallpaper
    ? candidate.settings.wallpaper.mode
    : null;
  if (mode === 'upload' && wallpaperData) {
    candidate.settings.wallpaper.dataUrl = validateWallpaperDataUrl(wallpaperData);
  }
  return normalizeState(candidate);
}

class StorageAdapter {
  static _lastError = null;
  static _notice = null;

  static isChromeStorageAvailable() {
    return typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
  }

  static getLastError() {
    return this._lastError;
  }

  static consumeNotice() {
    const notice = this._notice;
    this._notice = null;
    return notice;
  }

  static async _readAll() {
    const keys = Object.values(STORAGE_KEYS);
    if (this.isChromeStorageAvailable()) return chromeGet(keys);

    const result = {};
    for (const key of keys) {
      const stored = localStorage.getItem(key);
      if (stored === null) continue;
      result[key] = key === STORAGE_KEYS.wallpaper ? stored : JSON.parse(stored);
    }
    return result;
  }

  static async _write(payload) {
    if (this.isChromeStorageAvailable()) {
      await chromeSet(payload);
      return;
    }

    for (const [key, value] of Object.entries(payload)) {
      if (key === STORAGE_KEYS.wallpaper) {
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, JSON.stringify(value));
      }
    }
  }

  static async _quarantine(rawState, reason) {
    const record = {
      capturedAt: new Date().toISOString(),
      reason: reason instanceof Error ? reason.message : String(reason),
      rawState
    };
    try {
      await this._write({ [STORAGE_KEYS.quarantine]: record });
    } catch (error) {
      try {
        const preview = JSON.stringify(rawState).slice(0, QUARANTINE_PREVIEW_CHARS);
        await this._write({
          [STORAGE_KEYS.quarantine]: {
            capturedAt: record.capturedAt,
            reason: record.reason,
            rawStatePreview: preview,
            truncated: true
          }
        });
      } catch (fallbackError) {
        console.error('Failed to quarantine invalid local state', fallbackError);
      }
    }
  }

  static async loadState() {
    this._lastError = null;
    try {
      const stored = await this._readAll();
      const rawState = stored[STORAGE_KEYS.state];
      const wallpaperData = stored[STORAGE_KEYS.wallpaper];

      if (!rawState) return cloneState(DEFAULT_STATE);

      try {
        const state = hydrateAndNormalize(rawState, wallpaperData);
        if (!stored[STORAGE_KEYS.lastGood]) {
          const { leanState } = leanSnapshot(state);
          try { await this._write({ [STORAGE_KEYS.lastGood]: leanState }); }
          catch (backupError) { console.warn('Could not create recovery snapshot', backupError); }
        }
        return state;
      } catch (validationError) {
        await this._quarantine(rawState, validationError);
        const backup = stored[STORAGE_KEYS.lastGood];
        if (backup) {
          try {
            const recovered = hydrateAndNormalize(backup, wallpaperData);
            await this.saveState(recovered);
            this._notice = {
              type: 'warning',
              message: 'Local data was damaged. Your last known good workspace was restored.'
            };
            return recovered;
          } catch (backupError) {
            console.error('Recovery snapshot was also invalid', backupError);
          }
        }

        this._lastError = validationError;
        this._notice = {
          type: 'error',
          message: 'Local data is damaged and no recovery copy was available. Defaults were loaded; the damaged copy was preserved.'
        };
        return cloneState(DEFAULT_STATE);
      }
    } catch (error) {
      this._lastError = error;
      this._notice = {
        type: 'error',
        message: 'Saved data could not be read. Defaults were loaded for this tab without overwriting your storage.'
      };
      console.error('Failed to load state from storage', error);
      return cloneState(DEFAULT_STATE);
    }
  }

  static async saveState(state) {
    this._lastError = null;
    try {
      const { leanState, wallpaperData } = leanSnapshot(state);
      await this._write({
        [STORAGE_KEYS.state]: leanState,
        [STORAGE_KEYS.lastGood]: leanState,
        [STORAGE_KEYS.wallpaper]: wallpaperData || null
      });
      return true;
    } catch (error) {
      this._lastError = error;
      console.error('Failed to save state to storage', error);
      return false;
    }
  }

  static mergeWithDefaults(savedState) {
    return normalizeState(savedState);
  }
}

export default StorageAdapter;
