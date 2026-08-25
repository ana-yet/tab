import { DEFAULT_STATE } from './default-state.js';

export const DATA_LIMITS = Object.freeze({
  workspaces: 50, foldersPerWorkspace: 100, shortcutsPerFolder: 1000, totalShortcuts: 5000,
  idLength: 128, nameLength: 200, iconLength: 64, titleLength: 300, urlLength: 4096,
  wallpaperDataUrlChars: 7 * 1024 * 1024, wallpaperFileBytes: 5 * 1024 * 1024
});

export class StateValidationError extends Error {
  constructor(path, message) {
    super(`${path}: ${message}`);
    this.name = 'StateValidationError';
    this.path = path;
  }
}

export const cloneState = (value = DEFAULT_STATE) => JSON.parse(JSON.stringify(value));
const fail = (path, message) => { throw new StateValidationError(path, message); };

function objectAt(value, path, fallback) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'must be an object');
  return value;
}

function stringAt(value, path, { fallback, max, required = false, trim = false } = {}) {
  if (value === undefined) {
    if (fallback !== undefined) return fallback;
    fail(path, 'is required');
  }
  if (typeof value !== 'string') fail(path, 'must be a string');
  const result = trim ? value.trim() : value;
  if (required && !result) fail(path, 'must not be empty');
  if (max && result.length > max) fail(path, `must be at most ${max} characters`);
  return result;
}

function booleanAt(value, path, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') fail(path, 'must be a boolean');
  return value;
}

function numberAt(value, path, fallback, min, max) {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < min || value > max) fail(path, `must be between ${min} and ${max}`);
  return value;
}

function enumAt(value, path, fallback, allowed) {
  if (value === undefined) return fallback;
  if (!allowed.includes(value)) fail(path, `must be one of: ${allowed.join(', ')}`);
  return value;
}

function idAt(value, path) {
  const id = stringAt(value, path, { required: true, trim: true, max: DATA_LIMITS.idLength });
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(id)) fail(path, 'contains unsupported characters');
  return id;
}

