# Nana’s Recipes

A Slovenian cookbook for finding a family recipe by ingredient, saving favourites and reopening the collection without a network connection.

<img src="docs/cookbook.png" alt="Cookbook search, filters and recipe photographs in Chromium" width="510">

## How it works

```mermaid
flowchart LR
  JSON[Recipe collection] --> Vite[Vite and TypeScript]
  Vite --> Pages[Static recipe pages]
  Pages --> Browser
  Browser <--> Worker[Service worker and Cache Storage]
  Browser --> Preferences[Local preferences]
  Browser --> Auth[Supabase Auth]
  Auth --> Gallery[Photo metadata and storage]
```

The build generates clean recipe URLs, social metadata and a versioned offline cache. Vite excludes transcription review notes from the client bundle. The service worker prefers the network for navigation and can reuse a cached recipe when the network fails or its server returns a 5xx response.

## Run and verify

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run dev
# Stop the development server before checking the production build.
npm run build
node --test tests/*.test.mjs
npm audit --audit-level=high
npm run preview
```

For photo management, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in an untracked local environment file before building. Both values are browser-visible. Never provide a service-role key. An existing backend must supply the photo permission RPC, recipe_photos table and nana-photos bucket.

## Deploy and recover

Publish `dist/` over HTTPS with clean URLs and revalidation for `/sw.js` as configured in vercel.json. Visit online first and wait for the worker to take control. Disconnect, reload the index and reopen a recipe. Reconnect before changing photos. To roll back, restore a complete previous build and revisit online so the browser can install the matching worker.

## Privacy and limits

Treat the bundled recipes and public photo URLs as public. Browser storage can be evicted and is unsuitable for confidential content. The client alone cannot establish household isolation. This checkout lacks the backend policies and migrations needed to verify it. Photo updates require connectivity.

Next steps include testing separate accounts on a disposable backend and verifying interrupted photo uploads and recovery. No license file is present in this checkout.
