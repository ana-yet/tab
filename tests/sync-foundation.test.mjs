import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const { DEFAULT_STATE } = await import('../js/default-state.js');
const { LocalSyncStore, SYNC_STORAGE_KEYS } = await import('../js/sync/local-sync-store.js');
const { createSyncEnvelope, validateSyncEnvelope } = await import('../js/sync/sync-document.js');

const clone = (value) => JSON.parse(JSON.stringify(value));

function installFakeChrome(initial = {}) {
  const data = clone(initial);
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: {
      local: {
        get(keys, callback) {
          const result = {};
          for (const key of keys) if (Object.hasOwn(data, key)) result[key] = clone(data[key]);
          callback(result);
        },
        set(payload, callback) {
          Object.assign(data, clone(payload));
          callback();
        }
      }
    }
  };
  return data;
}

test('sync metadata creates and preserves a stable device identity', { concurrency: false }, async () => {
  const data = installFakeChrome();
  const firstStore = new LocalSyncStore();
  const first = await firstStore.init();
  assert.match(first.metadata.deviceId, /^device-[0-9a-f-]+$/i);
  assert.equal(first.metadata.status, 'local-only');

  const secondStore = new LocalSyncStore();
  const second = await secondStore.init();
  assert.equal(second.metadata.deviceId, first.metadata.deviceId);
  assert.equal(data[SYNC_STORAGE_KEYS.metadata].deviceId, first.metadata.deviceId);
});

test('local commits coalesce into one durable latest-state outbox', { concurrency: false }, async () => {
  const data = installFakeChrome();
  const syncStore = new LocalSyncStore();
  await syncStore.init();
  const first = clone(DEFAULT_STATE);
  first.settings.wallpaper.mode = 'upload';
  first.settings.wallpaper.dataUrl = 'data:image/png;base64,AAAA';
  await syncStore.recordLocalCommit(first);

  const second = clone(first);
  second.workspaces[0].name = 'Latest workspace';
  await syncStore.recordLocalCommit(second);
  const snapshot = syncStore.getSnapshot();

  assert.equal(snapshot.metadata.localRevision, 2);
  assert.equal(snapshot.metadata.pending, true);
  assert.equal(snapshot.outbox.localRevision, 2);
  assert.equal(snapshot.outbox.envelope.payload.workspaces[0].name, 'Latest workspace');
  assert.equal(snapshot.outbox.envelope.payload.settings.wallpaper.dataUrl, '');
  assert.equal(data[SYNC_STORAGE_KEYS.outbox].localRevision, 2);
});

test('acknowledging an older in-flight push never clears a newer edit', { concurrency: false }, async () => {
  installFakeChrome();
  const syncStore = new LocalSyncStore();
  await syncStore.init();
  await syncStore.recordLocalCommit(clone(DEFAULT_STATE));
  const newer = clone(DEFAULT_STATE);
  newer.workspaces[0].name = 'Changed during push';
  await syncStore.recordLocalCommit(newer);

  const snapshot = await syncStore.acknowledgePush({ localRevision: 1, remoteRevision: 8 });
  assert.equal(snapshot.metadata.lastAcknowledgedLocalRevision, 1);
  assert.equal(snapshot.metadata.remoteRevision, 8);
  assert.equal(snapshot.metadata.pending, true);
  assert.equal(snapshot.outbox.localRevision, 2);
  assert.equal(snapshot.outbox.envelope.payload.workspaces[0].name, 'Changed during push');
});

test('acknowledging the current outbox marks the document synced', { concurrency: false }, async () => {
  const data = installFakeChrome();
  const syncStore = new LocalSyncStore();
  await syncStore.init();
  await syncStore.recordLocalCommit(clone(DEFAULT_STATE));
  const snapshot = await syncStore.acknowledgePush({ localRevision: 1, remoteRevision: 3 });

  assert.equal(snapshot.outbox, null);
  assert.equal(snapshot.metadata.pending, false);
  assert.equal(snapshot.metadata.status, 'synced');
  assert.equal(data[SYNC_STORAGE_KEYS.outbox], null);
});

test('remote conflicts are preserved separately without replacing local data', { concurrency: false }, async () => {
  const data = installFakeChrome();
  const syncStore = new LocalSyncStore();
  const initial = await syncStore.init();
  await syncStore.recordLocalCommit(clone(DEFAULT_STATE));
  const remoteEnvelope = createSyncEnvelope(clone(DEFAULT_STATE), {
    deviceId: 'device-remote', localRevision: 7
  });
  await syncStore.recordConflict({ remoteRevision: 12, remoteEnvelope });
  const snapshot = syncStore.getSnapshot();

  assert.equal(snapshot.metadata.status, 'conflict');
  assert.equal(snapshot.metadata.conflictRemoteRevision, 12);
  assert.equal(snapshot.metadata.pending, true);
  assert.equal(snapshot.metadata.deviceId, initial.metadata.deviceId);
  assert.equal(data[SYNC_STORAGE_KEYS.conflict].remoteRevision, 12);
});

test('sync envelope explicitly rejects unsupported encryption versions', { concurrency: false }, () => {
  const envelope = createSyncEnvelope(clone(DEFAULT_STATE), {
    deviceId: 'device-local', localRevision: 1
  });
  envelope.encryptionVersion = 1;
  assert.throws(() => validateSyncEnvelope(envelope), /only supports plaintext JSON/);
});
