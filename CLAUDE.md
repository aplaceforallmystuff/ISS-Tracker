# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ISS Mission Control is a real-time ISS tracker deployed at https://iss.jimchristian.net. Svelte 5 frontend with a Node.js backend that computes ISS position from TLE data using satellite.js SGP4 propagation.

## Running the App

### Frontend (Svelte + Vite)
```bash
cd frontend
npm install
npm run dev       # http://localhost:5173
npm run build     # Production build
```

### Backend (Node.js + Fastify)
```bash
cd backend
npm install
npm run dev       # http://localhost:3848 (--watch mode)
npm test          # 27 tests via vitest
```

### Environment
Frontend expects `VITE_API_URL` and `VITE_WS_URL` in `frontend/.env` (see `.env.example`).

## Architecture

### Directory Structure
```
backend/           Node.js API + WebSocket server (Docker)
  src/index.js     Fastify server with REST routes + WS broadcast
  src/services/    TLE fetcher, position computation, pass predictions, crew, region lookup
  src/tests/       vitest tests
frontend/          Svelte 5 SPA (Vite)
  src/App.svelte   Root component
  src/lib/components/  Map, TelemetryCard, ActionPills, panels, PipStream, etc.
  src/lib/stores/      Svelte stores (iss, crew, location, ui, stream)
  src/lib/services/    WebSocket client, REST API client, geocoding
  src/lib/utils/       Formatting, keyboard shortcuts, draggable action
worker/            Cloudflare Worker (edge cache proxy, not yet deployed)
infra/nginx/       VPS nginx site config
```

### Data Flow
1. Backend fetches TLE from CelesTrak every 6 hours
2. satellite.js SGP4 computes ISS position every second
3. WebSocket pushes position to all connected clients every 2 seconds
4. Frontend falls back to REST polling if WebSocket fails
5. Pass predictions computed on VPS via SGP4 propagation

### Key APIs
- **CelesTrak** — TLE orbital data (fetched server-side)
- **open-notify.org** — ISS crew roster
- **Nominatim** — Forward geocoding for location search (client-side)

### Infrastructure
- **Frontend:** nginx on IONOS VPS at `/var/www/iss.jimchristian.net/`
- **Backend:** Docker container on port 3848, nginx reverse proxy at `/api/` and `/ws`
- **DNS:** Cloudflare (jimchristian.net zone), A record for `iss` subdomain
- **SSL:** Let's Encrypt wildcard cert (`*.jimchristian.net`)
- **Deploy:** `./deploy.sh` (frontend), `./deploy-backend.sh` (backend)

## Code Patterns

- Svelte 5 with `$store` syntax for reactive state
- Glassmorphic design system via CSS custom properties (dark/light themes)
- All UI floats over full-screen Leaflet map — no traditional app chrome
- WebSocket with exponential backoff reconnection (max 10 attempts, then REST fallback)
- Visibility API disconnects WebSocket when tab is hidden
