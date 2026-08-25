import { store } from '../state.js';
import { getFaviconUrl } from '../utils/favicon.js';
import { showToast } from '../utils/ui.js';

export function initShortcutsModal() {
  const modal = document.querySelector('#shortcutModal');
  const titleInput = document.querySelector('#scTitleInput');
  const urlInput = document.querySelector('#scUrlInput');
  const folderSelect = document.querySelector('#scFolderSelect');
  const iconTypeSelect = document.querySelector('#scIconTypeSelect');
  const iconValueInput = document.querySelector('#scIconValueInput');
  const previewIcon = document.querySelector('#scPreviewIcon');
  const closeButton = document.querySelector('#closeShortcutModal');
  const cancelButton = document.querySelector('#cancelShortcutModal');
  const saveButton = document.querySelector('#saveShortcutModal');
  if (!modal) return;

  let editingShortcutId = null;

  function populateFolders(selectedFolderId) {
    folderSelect.innerHTML = '';
    store.getActiveWorkspace().folders.forEach((folder) => {
      const option = document.createElement('option');
      option.value = folder.id;
      option.textContent = `${folder.icon || '📁'} ${folder.name}`;
      option.selected = folder.id === selectedFolderId;
      folderSelect.appendChild(option);
    });
  }

  function updatePreview() {
    const url = urlInput.value.trim();
    const iconType = iconTypeSelect.value;
    const iconValue = iconValueInput.value.trim();
    previewIcon.innerHTML = '';
    if (iconType === 'favicon' && url) {
      const faviconUrl = getFaviconUrl(/^https?:\/\//i.test(url) ? url : `https://${url}`);
      if (faviconUrl) {
        const image = document.createElement('img');
        image.src = faviconUrl;
        image.onerror = () => { previewIcon.textContent = '🔗'; };
        previewIcon.appendChild(image);
        return;
      }
    } else if (iconType === 'emoji' && iconValue) {
      previewIcon.textContent = iconValue;
      return;
    } else if (iconType === 'custom-url' && iconValue) {
      const image = document.createElement('img');
      image.src = iconValue;
      image.onerror = () => { previewIcon.textContent = '🔗'; };
      previewIcon.appendChild(image);
      return;
    }
    previewIcon.textContent = '🔗';
  }

  urlInput.addEventListener('input', updatePreview);
  iconTypeSelect.addEventListener('change', () => {
    if (iconTypeSelect.value === 'emoji') {
      iconValueInput.placeholder = 'e.g. 🚀, ⚡, ⚛';
      iconValueInput.style.display = 'block';
    } else if (iconTypeSelect.value === 'custom-url') {
      iconValueInput.placeholder = 'https://example.com/icon.png';
      iconValueInput.style.display = 'block';
    } else {
      iconValueInput.style.display = 'none';
    }
    updatePreview();
  });
  iconValueInput.addEventListener('input', updatePreview);

  window.openAddShortcutModal = function openAddShortcutModal(defaultFolderId = null) {
    editingShortcutId = null;
    document.querySelector('#shortcutModalTitle').textContent = 'Add New Shortcut';
    titleInput.value = '';
    urlInput.value = '';
    iconTypeSelect.value = 'favicon';
    iconValueInput.value = '';
    iconValueInput.style.display = 'none';
    const workspace = store.getActiveWorkspace();
    populateFolders(defaultFolderId || (workspace.folders[0] ? workspace.folders[0].id : null));
    updatePreview();
    modal.classList.remove('hidden');
    setTimeout(() => urlInput.focus(), 50);
  };

  window.openEditShortcutModal = function openEditShortcutModal(shortcutId) {
    let foundShortcut;
    let foundFolderId;
    for (const folder of store.getActiveWorkspace().folders) {
      const shortcut = folder.shortcuts.find((item) => item.id === shortcutId);
      if (shortcut) { foundShortcut = shortcut; foundFolderId = folder.id; break; }
    }
    if (!foundShortcut) return;
    editingShortcutId = shortcutId;
    document.querySelector('#shortcutModalTitle').textContent = 'Edit Shortcut';
    titleInput.value = foundShortcut.title;
    urlInput.value = foundShortcut.url;
    iconTypeSelect.value = foundShortcut.iconType || 'favicon';
    iconValueInput.value = foundShortcut.iconValue || '';
    iconValueInput.style.display = iconTypeSelect.value === 'favicon' ? 'none' : 'block';
    populateFolders(foundFolderId);
    updatePreview();
    modal.classList.remove('hidden');
    setTimeout(() => titleInput.focus(), 50);
  };

  function closeModal() {
    modal.classList.add('hidden');
    editingShortcutId = null;
  }

  closeButton.addEventListener('click', closeModal);
  cancelButton.addEventListener('click', closeModal);
  saveButton.addEventListener('click', () => {
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    const folderId = folderSelect.value;
    const iconType = iconTypeSelect.value;
    const iconValue = iconValueInput.value.trim();
    if (!url) { urlInput.focus(); return; }

    const saved = editingShortcutId
      ? store.updateShortcut(editingShortcutId, {
        title: title || url, url, iconType, iconValue, targetFolderId: folderId
      })
      : store.addShortcut(folderId, { title: title || url, url, iconType, iconValue });

    if (!saved) {
      showToast('Shortcut could not be saved. Check the URL and icon URL.', 'error');
      urlInput.focus();
      return;
    }
    closeModal();
  });

  modal.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModal();
    if (event.key === 'Enter' && event.target !== cancelButton && event.target !== closeButton) {
      event.preventDefault();
      saveButton.click();
    }
  });
  modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });
}
