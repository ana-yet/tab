/**
 * Lightweight shared UI primitives: toasts + promise-based dialogs.
 * One reusable dialog pattern for confirm / prompt / help — no per-dialog copies.
 */

let dialogOverlay = null;
let lastFocusedElement = null;

function getFocusable(container) {
  return [...container.querySelectorAll(
    'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
  )].filter(el => !el.disabled && el.offsetParent !== null);
}

function trapTab(e, container) {
  const focusables = getFocusable(container);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function buildDialogCard({ title, message, danger }) {
  const card = document.createElement('div');
  card.className = 'dialog-card';
  card.setAttribute('role', 'document');

  const titleEl = document.createElement('h2');
  titleEl.className = 'dialog-title';
  titleEl.textContent = title;
  card.appendChild(titleEl);

  if (message) {
    const msgEl = document.createElement('p');
    msgEl.className = 'dialog-message';
    msgEl.textContent = message; // textContent: never trust caller-provided strings
    card.appendChild(msgEl);
  }

  if (danger) card.classList.add('danger');
  return card;
}

function openDialog(card, onClose) {
  lastFocusedElement = document.activeElement;

  dialogOverlay = document.createElement('div');
  dialogOverlay.className = 'dialog-overlay';
  dialogOverlay.appendChild(card);
  document.body.appendChild(dialogOverlay);

  function cleanup(result) {
    dialogOverlay.remove();
    dialogOverlay = null;
    document.removeEventListener('keydown', onKey, true);
    // Restore focus to wherever the user was
    if (lastFocusedElement && document.contains(lastFocusedElement)) {
      lastFocusedElement.focus();
    }
    onClose(result);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup(null);
    } else if (e.key === 'Tab') {
      trapTab(e, card);
    }
  }

  dialogOverlay.addEventListener('mousedown', (e) => {
    if (e.target === dialogOverlay) cleanup(null);
  });

  document.addEventListener('keydown', onKey, true);
  return cleanup;
}

/**
 * Confirmation dialog. Resolves true (confirmed) / false (cancelled).
 */
export function confirmDialog({ title, message = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const card = buildDialogCard({ title, message, danger });

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'secondary-button';
    cancelBtn.textContent = cancelLabel;

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = danger ? 'danger-button' : 'primary-button';
    confirmBtn.textContent = confirmLabel;

    actions.append(cancelBtn, confirmBtn);
    card.appendChild(actions);

    const close = openDialog(card, (result) => resolve(result === true));

    cancelBtn.addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target !== cancelBtn) {
        e.preventDefault();
        close(true);
      }
    });

    confirmBtn.focus();
  });
}

/**
 * Input dialog. Resolves the trimmed string, or null if cancelled.
 */
export function promptDialog({ title, message = '', placeholder = '', initialValue = '', confirmLabel = 'Save', validate = null }) {
  return new Promise((resolve) => {
    const card = buildDialogCard({ title, message, danger: false });

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'goal-input dialog-input';
    input.placeholder = placeholder;
    input.value = initialValue;
    input.setAttribute('aria-label', title);
    card.appendChild(input);

    const errorEl = document.createElement('p');
    errorEl.className = 'dialog-error';
    errorEl.setAttribute('role', 'alert');
    card.appendChild(errorEl);

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'secondary-button';
    cancelBtn.textContent = 'Cancel';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'primary-button';
    confirmBtn.textContent = confirmLabel;

    actions.append(cancelBtn, confirmBtn);
    card.appendChild(actions);

    function attemptClose() {
      const value = input.value.trim();
      if (!value) {
        errorEl.textContent = 'Please enter a value.';
        input.focus();
        return;
      }
      if (validate) {
        const err = validate(value);
        if (err) {
          errorEl.textContent = err;
          input.focus();
          return;
        }
      }
      close(value);
    }

    const close = openDialog(card, (result) => resolve(typeof result === 'string' ? result : null));

    cancelBtn.addEventListener('click', () => close(null));
    confirmBtn.addEventListener('click', attemptClose);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        attemptClose();
      }
    });
    input.addEventListener('input', () => { errorEl.textContent = ''; });

    input.focus();
    input.select();
  });
}

/**
 * Keyboard shortcuts reference.
 */
export function showKeyboardHelp() {
  const shortcuts = [
    ['/', 'Focus search'],
    ['Ctrl K', 'Command palette'],
    ['N', 'New shortcut'],
    ['C', 'Customize (settings)'],
    ['1 – 9', 'Open shortcut in first folder'],
    ['Esc', 'Close dialogs & menus']
  ];

  const card = document.createElement('div');
  card.className = 'dialog-card';

  const titleEl = document.createElement('h2');
  titleEl.className = 'dialog-title';
  titleEl.textContent = 'Keyboard Shortcuts';
  card.appendChild(titleEl);

  const list = document.createElement('div');
  list.className = 'shortcut-help-list';
  for (const [key, desc] of shortcuts) {
    const row = document.createElement('div');
    row.className = 'shortcut-help-row';
    const kbd = document.createElement('kbd');
    kbd.textContent = key;
    const label = document.createElement('span');
    label.textContent = desc;
    row.append(kbd, label);
    list.appendChild(row);
  }
  card.appendChild(list);

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className = 'primary-button';
  okBtn.textContent = 'Got it';
  actions.appendChild(okBtn);
  card.appendChild(actions);

  const close = openDialog(card, () => {});
  okBtn.addEventListener('click', () => close(null));
  okBtn.focus();
}

/**
 * Minimal toast feedback. Stacks bottom-center, auto-dismisses.
 */
export function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }

  // Don't spam: cap visible toasts
  while (container.children.length >= 3) {
    container.firstChild.remove();
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toast.addEventListener('click', () => toast.remove());
  container.appendChild(toast);

  setTimeout(() => toast.remove(), 2600);
}
