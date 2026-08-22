import { store } from '../state.js';
import { getFaviconUrl } from '../utils/favicon.js';

export function initShortcutsModal() {
  const modal = document.querySelector('#shortcutModal');
  const titleInput = document.querySelector('#scTitleInput');
  const urlInput = document.querySelector('#scUrlInput');
  const folderSelect = document.querySelector('#scFolderSelect');
  const iconTypeSelect = document.querySelector('#scIconTypeSelect');
  const iconValueInput = document.querySelector('#scIconValueInput');
  const previewIcon = document.querySelector('#scPreviewIcon');

  const closeBtn = document.querySelector('#closeShortcutModal');
  const cancelBtn = document.querySelector('#cancelShortcutModal');
  const saveBtn = document.querySelector('#saveShortcutModal');

  let editingShortcutId = null;

  if (!modal) return;

  function populateFolders(selectedFolderId) {
    const ws = store.getActiveWorkspace();
    folderSelect.innerHTML = '';
    ws.folders.forEach(folder => {
      const opt = document.createElement('option');
      opt.value = folder.id;
      opt.textContent = `${folder.icon || '📁'} ${folder.name}`;
      if (folder.id === selectedFolderId) {
        opt.selected = true;
      }
      folderSelect.appendChild(opt);
    });
  }

  function updatePreview() {
    const url = urlInput.value.trim();
    const iconType = iconTypeSelect.value;
    const iconValue = iconValueInput.value.trim();

    previewIcon.innerHTML = '';

    if (iconType === 'favicon' && url) {
      const favUrl = getFaviconUrl(url.startsWith('http') ? url : 'https://' + url);
      if (favUrl) {
        const img = document.createElement('img');
        img.src = favUrl;
        img.onerror = () => { previewIcon.textContent = '🔗'; };
        previewIcon.appendChild(img);
        return;
      }
    } else if (iconType === 'emoji' && iconValue) {
      previewIcon.textContent = iconValue;
      return;
    } else if (iconType === 'custom-url' && iconValue) {
      const img = document.createElement('img');
      img.src = iconValue;
      img.onerror = () => { previewIcon.textContent = '🔗'; };
      previewIcon.appendChild(img);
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

  window.openAddShortcutModal = function(defaultFolderId = null) {
    editingShortcutId = null;
    document.querySelector('#shortcutModalTitle').textContent = 'Add New Shortcut';
    titleInput.value = '';
    urlInput.value = '';
    iconTypeSelect.value = 'favicon';
    iconValueInput.value = '';
    iconValueInput.style.display = 'none';

    const ws = store.getActiveWorkspace();
    const targetFolder = defaultFolderId || (ws.folders[0] ? ws.folders[0].id : null);
    populateFolders(targetFolder);
    updatePreview();

    modal.classList.remove('hidden');
    setTimeout(() => urlInput.focus(), 50);
  };

  window.openEditShortcutModal = function(shortcutId) {
    const ws = store.getActiveWorkspace();
    let foundShortcut = null;
    let foundFolderId = null;

    for (const f of ws.folders) {
      const sc = f.shortcuts.find(s => s.id === shortcutId);
      if (sc) {
        foundShortcut = sc;
        foundFolderId = f.id;
        break;
      }
    }

    if (!foundShortcut) return;

    editingShortcutId = shortcutId;
    document.querySelector('#shortcutModalTitle').textContent = 'Edit Shortcut';
    titleInput.value = foundShortcut.title;
    urlInput.value = foundShortcut.url;
    iconTypeSelect.value = foundShortcut.iconType || 'favicon';
    iconValueInput.value = foundShortcut.iconValue || '';
    
    if (iconTypeSelect.value !== 'favicon') {
      iconValueInput.style.display = 'block';
    } else {
      iconValueInput.style.display = 'none';
    }

    populateFolders(foundFolderId);
    updatePreview();

    modal.classList.remove('hidden');
    setTimeout(() => titleInput.focus(), 50);
  };

  function closeModal() {
    modal.classList.add('hidden');
    editingShortcutId = null;
  }

  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);

  saveBtn.addEventListener('click', () => {
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    const folderId = folderSelect.value;
    const iconType = iconTypeSelect.value;
    const iconValue = iconValueInput.value.trim();

    if (!url) {
      urlInput.focus();
      return;
    }

    if (editingShortcutId) {
      store.updateShortcut(editingShortcutId, {
        title: title || url,
        url,
        iconType,
        iconValue,
        targetFolderId: folderId
      });
    } else {
      store.addShortcut(folderId, {
        title: title || url,
        url,
        iconType,
        iconValue
      });
    }

    closeModal();
  });

  // Modal keyboard handling
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
    if (e.key === 'Enter' && e.target !== cancelBtn && e.target !== closeBtn) {
      e.preventDefault();
      saveBtn.click();
    }
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
}
