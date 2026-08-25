/**
 * Export and import helpers. Imported documents are fully normalized before
 * they can replace the live state.
 */

import { validateImportedState } from '../local-data-schema.js';

export function exportStateToFile(state) {
  const data = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(state, null, 2))}`;
  const downloadAnchor = document.createElement('a');
  const timestamp = new Date().toISOString().split('T')[0];
  downloadAnchor.setAttribute('href', data);
  downloadAnchor.setAttribute('download', `newtab_backup_${timestamp}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function validateImportedJSON(jsonObject) {
  try {
    return validateImportedState(jsonObject);
  } catch (error) {
    throw new Error(`Invalid backup: ${error.message}`);
  }
}
