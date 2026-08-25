# Phase Two: Local Sync Foundation

Phase two introduces local sync bookkeeping only. It makes no network requests
and does not require an account, Worker, or D1 database. The extension remains
fully local-first.

## Persisted keys

| Key | Purpose |
| --- | --- |
| `newtab_sync_metadata_v1` | Stable device identity, local/remote revisions, status, and acknowledgement state. |
| `newtab_sync_outbox_v1` | The latest coalesced whole-document mutation waiting to be pushed. |
| `newtab_sync_conflict_v1` | A remote candidate preserved for explicit conflict resolution. |
| `newtab_sync_quarantine_v1` | Diagnostic record produced when sync bookkeeping is malformed. |

The outbox contains one latest-state document rather than an unbounded event
log. Rapid edits therefore cost one eventual network push when a transport is
added.

## Sync envelope

The current envelope is plaintext JSON:

```json
{
  "formatVersion": 1,
  "schemaVersion": 2,
  "encryptionVersion": 0,
  "encoding": "json",
  "mutationId": "mutation-<uuid>",
  "deviceId": "device-<uuid>",
  "localRevision": 1,
  "createdAt": "<ISO timestamp>",
  "excludedFields": ["settings.wallpaper.dataUrl"],
  "payload": {}
}
```

`encryptionVersion: 0` is deliberately explicit. A future encrypted codec can
replace `payload` with ciphertext while retaining the envelope, revision, and
transport contracts.

Uploaded wallpaper bytes are device-local and are not copied into the outbox.
The D1 document transport should not be used as binary asset storage.

## Transport boundary for the next phase

`SyncCoordinator.getPendingPush()` returns everything a Worker transport will
need:

- stable `deviceId`;
- optimistic `baseRemoteRevision`;
- monotonic `localRevision`;
- versioned sync envelope.

After a successful conditional push, the transport calls
`acknowledgePush({ localRevision, remoteRevision })`. An acknowledgement only
clears the exact outbox revision it represents, so an edit made while a request
is in flight cannot be lost.

When both local and remote documents changed, `recordConflict()` preserves the
remote envelope separately and leaves the local outbox intact. Conflict policy
can therefore be added without destructive last-write-wins behavior.

## Local-first failure behavior

The sync bridge waits for the normal local save to succeed before updating the
outbox. Failure of the separate sync bookkeeping layer produces a warning but
does not block the UI or invalidate the primary local state.
