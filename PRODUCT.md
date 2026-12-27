# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React 18 + TypeScript + Vite 6 + Three.js (`@react-three/fiber` / `@react-three/drei`) + Tailwind CSS + Recharts + Framer Motion in `dashboard/`, paired with the ESP32 DevKit V1 PlatformIO Arduino REST API (`src/main.cpp`).

## Users

Hardware makers and indoor plant growers monitoring a live ESP32 sensor rig (`BH1750FVI` I2C light sensor + Capacitive Soil Moisture `v1.2` on `GPIO 34` and `v2.0` on `GPIO 35`) from a desktop browser or phone over local Wi-Fi, and sharing or testing the interface remotely on Vercel.

## Product Purpose

Turn raw ESP32 moisture and light telemetry into a living, interactive **Orbital Bio-Dome** web dashboard without ESP32 Flash memory constraints. At a glance, users see plant vitality, moisture balance, and light atmosphere reflected in a real-time 3D botanical terrarium while retaining practical daily tools to inspect probe drift, track trends, export readings, and calibrate Dry/Wet ADC endpoints straight to ESP32 NVS.

## Positioning

Unlike static card-grid IoT dashboards, the live 3D Bio-Dome directly visualizes real physical hardware states — leaf droop and vibrancy respond to dual capacitive moisture probes, 3D sun position and volumetric rays respond logarithmically to BH1750 Lux, and instanced rain/watering particles respond to hydration spikes or interactive controls — while working seamlessly both on a local PC LAN server and deployed to Vercel.

## Operating Context

- **Local PC Server (`pnpm dev` / `pnpm preview`):** Vite proxies `/api/*` directly to the ESP32 (`http://192.168.1.175` by default) over home Wi-Fi with zero CORS/Mixed-Content friction, reachable from both the PC and phones on the same LAN.
- **Direct ESP32 / HTTPS Tunnel:** Connects directly to a user-entered ESP32 LAN IP (via ESP32 CORS headers) or an HTTPS tunnel URL (e.g., Cloudflare Tunnel) from Vercel.
- **Vercel / Offline Interactive Sandbox:** Launches smoothly in simulated mode with live moisture/lux sliders and realistic presets (`Lush Daylight`, `Your Dry Bench`, `Night Canopy`, `Rain Shower`, `BH1750 Offline`).
- **ESP32 Fallback:** Direct `http://192.168.1.175/` continues serving the embedded `PROGMEM` UI when the PC server is offline.

## Capabilities and Constraints

- **Hardware Contracts (Unchanged):**
  - `GET /api/data` -> `{ lux, bh1750_ok, v1_2: { raw, percent, dry, wet }, v2_0: { raw, percent, dry, wet }, alert_threshold, rssi, uptime_s }`
  - `POST /api/calibrate` -> supports nested `{ v1_2, v2_0, alert_threshold }`, partial updates, or `{ reset: true }`; persisted to ESP32 NVS (`0..4095`, `dry != wet`, `0..100%`).
- **Performance & Resilience:** 60 fps WebGL scene with instanced particles, graceful SVG fallback when WebGL is unavailable, `prefers-reduced-motion` support, non-overlapping 2 s polling with `AbortController` timeouts, and clear Mixed-Content recovery messaging.

## Brand Commitments

- **Aesthetic Direction:** Modern, clean, subtly sci-fi spatial interface ("Orbital Bio-Dome") — dark-first frosted obsidian with a crisp Daylight light mode toggle; practical and calm rather than noisy neon cyberpunk.
- **Interactive Core:** Orbitable 3D plant & smart planter with miniature `v1.2`/`v2.0` soil probes, dynamic 3D sun & lighting, and interactive 3D rain/watering effects.

## Product Principles

1. **Living Visual First, Zero Fluff:** Every 3D visual element (plant droop, soil sheen, sun arc, rain shower, pot status ring) maps faithfully to real sensor values or user-triggered previews.
2. **Practical Daily Utility:** Dual-probe drift diagnostics, interactive charts with CSV export, and one-click Dry/Wet NVS calibration stay effortlessly accessible.
3. **Zero-Friction Local & Vercel Workflow:** Works instantly on local LAN via Vite proxy and immediately on Vercel via Sandbox Mode + optional HTTPS tunnel.
4. **Honest Degraded States:** Offline BH1750, dry soil thresholds, and unreachable ESP32 links surface clear problem + recovery guidance without breaking the 3D habitat.
