import { syncCoordinator } from './sync-coordinator.js';

const QUEUE_DELAY_MS = 400;

function warn(message) {
  window.dispatchEvent(new CustomEvent('newtab:persistence-notice', {
    detail: { type: 'warning', message }
  }));
}

export async function initLocalSyncBridge(store) {
  try {
    await syncCoordinator.init();
  } catch (error) {
    // Sync bookkeeping is auxiliary. The local application must still start
    // and remain fully usable when this separate storage layer fails.
    warn(`Cloud sync bookkeeping is unavailable; local mode is still active: ${error.message}`);
  }

  let queueTimer = null;
  let changeVersion = 0;
  let queuedVersion = 0;

  const commitLatestState = async () => {
    if (changeVersion === queuedVersion) return true;
    const versionBeingQueued = changeVersion;
    const locallySaved = await store.flush();
    if (!locallySaved) return false;
    const queued = await syncCoordinator.recordLocalCommit(store.getState());
    if (queued) queuedVersion = Math.max(queuedVersion, versionBeingQueued);
    return queued;
  };

  const queueLatestState = () => {
    changeVersion += 1;
    if (queueTimer) clearTimeout(queueTimer);
    queueTimer = setTimeout(async () => {
      queueTimer = null;
      await commitLatestState();
    }, QUEUE_DELAY_MS);
  };

  const unsubscribe = store.subscribe(queueLatestState, 'all');
  const flushBeforePageHide = () => {
    if (changeVersion === queuedVersion) return;
    if (queueTimer) {
      clearTimeout(queueTimer);
      queueTimer = null;
    }
    void commitLatestState();
  };
  window.addEventListener('pagehide', flushBeforePageHide);

  return () => {
    unsubscribe();
    if (queueTimer) clearTimeout(queueTimer);
    window.removeEventListener('pagehide', flushBeforePageHide);
  };
}
