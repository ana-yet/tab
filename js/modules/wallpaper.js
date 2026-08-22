import { store } from '../state.js';

export const PRESET_WALLPAPERS = [
  { id: 'default', name: 'Anime Horizon (Default)', url: './assets/wallpaper.webp' },
  { id: 'dark-cyber', name: 'Dark Cyber City', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1920&q=80' },
  { id: 'minimal-mountains', name: 'Minimalist Night Mountains', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80' },
  { id: 'neon-space', name: 'Cosmic Nebula', url: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1920&q=80' },
  { id: 'calm-forest', name: 'Foggy Forest', url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1920&q=80' }
];

export function initWallpaper() {
  const bgImageLayer = document.querySelector('#bgImageLayer');
  const bgOverlay = document.querySelector('#bgOverlay');
  let currentUrl = '';

  function updateWallpaper() {
    const wp = store.getState().settings.wallpaper;
    let imageUrl = './assets/wallpaper.webp';

    if (wp.mode === 'preset') {
      const found = PRESET_WALLPAPERS.find(p => p.id === wp.presetId);
      imageUrl = found ? found.url : './assets/wallpaper.webp';
    } else if (wp.mode === 'custom' && wp.customUrl) {
      imageUrl = wp.customUrl;
    } else if (wp.mode === 'upload' && wp.dataUrl) {
      imageUrl = wp.dataUrl;
    }

    if (bgImageLayer && currentUrl !== imageUrl) {
      currentUrl = imageUrl;
      bgImageLayer.style.backgroundImage = `url("${imageUrl}")`;
    }

    // Apply overlay opacity without expensive backdrop filters on full screen
    const overlayOpacity = (wp.overlayOpacity !== undefined ? wp.overlayOpacity : 35) / 100;
    if (bgOverlay) {
      bgOverlay.style.backgroundColor = `rgba(5, 5, 10, ${overlayOpacity})`;
    }
  }

  // Subscribe only to settings.wallpaper changes
  store.subscribe(() => updateWallpaper(), 'settings');
  updateWallpaper();
}
