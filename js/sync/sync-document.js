import { cloneState, createEntityId, normalizeState } from '../local-data-schema.js';

export const SYNC_FORMAT_VERSION = 1;
export const PLAINTEXT_ENCRYPTION_VERSION = 0;

export function createSyncableState(state) {
  const syncable = cloneState(normalizeState(state));
  // Uploaded image bytes remain device-local. D1 is intended for the compact
  // workspace document, not multi-megabyte binary assets.
  syncable.settings.wallpaper.dataUrl = '';
  return syncable;
}

export function createSyncEnvelope(state, { deviceId, localRevision, createdAt = new Date().toISOString() }) {
  if (!deviceId || typeof deviceId !== 'string') throw new Error('A device ID is required for sync envelopes.');
  if (!Number.isSafeInteger(localRevision) || localRevision < 1) {
    throw new Error('A positive local revision is required for sync envelopes.');
  }
  const payload = createSyncableState(state);
  return {
    formatVersion: SYNC_FORMAT_VERSION,
    schemaVersion: payload.version,
    encryptionVersion: PLAINTEXT_ENCRYPTION_VERSION,
    encoding: 'json',
    mutationId: createEntityId('mutation'),
    deviceId,
    localRevision,
    createdAt,
    excludedFields: ['settings.wallpaper.dataUrl'],
    payload
  };
}

export function validateSyncEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Sync envelope must be an object.');
  if (value.formatVersion !== SYNC_FORMAT_VERSION) throw new Error('Unsupported sync envelope version.');
  if (value.encryptionVersion !== PLAINTEXT_ENCRYPTION_VERSION || value.encoding !== 'json') {
    throw new Error('This client only supports plaintext JSON sync envelopes.');
  }
  if (typeof value.mutationId !== 'string' || !value.mutationId) throw new Error('Sync mutation ID is missing.');
  if (typeof value.deviceId !== 'string' || !value.deviceId) throw new Error('Sync device ID is missing.');
  if (!Number.isSafeInteger(value.localRevision) || value.localRevision < 1) {
    throw new Error('Sync local revision is invalid.');
  }
  const payload = createSyncableState(value.payload);
  if (value.schemaVersion !== payload.version) throw new Error('Sync schema version does not match its payload.');
  return { ...cloneState(value), payload };
}
