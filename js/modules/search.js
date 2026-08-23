import { store } from '../state.js';
import { showToast } from '../utils/ui.js';

const SEARCH_ENGINES = {
  google: { name: 'Google', icon: '⌕', url: 'https://www.google.com/search?q=' },
  duckduckgo: { name: 'DuckDuckGo', icon: '🦆', url: 'https://duckduckgo.com/?q=' },
  brave: { name: 'Brave', icon: '🦁', url: 'https://search.brave.com/search?q=' },
  bing: { name: 'Bing', icon: '🔍', url: 'https://www.bing.com/search?q=' },
  youtube: { name: 'YouTube', icon: '▶', url: 'https://www.youtube.com/results?search_query=' },
  chatgpt: { name: 'ChatGPT', icon: '✦', url: 'https://chatgpt.com/?q=' },
  custom: { name: 'Custom', icon: '⚙', url: '' }
};

export function initSearch() {
  const searchForm = document.querySelector('#searchForm');
  const searchInput = document.querySelector('#searchInput');
  const engineBtn = document.querySelector('#enginePickerBtn');
  const engineDropdown = document.querySelector('#engineDropdown');
  const engineIcon = document.querySelector('#currentEngineIcon');
  const customUrlRow = document.querySelector('#customEngineRow');
  const customUrlInput = document.querySelector('#customEngineUrlInput');
  const applyCustomBtn = document.querySelector('#applyCustomEngineBtn');

  if (!searchForm || !searchInput) return;

  function renderEngine() {
    const settings = store.getState().settings;
    const currentEngine = settings.searchEngine || 'google';
    const config = SEARCH_ENGINES[currentEngine] || SEARCH_ENGINES.google;

    if (engineIcon) engineIcon.textContent = config.icon;
    if (searchInput) {
      searchInput.placeholder = `Search with ${config.name}...`;
    }

    // Show/hide custom URL row
    if (customUrlRow) {
      customUrlRow.style.display = currentEngine === 'custom' ? 'flex' : 'none';
    }
    if (customUrlInput && currentEngine === 'custom') {
      customUrlInput.value = settings.customSearchUrl || '';
    }

    // Update active state on engine options
    if (engineDropdown) {
      engineDropdown.querySelectorAll('.engine-option').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.engine === currentEngine);
      });
    }
  }

  // Handle engine picking
  if (engineBtn && engineDropdown) {
    engineBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      engineDropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', () => {
      engineDropdown.classList.add('hidden');
    });

    engineDropdown.querySelectorAll('.engine-option').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const engineKey = e.currentTarget.dataset.engine;
        store.updateSettings({ searchEngine: engineKey });
        engineDropdown.classList.add('hidden');
      });
    });
  }

  // Handle custom engine URL save
  if (applyCustomBtn && customUrlInput) {
    applyCustomBtn.addEventListener('click', () => {
      const url = customUrlInput.value.trim();
      // Only allow http(s) schemes — blocks javascript:/data: URLs that could
      // be executed via window.location on search
      if (url && /^https?:\/\//i.test(url)) {
        store.updateSettings({ customSearchUrl: url });
        showToast('Custom search engine saved');
      } else {
        showToast('URL must start with http:// or https://', 'error');
      }
    });
  }

  // Handle Submit
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) return;

    const settings = store.getState().settings;
    const currentEngine = settings.searchEngine || 'google';

    if (currentEngine === 'custom' && settings.customSearchUrl) {
      let baseUrl = settings.customSearchUrl;
      if (baseUrl.includes('%s')) {
        window.location.href = baseUrl.replace('%s', encodeURIComponent(query));
      } else {
        window.location.href = baseUrl + encodeURIComponent(query);
      }
      return;
    }

    const engineConfig = SEARCH_ENGINES[currentEngine] || SEARCH_ENGINES.google;
    window.location.href = engineConfig.url + encodeURIComponent(query);
  });

  // Subscribe to settings only
  store.subscribe(() => renderEngine(), 'settings');
  renderEngine();
}
