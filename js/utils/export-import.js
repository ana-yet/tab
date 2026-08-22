/**
 * Export and Import functionality with validation schema
 */

export function exportStateToFile(state) {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state, null, 2));
  const downloadAnchor = document.createElement('a');
  const timestamp = new Date().toISOString().split('T')[0];
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `newtab_backup_${timestamp}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function validateImportedJSON(jsonObj) {
  if (!jsonObj || typeof jsonObj !== 'object') {
    throw new Error('Invalid JSON data format.');
  }

  if (!Array.isArray(jsonObj.workspaces) && !jsonObj.settings) {
    throw new Error('Uploaded JSON is missing required workspaces or settings structure.');
  }

  if (jsonObj.workspaces) {
    for (const ws of jsonObj.workspaces) {
      if (!ws.id || !ws.name || !Array.isArray(ws.folders)) {
        throw new Error(`Workspace "${ws.name || 'Unknown'}" is missing required fields.`);
      }
      for (const folder of ws.folders) {
        if (!folder.id || !folder.name || !Array.isArray(folder.shortcuts)) {
          throw new Error(`Folder "${folder.name || 'Unknown'}" in workspace "${ws.name}" is corrupted.`);
        }
        for (const sc of folder.shortcuts) {
          if (!sc.id || !sc.title || !sc.url) {
            throw new Error(`Shortcut in folder "${folder.name}" is missing title or URL.`);
          }
        }
      }
    }
  }

  return true;
}
