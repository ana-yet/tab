import { cloneState, createEntityId } from '../local-data-schema.js';
import { createSyncEnvelope, validateSyncEnvelope } from './sync-document.js';

export const SYNC_STORAGE_KEYS = Object.freeze({
  metadata: 'newtab_sync_metadata_v1',
  outbox: 'newtab_sync_outbox_v1',
  conflict: 'newtab_sync_conflict_v1',
  quarantine: 'newtab_sync_quarantine_v1'
});

const METADATA_VERSION = 1;
const STATUSES = new Set(['local-only', 'pending', 'syncing', 'synced', 'conflict', 'error']);

function chromeGet(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (result) => {
      const error = chrome.runtime && chrome.runtime.lastError;
      if (error) reject(new Error(error.message || 'Could not read sync metadata.'));
      else resolve(result || {});
    });
  });
}

function chromeSet(payload) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(payload, () => {
      const error = chrome.runtime && chrome.runtime.lastError;
      if (error) reject(new Error(error.message || 'Could not write sync metadata.'));
      else resolve();
    });
  });
}

const hasChromeStorage = () => typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);

async function readValues(keys) {
  if (hasChromeStorage()) return chromeGet(keys);
  const result = {};
  for (const key of keys) {
    const raw = localStorage.getItem(key);
    if (raw !== null) result[key] = JSON.parse(raw);
  }
  return result;
}

async function writeValues(payload) {
  if (hasChromeStorage()) return chromeSet(payload);
  for (const [key, value] of Object.entries(payload)) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  }
}

function defaultMetadata() {
  return {
    metadataVersion: METADATA_VERSION,
    deviceId: createEntityId('device'),
    localRevision: 0,
    lastAcknowledgedLocalRevision: 0,
    remoteRevision: 0,
    pending: false,
    status: 'local-only',
    lastSyncAt: null,
    conflictRemoteRevision: null,
    lastError: null
  };
}

