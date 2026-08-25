import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const schema = await import('../js/local-data-schema.js');
const { DEFAULT_STATE } = await import('../js/default-state.js');
const { default: StorageAdapter, STORAGE_KEYS } = await import('../js/storage.js');

const clone = (value) => JSON.parse(JSON.stringify(value));

function installFakeChrome(initial = {}, failure = null) {
  const data = clone(initial);
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: {
      local: {
        get(keys, callback) {
          chrome.runtime.lastError = failure && failure.operation === 'get'
            ? { message: failure.message }
            : null;
          const result = {};
          for (const key of keys) if (Object.hasOwn(data, key)) result[key] = clone(data[key]);
          callback(result);
          chrome.runtime.lastError = null;
        },
        set(payload, callback) {
          chrome.runtime.lastError = failure && failure.operation === 'set'
            ? { message: failure.message }
            : null;
          if (!chrome.runtime.lastError) Object.assign(data, clone(payload));
          callback();
          chrome.runtime.lastError = null;
        }
      }
    }
  };
  return data;
}

test('normalization fills nested defaults, strips unknown fields, and repairs order', { concurrency: false }, () => {
  const input = clone(DEFAULT_STATE);
  input.unknown = 'discard me';
  input.settings.clock = { format24h: false };
  input.workspaces[0].folders[0].order = 99;
  input.workspaces[0].folders[0].shortcuts[0].order = 99;
  const normalized = schema.normalizeState(input);

  assert.equal(normalized.unknown, undefined);
  assert.equal(normalized.settings.clock.format24h, false);
  assert.equal(normalized.settings.clock.showDate, DEFAULT_STATE.settings.clock.showDate);
  assert.equal(normalized.workspaces[0].folders[0].order, 0);
  assert.equal(normalized.workspaces[0].folders[0].shortcuts[0].order, 0);
  assert.equal(normalized.workspaces[0].folders[0].shortcuts[0].iconValue, '');
});

test('import validation rejects duplicate identifiers', { concurrency: false }, () => {
  const input = clone(DEFAULT_STATE);
  input.workspaces[0].folders[0].shortcuts[1].id = input.workspaces[0].folders[0].shortcuts[0].id;
  assert.throws(() => schema.validateImportedState(input), /duplicates shortcut id/);
});

test('validation rejects unsafe URLs and future schemas', { concurrency: false }, () => {
  const unsafe = clone(DEFAULT_STATE);
  unsafe.workspaces[0].folders[0].shortcuts[0].url = 'javascript:alert(1)';
  assert.throws(() => schema.normalizeState(unsafe), /http:\/\/ or https:\/\//);

  const future = clone(DEFAULT_STATE);
  future.version = DEFAULT_STATE.version + 1;
  assert.throws(() => schema.normalizeState(future), /newer than supported/);
});

test('entity IDs use collision-resistant UUIDs', { concurrency: false }, () => {
  const ids = new Set(Array.from({ length: 100 }, () => schema.createEntityId('sc')));
  assert.equal(ids.size, 100);
  for (const id of ids) assert.match(id, /^sc-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test('saves keep uploaded wallpaper bytes outside state and recovery snapshots', { concurrency: false }, async () => {
  const data = installFakeChrome();
  const state = clone(DEFAULT_STATE);
  state.settings.wallpaper.mode = 'upload';
  state.settings.wallpaper.dataUrl = 'data:image/png;base64,AAAA';

  assert.equal(await StorageAdapter.saveState(state), true);
  assert.equal(data[STORAGE_KEYS.wallpaper], state.settings.wallpaper.dataUrl);
  assert.equal(data[STORAGE_KEYS.state].settings.wallpaper.dataUrl, '');
  assert.equal(data[STORAGE_KEYS.lastGood].settings.wallpaper.dataUrl, '');
});

test('switching away from upload clears separately persisted wallpaper bytes', { concurrency: false }, async () => {
  const data = installFakeChrome({ [STORAGE_KEYS.wallpaper]: 'data:image/png;base64,AAAA' });
  const state = clone(DEFAULT_STATE);
  state.settings.wallpaper.dataUrl = 'data:image/png;base64,STALE';

  assert.equal(await StorageAdapter.saveState(state), true);
  assert.equal(data[STORAGE_KEYS.wallpaper], null);
  assert.equal(data[STORAGE_KEYS.state].settings.wallpaper.dataUrl, '');
});

test('a damaged primary snapshot is quarantined and restored from last known good data', { concurrency: false }, async () => {
  const damaged = clone(DEFAULT_STATE);
  damaged.workspaces[0].folders[0].shortcuts[0].url = 'javascript:alert(1)';
  const data = installFakeChrome({
    [STORAGE_KEYS.state]: damaged,
    [STORAGE_KEYS.lastGood]: clone(DEFAULT_STATE)
  });

  const recovered = await StorageAdapter.loadState();
  assert.equal(recovered.workspaces[0].folders[0].shortcuts[0].url, 'https://github.com');
  assert.ok(data[STORAGE_KEYS.quarantine]);
  assert.equal(data[STORAGE_KEYS.state].workspaces[0].folders[0].shortcuts[0].url, 'https://github.com');
  assert.match(StorageAdapter.consumeNotice().message, /restored/);
});

test('chrome storage errors are surfaced instead of reported as successful saves', { concurrency: false }, async () => {
  installFakeChrome({}, { operation: 'set', message: 'QUOTA_BYTES exceeded' });
  assert.equal(await StorageAdapter.saveState(clone(DEFAULT_STATE)), false);
  assert.match(StorageAdapter.getLastError().message, /QUOTA_BYTES/);
});
