import { store } from '../state.js';

export function initClock() {
  const clockEl = document.querySelector('#clock');
  const dateEl = document.querySelector('#date');
  const greetingEl = document.querySelector('#greeting');

  // Cache settings to avoid reading store every second
  let cachedSettings = store.getState().settings.clock;

  function update() {
    const now = new Date();

    let hours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    if (!cachedSettings.format24h) {
      hours = hours % 12 || 12;
    }
    const hoursStr = String(hours).padStart(2, '0');

    if (clockEl) {
      clockEl.textContent = cachedSettings.showSeconds
        ? `${hoursStr}:${minutes}:${seconds}`
        : `${hoursStr}:${minutes}`;
      clockEl.className = `clock-size-${cachedSettings.size || 'md'}`;
    }

    if (dateEl) {
      dateEl.style.display = cachedSettings.showDate ? 'inline' : 'none';
      dateEl.textContent = now.toLocaleDateString([], {
        weekday: 'long',
        month: 'long',
        day: 'numeric'
      });
    }

    if (greetingEl) {
      greetingEl.style.display = cachedSettings.showGreeting ? 'inline' : 'none';
      const curHour = now.getHours();
      if (curHour < 12) greetingEl.textContent = 'Good morning.';
      else if (curHour < 18) greetingEl.textContent = 'Good afternoon.';
      else greetingEl.textContent = 'Good evening.';
    }
  }

  update();
  setInterval(update, 1000);

  // Only update cached settings when settings actually change
  store.subscribe(() => {
    cachedSettings = store.getState().settings.clock;
    update();
  }, 'settings');
}