function nonNegativeInteger(value, name, fallback = 0) {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${name} must be a non-negative integer.`);
  return value;
}

function nullableString(value, name) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > 2000) throw new Error(`${name} must be a string or null.`);
  return value;
}

export function normalizeSyncMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Sync metadata must be an object.');
  if (value.metadataVersion !== METADATA_VERSION) throw new Error('Unsupported sync metadata version.');
  if (typeof value.deviceId !== 'string' || !/^device-[A-Za-z0-9-]+$/.test(value.deviceId)) {
    throw new Error('Sync device ID is invalid.');
  }
  const status = STATUSES.has(value.status) ? value.status : 'local-only';
  return {
    metadataVersion: METADATA_VERSION,
    deviceId: value.deviceId,
    localRevision: nonNegativeInteger(value.localRevision, 'localRevision'),
    lastAcknowledgedLocalRevision: nonNegativeInteger(
      value.lastAcknowledgedLocalRevision, 'lastAcknowledgedLocalRevision'
    ),
    remoteRevision: nonNegativeInteger(value.remoteRevision, 'remoteRevision'),
    pending: Boolean(value.pending),
    status,
    lastSyncAt: nullableString(value.lastSyncAt, 'lastSyncAt'),
    conflictRemoteRevision: value.conflictRemoteRevision === null || value.conflictRemoteRevision === undefined
      ? null
      : nonNegativeInteger(value.conflictRemoteRevision, 'conflictRemoteRevision'),
    lastError: nullableString(value.lastError, 'lastError')
  };
}

function normalizeOutbox(value) {
  if (!value) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Sync outbox must be an object.');
  const envelope = validateSyncEnvelope(value.envelope);
  const localRevision = nonNegativeInteger(value.localRevision, 'outbox.localRevision');
  if (localRevision < 1 || envelope.localRevision !== localRevision) throw new Error('Outbox revision mismatch.');
  return {
    localRevision,
    baseRemoteRevision: nonNegativeInteger(value.baseRemoteRevision, 'outbox.baseRemoteRevision'),
    queuedAt: nullableString(value.queuedAt, 'outbox.queuedAt'),
    envelope
  };
}

export class LocalSyncStore {
  constructor() {
    this.metadata = null;
    this.outbox = null;
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return this.getSnapshot();
    try {
      const stored = await readValues([SYNC_STORAGE_KEYS.metadata, SYNC_STORAGE_KEYS.outbox]);
      this.metadata = stored[SYNC_STORAGE_KEYS.metadata]
        ? normalizeSyncMetadata(stored[SYNC_STORAGE_KEYS.metadata])
        : defaultMetadata();
      this.outbox = normalizeOutbox(stored[SYNC_STORAGE_KEYS.outbox]);
      if (this.outbox) {
        this.metadata.localRevision = Math.max(this.metadata.localRevision, this.outbox.localRevision);
        this.metadata.pending = true;
        if (this.metadata.status !== 'conflict') this.metadata.status = 'pending';
      } else if (this.metadata.pending) {
        this.metadata.pending = false;
        this.metadata.status = 'local-only';
      }
      await writeValues({ [SYNC_STORAGE_KEYS.metadata]: this.metadata });
    } catch (error) {
      const invalid = { capturedAt: new Date().toISOString(), reason: error.message };
      this.metadata = defaultMetadata();
      this.outbox = null;
      await writeValues({
        [SYNC_STORAGE_KEYS.quarantine]: invalid,
        [SYNC_STORAGE_KEYS.metadata]: this.metadata,
        [SYNC_STORAGE_KEYS.outbox]: null
      });
    }
    this.initialized = true;
    return this.getSnapshot();
  }

  async recordLocalCommit(state) {
    await this.init();
    const previousMetadata = cloneState(this.metadata);
    const previousOutbox = this.outbox ? cloneState(this.outbox) : null;
    const localRevision = this.metadata.localRevision + 1;
    const queuedAt = new Date().toISOString();
    const outbox = {
      localRevision,
      baseRemoteRevision: this.metadata.remoteRevision,
      queuedAt,
      envelope: createSyncEnvelope(state, { deviceId: this.metadata.deviceId, localRevision, createdAt: queuedAt })
    };
    this.metadata = {
      ...this.metadata,
      localRevision,
      pending: true,
      status: 'pending',
      conflictRemoteRevision: null,
      lastError: null
    };
    this.outbox = outbox;
    try {
      await writeValues({
        [SYNC_STORAGE_KEYS.metadata]: this.metadata,
        [SYNC_STORAGE_KEYS.outbox]: this.outbox
      });
      return true;
    } catch (error) {
      this.metadata = previousMetadata;
      this.outbox = previousOutbox;
      throw error;
    }
  }

  async markSyncing() {
    await this.init();
    this.metadata.status = 'syncing';
    this.metadata.lastError = null;
    await writeValues({ [SYNC_STORAGE_KEYS.metadata]: this.metadata });
  }

  async acknowledgePush({ localRevision, remoteRevision }) {
    await this.init();
    const acknowledgedLocal = nonNegativeInteger(localRevision, 'localRevision');
    const acknowledgedRemote = nonNegativeInteger(remoteRevision, 'remoteRevision');
    this.metadata.lastAcknowledgedLocalRevision = Math.max(
      this.metadata.lastAcknowledgedLocalRevision, acknowledgedLocal
    );
    this.metadata.remoteRevision = Math.max(this.metadata.remoteRevision, acknowledgedRemote);
    this.metadata.lastSyncAt = new Date().toISOString();
    const acknowledgesCurrentOutbox = this.outbox && this.outbox.localRevision === acknowledgedLocal;
    if (acknowledgesCurrentOutbox) this.outbox = null;
    this.metadata.pending = Boolean(this.outbox);
    this.metadata.status = this.outbox ? 'pending' : 'synced';
    this.metadata.lastError = null;
    await writeValues({
      [SYNC_STORAGE_KEYS.metadata]: this.metadata,
      [SYNC_STORAGE_KEYS.outbox]: this.outbox
    });
    return this.getSnapshot();
  }

  async recordConflict({ remoteRevision, remoteEnvelope }) {
    await this.init();
    const conflict = {
      capturedAt: new Date().toISOString(),
      remoteRevision: nonNegativeInteger(remoteRevision, 'remoteRevision'),
      remoteEnvelope: validateSyncEnvelope(remoteEnvelope)
    };
    this.metadata.status = 'conflict';
    this.metadata.pending = Boolean(this.outbox);
    this.metadata.conflictRemoteRevision = conflict.remoteRevision;
    await writeValues({
      [SYNC_STORAGE_KEYS.metadata]: this.metadata,
      [SYNC_STORAGE_KEYS.conflict]: conflict
    });
    return cloneState(conflict);
  }

  async recordError(error) {
    await this.init();
    this.metadata.status = 'error';
    this.metadata.lastError = String(error && error.message ? error.message : error).slice(0, 2000);
    await writeValues({ [SYNC_STORAGE_KEYS.metadata]: this.metadata });
  }

  getSnapshot() {
    return {
      metadata: this.metadata ? cloneState(this.metadata) : null,
      outbox: this.outbox ? cloneState(this.outbox) : null
    };
  }
}
