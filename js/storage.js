/**
 * Unified Storage Adapter supporting chrome.storage.local with localStorage fallback
 */

const STORAGE_KEY = 'newtab_workspace_v2';

export const DEFAULT_STATE = {
  version: 2,
  activeWorkspaceId: 'default-personal',
  workspaces: [
    {
      id: 'default-personal',
      name: 'Personal',
      icon: '✦',
      folders: [
        {
          id: 'folder-quick-access',
          name: 'Quick Access',
          icon: '⚡',
          order: 0,
          collapsed: false,
          shortcuts: [
            { id: 'sc-1', title: 'GitHub', url: 'https://github.com', iconType: 'favicon', order: 0 },
            { id: 'sc-2', title: 'Gmail', url: 'https://mail.google.com', iconType: 'favicon', order: 1 },
            { id: 'sc-3', title: 'Drive', url: 'https://drive.google.com', iconType: 'favicon', order: 2 },
            { id: 'sc-4', title: 'ChatGPT', url: 'https://chatgpt.com', iconType: 'favicon', order: 3 },
            { id: 'sc-5', title: 'Claude', url: 'https://claude.ai', iconType: 'favicon', order: 4 },
            { id: 'sc-6', title: 'Gemini', url: 'https://gemini.google.com', iconType: 'favicon', order: 5 }
          ]
        },
        {
          id: 'folder-personal',
          name: 'Personal & Social',
          icon: '☕',
          order: 1,
          collapsed: false,
          shortcuts: [
            { id: 'sc-7', title: 'YouTube', url: 'https://youtube.com', iconType: 'favicon', order: 0 },
            { id: 'sc-8', title: 'Reddit', url: 'https://reddit.com', iconType: 'favicon', order: 1 },
            { id: 'sc-9', title: 'Twitter / X', url: 'https://x.com', iconType: 'favicon', order: 2 }
          ]
        }
      ]
    },
    {
      id: 'workspace-dev',
      name: 'Development',
      icon: '⬡',
      folders: [
        {
          id: 'folder-frontend',
          name: 'Frontend & Tools',
          icon: '⚛',
          order: 0,
          collapsed: false,
          shortcuts: [
            { id: 'sc-10', title: 'React', url: 'https://react.dev', iconType: 'favicon', order: 0 },
            { id: 'sc-11', title: 'Next.js', url: 'https://nextjs.org', iconType: 'favicon', order: 1 },
            { id: 'sc-12', title: 'MDN Web Docs', url: 'https://developer.mozilla.org', iconType: 'favicon', order: 2 },
            { id: 'sc-13', title: 'npm', url: 'https://www.npmjs.com', iconType: 'favicon', order: 3 },
            { id: 'sc-14', title: 'Tailwind CSS', url: 'https://tailwindcss.com', iconType: 'favicon', order: 4 }
          ]
        },
        {
          id: 'folder-backend',
          name: 'Backend & Cloud',
          icon: '☁',
          order: 1,
          collapsed: false,
          shortcuts: [
            { id: 'sc-15', title: 'Node.js', url: 'https://nodejs.org', iconType: 'favicon', order: 0 },
            { id: 'sc-16', title: 'MongoDB', url: 'https://www.mongodb.com', iconType: 'favicon', order: 1 },
            { id: 'sc-17', title: 'Cloudflare', url: 'https://dash.cloudflare.com', iconType: 'favicon', order: 2 },
            { id: 'sc-18', title: 'Docker', url: 'https://www.docker.com', iconType: 'favicon', order: 3 }
          ]
        }
      ]
    },
    {
      id: 'workspace-learning',
      name: 'Learning',
      icon: '📖',
      folders: [
        {
          id: 'folder-learning',
          name: 'Resources',
          icon: '📚',
          order: 0,
          collapsed: false,
          shortcuts: [
            { id: 'sc-19', title: 'freeCodeCamp', url: 'https://www.freecodecamp.org', iconType: 'favicon', order: 0 },
            { id: 'sc-20', title: 'JavaScript.info', url: 'https://javascript.info', iconType: 'favicon', order: 1 },
            { id: 'sc-21', title: 'Stack Overflow', url: 'https://stackoverflow.com', iconType: 'favicon', order: 2 }
          ]
        }
      ]
    }
  ],
  settings: {
    theme: 'dark',
    accentColor: '#3b82f6',
    glassOpacity: 28,
    glassBlur: 14,
    borderRadius: 14,
    uiScale: 100,
    gridColumns: 'auto',
    searchEngine: 'google',
    customSearchUrl: '',
    clock: {
      format24h: true,
      showSeconds: false,
      showDate: true,
      showGreeting: true,
      size: 'md'
    },
    visibleSections: {
      clock: true,
      search: true,
      favorites: true
    },
    wallpaper: {
      mode: 'preset',
      presetId: 'default',
      customUrl: '',
      dataUrl: '',
      brightness: 100,
      blur: 0,
      overlayOpacity: 35
    }
  }
};

class StorageAdapter {
  static isChromeStorageAvailable() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  static async loadState() {
    try {
      if (this.isChromeStorageAvailable()) {
        return new Promise((resolve) => {
          chrome.storage.local.get([STORAGE_KEY], (result) => {
            if (result && result[STORAGE_KEY]) {
              resolve(this.mergeWithDefaults(result[STORAGE_KEY]));
            } else {
              resolve(JSON.parse(JSON.stringify(DEFAULT_STATE)));
            }
          });
        });
      } else {
        const item = localStorage.getItem(STORAGE_KEY);
        if (item) {
          return this.mergeWithDefaults(JSON.parse(item));
        }
        return JSON.parse(JSON.stringify(DEFAULT_STATE));
      }
    } catch (err) {
      console.error('Failed to load state from storage, fallback to default', err);
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  static async saveState(state) {
    try {
      if (this.isChromeStorageAvailable()) {
        return new Promise((resolve) => {
          chrome.storage.local.set({ [STORAGE_KEY]: state }, () => {
            resolve(true);
          });
        });
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      }
    } catch (err) {
      console.error('Failed to save state to storage', err);
      return false;
    }
  }

  static mergeWithDefaults(savedState) {
    if (!savedState || typeof savedState !== 'object') {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
    const def = JSON.parse(JSON.stringify(DEFAULT_STATE));
    return {
      ...def,
      ...savedState,
      settings: {
        ...def.settings,
        ...(savedState.settings || {}),
        clock: {
          ...def.settings.clock,
          ...((savedState.settings && savedState.settings.clock) || {})
        },
        visibleSections: {
          ...def.settings.visibleSections,
          ...((savedState.settings && savedState.settings.visibleSections) || {})
        },
        wallpaper: {
          ...def.settings.wallpaper,
          ...((savedState.settings && savedState.settings.wallpaper) || {})
        }
      }
    };
  }
}

export default StorageAdapter;