export function normalizeHttpUrl(value, path = 'url', { allowEmpty = false } = {}) {
  const raw = stringAt(value, path, { fallback: allowEmpty ? '' : undefined, required: !allowEmpty,
    trim: true, max: DATA_LIMITS.urlLength });
  if (!raw && allowEmpty) return '';
  let parsed;
  try { parsed = new URL(raw); } catch { fail(path, 'must be a valid URL'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) fail(path, 'must use http:// or https://');
  return raw;
}

export function validateWallpaperDataUrl(value, path = 'settings.wallpaper.dataUrl') {
  const dataUrl = stringAt(value, path, { fallback: '', max: DATA_LIMITS.wallpaperDataUrlChars });
  if (dataUrl && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(dataUrl)) {
    fail(path, 'must be a base64 image data URL');
  }
  return dataUrl;
}

function shortcutAt(value, path, ids) {
  const source = objectAt(value, path);
  const id = idAt(source.id, `${path}.id`);
  if (ids.has(id)) fail(`${path}.id`, `duplicates shortcut id "${id}"`);
  ids.add(id);
  const iconType = enumAt(source.iconType, `${path}.iconType`, 'favicon', ['favicon', 'emoji', 'custom-url']);
  let iconValue = stringAt(source.iconValue, `${path}.iconValue`, { fallback: '',
    max: iconType === 'custom-url' ? DATA_LIMITS.urlLength : DATA_LIMITS.iconLength });
  if (iconType === 'custom-url' && iconValue) iconValue = normalizeHttpUrl(iconValue, `${path}.iconValue`);
  return {
    id,
    title: stringAt(source.title, `${path}.title`, { required: true, trim: true, max: DATA_LIMITS.titleLength }),
    url: normalizeHttpUrl(source.url, `${path}.url`), iconType, iconValue, order: 0
  };
}

function folderAt(value, path, folderIds, shortcutIds, counters) {
  const source = objectAt(value, path);
  const id = idAt(source.id, `${path}.id`);
  if (folderIds.has(id)) fail(`${path}.id`, `duplicates folder id "${id}"`);
  folderIds.add(id);
  if (!Array.isArray(source.shortcuts)) fail(`${path}.shortcuts`, 'must be an array');
  if (source.shortcuts.length > DATA_LIMITS.shortcutsPerFolder) fail(`${path}.shortcuts`, 'contains too many items');
  counters.shortcuts += source.shortcuts.length;
  if (counters.shortcuts > DATA_LIMITS.totalShortcuts) fail('workspaces', 'contains too many shortcuts');
  return {
    id,
    name: stringAt(source.name, `${path}.name`, { required: true, trim: true, max: DATA_LIMITS.nameLength }),
    icon: stringAt(source.icon, `${path}.icon`, { fallback: '📁', max: DATA_LIMITS.iconLength }),
    order: 0,
    collapsed: booleanAt(source.collapsed, `${path}.collapsed`, false),
    shortcuts: source.shortcuts.map((item, index) => ({ ...shortcutAt(item, `${path}.shortcuts[${index}]`, shortcutIds), order: index }))
  };
}

function workspaceAt(value, path, workspaceIds, folderIds, shortcutIds, counters) {
  const source = objectAt(value, path);
  const id = idAt(source.id, `${path}.id`);
  if (workspaceIds.has(id)) fail(`${path}.id`, `duplicates workspace id "${id}"`);
  workspaceIds.add(id);
  if (!Array.isArray(source.folders)) fail(`${path}.folders`, 'must be an array');
  if (source.folders.length > DATA_LIMITS.foldersPerWorkspace) fail(`${path}.folders`, 'contains too many items');
  return {
    id,
    name: stringAt(source.name, `${path}.name`, { required: true, trim: true, max: DATA_LIMITS.nameLength }),
    icon: stringAt(source.icon, `${path}.icon`, { fallback: '✦', max: DATA_LIMITS.iconLength }),
    folders: source.folders.map((item, index) => ({
      ...folderAt(item, `${path}.folders[${index}]`, folderIds, shortcutIds, counters), order: index
    }))
  };
}

function settingsAt(value) {
  const defaults = DEFAULT_STATE.settings;
  const source = objectAt(value, 'settings', {});
  const clock = objectAt(source.clock, 'settings.clock', {});
  const visible = objectAt(source.visibleSections, 'settings.visibleSections', {});
  const wallpaper = objectAt(source.wallpaper, 'settings.wallpaper', {});
  const accentColor = stringAt(source.accentColor, 'settings.accentColor', { fallback: defaults.accentColor, max: 9 });
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(accentColor)) fail('settings.accentColor', 'must be a hex color');
  return {
    theme: enumAt(source.theme, 'settings.theme', defaults.theme, ['dark', 'light', 'system']), accentColor,
    glassOpacity: numberAt(source.glassOpacity, 'settings.glassOpacity', defaults.glassOpacity, 0, 100),
    glassBlur: numberAt(source.glassBlur, 'settings.glassBlur', defaults.glassBlur, 0, 30),
    borderRadius: numberAt(source.borderRadius, 'settings.borderRadius', defaults.borderRadius, 0, 48),
    uiScale: numberAt(source.uiScale, 'settings.uiScale', defaults.uiScale, 50, 200),
    gridColumns: stringAt(source.gridColumns, 'settings.gridColumns', { fallback: defaults.gridColumns, max: 16 }),
    searchEngine: enumAt(source.searchEngine, 'settings.searchEngine', defaults.searchEngine,
      ['google', 'duckduckgo', 'brave', 'bing', 'youtube', 'chatgpt', 'custom']),
    customSearchUrl: normalizeHttpUrl(source.customSearchUrl ?? defaults.customSearchUrl,
      'settings.customSearchUrl', { allowEmpty: true }),
    clock: {
      format24h: booleanAt(clock.format24h, 'settings.clock.format24h', defaults.clock.format24h),
      showSeconds: booleanAt(clock.showSeconds, 'settings.clock.showSeconds', defaults.clock.showSeconds),
      showDate: booleanAt(clock.showDate, 'settings.clock.showDate', defaults.clock.showDate),
      showGreeting: booleanAt(clock.showGreeting, 'settings.clock.showGreeting', defaults.clock.showGreeting),
      size: enumAt(clock.size, 'settings.clock.size', defaults.clock.size, ['sm', 'md', 'lg'])
    },
    visibleSections: {
      clock: booleanAt(visible.clock, 'settings.visibleSections.clock', defaults.visibleSections.clock),
      search: booleanAt(visible.search, 'settings.visibleSections.search', defaults.visibleSections.search),
      favorites: booleanAt(visible.favorites, 'settings.visibleSections.favorites', defaults.visibleSections.favorites)
    },
    wallpaper: {
      mode: enumAt(wallpaper.mode, 'settings.wallpaper.mode', defaults.wallpaper.mode, ['preset', 'custom', 'upload']),
      presetId: stringAt(wallpaper.presetId, 'settings.wallpaper.presetId', { fallback: defaults.wallpaper.presetId,
        max: DATA_LIMITS.idLength }),
      customUrl: normalizeHttpUrl(wallpaper.customUrl ?? defaults.wallpaper.customUrl,
        'settings.wallpaper.customUrl', { allowEmpty: true }),
      dataUrl: validateWallpaperDataUrl(wallpaper.dataUrl),
      brightness: numberAt(wallpaper.brightness, 'settings.wallpaper.brightness', defaults.wallpaper.brightness, 0, 200),
      blur: numberAt(wallpaper.blur, 'settings.wallpaper.blur', defaults.wallpaper.blur, 0, 50),
      overlayOpacity: numberAt(wallpaper.overlayOpacity, 'settings.wallpaper.overlayOpacity',
        defaults.wallpaper.overlayOpacity, 0, 100)
    }
  };
}

