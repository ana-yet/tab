# My Minimal New Tab

A lightweight Chromium extension that replaces the default new tab page with a calm, personal dashboard — clock, search, daily goal, and a 25-minute focus timer.

Works in **Brave**, **Chrome**, **Edge**, and other Chromium browsers.

## Features

- **Live clock & greeting** — 24-hour time with a morning / afternoon / evening message
- **Web search** — Google search from the page (`/` focuses the search box)
- **Daily goal** — set one focus for the day; saved in `localStorage`
- **Focus timer** — 25-minute session with pause and stop
- **Quick links** — GitHub, Gmail, Drive, ChatGPT, plus a Development section

## Project structure

```
tab/
├── manifest.json   # Extension config (Manifest V3)
├── index.html      # New tab UI
├── style.css       # Styles
└── script.js       # Clock, search, goal, and focus timer
```

## Install (developer mode)

1. Open `brave://extensions` (or `chrome://extensions` / `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder (`tab`).

Open a new tab to use it.

## Customize

- **Links** — edit the Quick Access and Development cards in `index.html`.
- **Focus length** — change `FOCUS_DURATION` in `script.js` (seconds).
- **Name / description** — update `manifest.json`.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `/` | Focus search |
| `Enter` | Submit search or save goal (in modal) |
| `Esc` | Close goal modal or stop focus session |

## Notes

- Goal data is stored locally under the key `newTabGoal`.
- No build step or dependencies — plain HTML, CSS, and JavaScript.
