import { LocalSyncStore } from './local-sync-store.js';

class SyncCoordinator {
  constructor(localStore = new LocalSyncStore()) {
    this.localStore = localStore;
    this.listeners = new Set();
  }

  async init() {
    const snapshot = await this.localStore.init();
    this._notify(snapshot);
    return snapshot;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return this.localStore.getSnapshot();
  }

  getPendingPush() {
    const snapshot = this.getSnapshot();
    if (!snapshot.outbox) return null;
    return {
      deviceId: snapshot.metadata.deviceId,
      baseRemoteRevision: snapshot.outbox.baseRemoteRevision,
      localRevision: snapshot.outbox.localRevision,
      envelope: snapshot.outbox.envelope
    };
  }

  async recordLocalCommit(state) {
    try {
      await this.localStore.recordLocalCommit(state);
      this._notify();
      return true;
    } catch (error) {
      this._emitWarning(`Your changes were saved locally, but could not be queued for cloud sync: ${error.message}`);
      return false;
    }
  }

  async markSyncing() {
    await this.localStore.markSyncing();
    this._notify();
  }

  async acknowledgePush(result) {
    const snapshot = await this.localStore.acknowledgePush(result);
    this._notify(snapshot);
    return snapshot;
  }

  async recordConflict(conflict) {
    const result = await this.localStore.recordConflict(conflict);
    this._notify();
    return result;
  }

  async recordError(error) {
    await this.localStore.recordError(error);
    this._notify();
  }

  _notify(snapshot = this.getSnapshot()) {
    for (const listener of this.listeners) {
      try { listener(snapshot); } catch (error) { console.error('Sync subscriber error:', error); }
    }
  }

  _emitWarning(message) {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('newtab:persistence-notice', {
        detail: { type: 'warning', message }
      }));
    }
  }
}

export const syncCoordinator = new SyncCoordinator();
export { SyncCoordinator };
