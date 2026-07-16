# Realtime Tracker

A simple real-time location tracking app built with Express, Socket.IO, EJS, and Leaflet.

## Setup

```bash
npm install
```

## Run

```bash
npm start
```

For development with auto-reload:

```bash
npm run dev
```

## How it works

- The browser watches the user's geolocation continuously.
- Each location update is emitted through Socket.IO.
- Connected clients render markers on a Leaflet map and remove them when users disconnect.