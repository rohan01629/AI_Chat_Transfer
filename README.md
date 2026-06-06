# AI Conversation Switcher

Chrome extension to extract, save, and continue AI conversations across **ChatGPT**, **Gemini**, and **Claude** — fully offline (no backend).

## Features

- Extract full conversations from supported AI sites
- Save locally in IndexedDB
- Detect usage limits and switch platforms
- One-click continue on another AI (manual send)
- Floating draggable sidebar
- Conversation history with search, filter, delete, export
- Auto-save on new messages and tab close
- Export as TXT, Markdown, or JSON

## Tech Stack

Plasmo, React, TypeScript, Manifest V3, TailwindCSS, Zustand, IndexedDB, Vitest

## Installation

```bash
npm install
npm run build
```

Load unpacked extension from `build/chrome-mv3-prod` in `chrome://extensions`.

For day-to-day UI work you can use `npm run dev` and load `build/chrome-mv3-dev`, but **test ChatGPT extraction with the production build**. The dev bundle tries to connect to `ws://localhost:1815` for hot reload; ChatGPT’s Content Security Policy blocks that WebSocket (harmless console noise, but use prod when validating Extract).

Production build:

```bash
npm run build
```

Load from `build/chrome-mv3-prod`, then reload the extension after each build.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Development with HMR |
| `npm run build` | Production build |
| `npm test` | Run Vitest tests |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |

## Testing

```bash
npm test
```

Tests cover storage, formatting, limit detection, provider registry, and continue-flow payloads.

## Adding a Provider

1. Create `src/providers/<name>/index.ts` implementing `AIProvider`
2. Register in `src/providers/index.ts`

## Privacy

All data stays in your browser. No cloud, analytics, or tracking.
