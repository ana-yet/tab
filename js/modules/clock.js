import { store } from '../state.js';

export function initClock() {
  const clockEl = document.querySelector('#clock');
  const dateEl = document.querySelector('#date');
  const greetingEl = document.querySelector('#greeting');

  // Cache settings to avoid reading store every second
  let cachedSettings = store.getState().settings.clock;

  // Cache last rendered values: the tick runs every second but the time text,
  // date and greeting only change once per second / day / hour respectively.
  // Skipping identical writes avoids pointless style recalculation.
  let lastTimeText = '';
  let lastSizeClass = '';
  let lastDateText = '';
  let lastGreetingText = '';
  let lastDateVisible = null;
  let lastGreetingVisible = null;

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
      const timeText = cachedSettings.showSeconds
        ? `${hoursStr}:${minutes}:${seconds}`
        : `${hoursStr}:${minutes}`;
      const sizeClass = `clock-size-${cachedSettings.size || 'md'}`;

      if (timeText !== lastTimeText) {
        clockEl.textContent = timeText;
        lastTimeText = timeText;
      }
      if (sizeClass !== lastSizeClass) {
        clockEl.className = sizeClass;
        lastSizeClass = sizeClass;
      }
    }

    if (dateEl) {
      const dateVisible = !!cachedSettings.showDate;
      if (dateVisible !== lastDateVisible) {
        dateEl.style.display = dateVisible ? 'inline' : 'none';
        lastDateVisible = dateVisible;
      }
      // Date text only rolls over at midnight
      const dateText = now.toLocaleDateString([], {
        weekday: 'long',
        month: 'long',
        day: 'numeric'
      });
      if (dateText !== lastDateText) {
        dateEl.textContent = dateText;
        lastDateText = dateText;
      }
    }

    if (greetingEl) {
      const greetingVisible = !!cachedSettings.showGreeting;
      if (greetingVisible !== lastGreetingVisible) {
        greetingEl.style.display = greetingVisible ? 'inline' : 'none';
        lastGreetingVisible = greetingVisible;
      }
      // Greeting only changes a few times per day
      const curHour = now.getHours();
      const greetingText =
        curHour < 12 ? 'Good morning.' :
        curHour < 18 ? 'Good afternoon.' : 'Good evening.';
      if (greetingText !== lastGreetingText) {
        greetingEl.textContent = greetingText;
        lastGreetingText = greetingText;
      }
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
