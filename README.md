# My Minimal New Tab

A lightweight Chromium extension that replaces the default new tab page with a calm, personal workspace dashboard — clock, multi-engine search, workspaces, folders, and shortcuts.

Works in **Brave**, **Chrome**, **Edge**, and other Chromium browsers.

## Features

- **Live clock & greeting** — 12/24-hour time with optional seconds, date row, and morning / afternoon / evening message
- **Multi-engine web search** — Google, DuckDuckGo, Brave, Bing, YouTube, ChatGPT, or a custom `%s` URL
- **Workspaces** — group folders & shortcuts into contexts (Personal, Development, Learning…)
- **Folders & shortcuts** — favicon icons, emoji or custom image icons, drag & drop reordering
- **Command palette** — `Ctrl+K` to search shortcuts, switch workspaces, run actions
- **Settings drawer** — accent color, glass blur/opacity, wallpapers (preset / URL / upload), clock options, section visibility
- **Backup & restore** — export/import your full workspace as JSON
- **Context menus** — right-click shortcuts and folders for quick actions
- **Keyboard shortcuts** — `/`, `n`, `c`, `Ctrl+K`, `1–9`, `Esc`

## Project structure

```
tab/
├── manifest.json        # Extension config (Manifest V3)
├── index.html           # New tab UI shell
├── style.css            # Styles (glass theme, CSS custom properties)
├── js/
│   ├── app.js           # Entry point: init order + global hotkeys
│   ├── state.js         # Central store: pub/sub, filtered subscriptions, debounced saves
│   ├── storage.js       # chrome.storage.local adapter (localStorage fallback)
│   ├── modules/
│   │   ├── clock.js             # Live clock, date, greeting
│   │   ├── search.js            # Multi-engine search + engine picker
│   │   ├── favorites.js         # Workspace/folder/shortcut rendering + drag & drop
│   │   ├── shortcuts-modal.js   # Add/edit shortcut dialog
│   │   ├── context-menu.js      # Custom right-click menus
│   │   ├── command-palette.js   # Ctrl+K palette
│   │   ├── settings.js          # Settings drawer logic
│   │   └── wallpaper.js         # Wallpaper presets/custom/upload rendering
│   └── utils/
│       ├── export-import.js     # JSON backup export/import + validation
│       └── favicon.js           # Favicon URLs, domain labels, emoji fallbacks
└── assets/
    └── wallpaper.webp   # Default background
```

## Install (developer mode)

1. Open `brave://extensions` (or `chrome://extensions` / `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder (`tab`).

Open a new tab to use it.

## Customize

- **Everything** — open the settings drawer with the ⚙ Customize button or press `c`.
- **Default shortcuts** — edit `DEFAULT_STATE` in `js/storage.js`.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `/` | Focus search |
| `n` | Add new shortcut |
| `c` | Open settings drawer |
| `Ctrl+K` | Command palette |
| `1–9` | Open shortcut in first folder |
| `Esc` | Close modal / drawer / palette |

## Notes

- State is stored in `chrome.storage.local` under `newtab_workspace_v2`; uploaded wallpapers are stored separately under `newtab_wallpaper_data` to keep routine saves small.
- Falls back to `localStorage` when `chrome.storage` is unavailable.
- No build step or dependencies — plain HTML, CSS, and JavaScript ES modules.