export function normalizeState(input, { requireComplete = false } = {}) {
  const source = objectAt(input, 'state');
  if (requireComplete && !Array.isArray(source.workspaces)) fail('workspaces', 'is required');
  if (requireComplete && (!source.settings || typeof source.settings !== 'object')) fail('settings', 'is required');
  const version = source.version ?? DEFAULT_STATE.version;
  if (!Number.isInteger(version) || version < 1) fail('version', 'must be a positive integer');
  if (version > DEFAULT_STATE.version) fail('version', `schema ${version} is newer than supported schema ${DEFAULT_STATE.version}`);
  const workspaceSource = source.workspaces ?? cloneState(DEFAULT_STATE.workspaces);
  if (!Array.isArray(workspaceSource) || workspaceSource.length < 1 || workspaceSource.length > DATA_LIMITS.workspaces) {
    fail('workspaces', `must contain between 1 and ${DATA_LIMITS.workspaces} items`);
  }
  const workspaceIds = new Set(), folderIds = new Set(), shortcutIds = new Set(), counters = { shortcuts: 0 };
  const workspaces = workspaceSource.map((item, index) => workspaceAt(
    item, `workspaces[${index}]`, workspaceIds, folderIds, shortcutIds, counters
  ));
  const requestedActiveId = stringAt(source.activeWorkspaceId, 'activeWorkspaceId', {
    fallback: workspaces[0].id, max: DATA_LIMITS.idLength
  });
  return {
    version: DEFAULT_STATE.version,
    activeWorkspaceId: workspaceIds.has(requestedActiveId) ? requestedActiveId : workspaces[0].id,
    workspaces,
    settings: settingsAt(source.settings)
  };
}

export const validateImportedState = (input) => normalizeState(input, { requireComplete: true });

export function createEntityId(prefix) {
  const webCrypto = globalThis.crypto;
  if (!webCrypto) throw new Error('Web Crypto is required to create identifiers.');
  if (typeof webCrypto.randomUUID === 'function') return `${prefix}-${webCrypto.randomUUID()}`;
  const bytes = new Uint8Array(16);
  webCrypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
