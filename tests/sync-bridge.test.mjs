import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) globalThis.crypto = webcrypto;
if (!globalThis.CustomEvent) {
  globalThis.CustomEvent = class CustomEvent extends Event {
    constructor(type, options = {}) { super(type); this.detail = options.detail; }
  };
}

const { DEFAULT_STATE } = await import('../js/default-state.js');

test('the bridge queues persisted edits but does not invent pagehide revisions', async () => {
  const storage = {};
  globalThis.chrome = {
    runtime: { lastError: null },
    storage: { local: {
      get(keys, callback) {
        const result = {};
        for (const key of keys) if (Object.hasOwn(storage, key)) result[key] = structuredClone(storage[key]);
        callback(result);
      },
      set(payload, callback) { Object.assign(storage, structuredClone(payload)); callback(); }
    } }
  };
  globalThis.window = new EventTarget();

  const { initLocalSyncBridge } = await import('../js/sync/local-sync-bridge.js');
  let subscriber;
  let flushCount = 0;
  const store = {
    subscribe(callback) { subscriber = callback; return () => { subscriber = null; }; },
    async flush() { flushCount += 1; return true; },
    getState() { return structuredClone(DEFAULT_STATE); }
  };

  const dispose = await initLocalSyncBridge(store);
  window.dispatchEvent(new Event('pagehide'));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(flushCount, 0);

  subscriber();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(flushCount, 1);

  window.dispatchEvent(new Event('pagehide'));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(flushCount, 1);
  dispose();
});
