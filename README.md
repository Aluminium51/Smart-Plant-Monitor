# Smart Plant Bio-Dome Dashboard (ESP32 + React + Vite + 3D)

A complete IoT plant monitoring system pairing an **ESP32 DevKit V1** (PlatformIO / Arduino REST backend) with a modern spatial sci-fi **React + TypeScript + Vite + Three.js** 3D Bio-Dome dashboard in [`dashboard/`](dashboard/) that runs locally on your PC or deploys directly to **Vercel**.

- **Interactive 3D Orbital Bio-Dome:** Orbitable procedural 3D plant, live soil wetness & clickable physical `v1.2`/`v2.0` probes, dynamic BH1750 orbital sun & volumetric light beams, and 60 fps instanced rain/watering particles.
- **Hardware Sensors:** **BH1750FVI** ambient light (`GPIO 21/22`, I2C `0x23`), **Capacitive Soil Moisture v1.2** (`GPIO 34`), and **v2.0** (`GPIO 35`) with 15-sample trimmed-mean ADC filtering and NVS calibration persistence.
- **Standalone Fallback:** Direct `http://<ESP32_IP>/` still serves the lightweight offline dashboard from ESP32 Flash (`PROGMEM`) when your PC server is off.

---

## Project Structure

```text
Smart Plant Web Dashboard/
├── platformio.ini                       # PlatformIO build config & ESP32 library dependencies
├── PRODUCT.md                           # Product truth & architecture constraints
├── DESIGN.md                            # Orbital Bio-Dome design system & tokens
├── include/
│   ├── config.h                         # Pinout, 15-sample ADC filter params & default calibration
│   ├── secrets.h.example                # Wi-Fi credentials template (copy to include/secrets.h)
│   └── web_ui.h                         # Lightweight offline fallback UI in ESP32 PROGMEM
├── src/
│   ├── main.cpp                         # Wi-Fi, mDNS, AsyncWebServer REST API + CORS, 5s Serial log
│   ├── sensors.h / sensors.cpp          # 15-sample trimmed-mean ADC filter & resilient BH1750 driver
│   └── storage.h / storage.cpp          # NVS (Preferences) persistence & validation
├── dashboard/                           # React + TypeScript + Vite + Three.js 3D Web Dashboard
│   ├── package.json
│   ├── vite.config.ts                   # LAN host + /api proxy to ESP32 (VITE_ESP32_URL)
│   ├── vercel.json                      # SPA routing for Vercel deployment
│   ├── .env.example                     # Copy to .env.local to override default ESP32 IP
│   └── src/
│       ├── components/scene/            # BioDomeScene, SmartPlantModel, SunEnvironment, RainSystem
│       ├── components/                  # TopBar, HabitatStageHud, TelemetryRail, AnalyticsView, SystemHealthView, CalibrateView, ConnectionModal
│       ├── hooks/usePlantTelemetry.ts   # Live polling, RTT latency, auto-rain & interactive Sandbox engine
│       ├── utils/sensorHealth.ts        # Plain-English Wi-Fi, ESP32 MCU & per-sensor diagnostic rules
│       └── services/esp32Api.ts         # Proxy & Direct/Tunnel REST client
└── docs/
    ├── wiring_guide.md                  # Step-by-step wiring guide (Green Expansion Board + breadboard)
    ├── breadboard_expansion_diagram.svg # Primary diagram: 30-pin ESP32 Green Base + Breadboard
    ├── breadboard_diagram.svg           # Alternative: ESP32 directly on breadboard
    └── breadboard_moisture_only.svg     # Minimal 4-jumper bench test
```

---

## Quick Start: Run the 3D React Dashboard Locally

### 1. Update ESP32 Firmware (adds CORS headers)
```powershell
cd "d:\esp32_projects\Smart Plant Web Dashboard"
pio run -t upload
```
Check Serial Monitor (`pio device monitor -b 115200`) to confirm your ESP32 IP (e.g., `192.168.1.175`).

### 2. Install & Launch React + Vite Server on Your PC (pnpm)
```powershell
cd "d:\esp32_projects\Smart Plant Web Dashboard\dashboard"
pnpm install
pnpm dev
```
- Open **`http://localhost:5173`** on your computer — Vite automatically proxies `/api/data` and `/api/calibrate` directly to `http://192.168.1.175` (if your ESP32 has a different IP, copy `.env.example` to `.env.local` and set `VITE_ESP32_URL=http://192.168.x.x`).
- Open **`http://<YOUR_PC_LAN_IP>:5173`** on your phone (printed by Vite as `Network: http://...`) to control the 3D Bio-Dome from your phone on the same Wi-Fi!

---

## Deploy to Vercel

1. Push this repository to GitHub and import it in **Vercel**.
2. Set **Root Directory** to `dashboard` (Framework Preset: **Vite**).
3. Deploy! On Vercel (`https://...`), the dashboard automatically boots in **Interactive Sandbox Mode** so anyone can orbit the 3D plant, test rain/watering, sweep sunlight Lux, and try presets right away.
4. *(Optional live remote access from Vercel)* Run a free Cloudflare Tunnel on your home PC:
   ```powershell
   cloudflared tunnel --url http://192.168.1.175
   ```
   Then click the top-right **Connection Pill** in your Vercel dashboard → **Direct ESP32 IP or HTTPS Tunnel** → paste the `https://...trycloudflare.com` URL and click **Connect**.

---

## REST API Reference (ESP32)

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/` | `GET` | Serves the standalone offline fallback dashboard from `PROGMEM`. |
| `/api/data` | `GET`, `OPTIONS` | Returns JSON `{ lux, bh1750_ok, v1_2, v2_0, alert_threshold, rssi, uptime_s, system }` (including ESP32 IP, SSID, heap RAM, CPU MHz, reset reason & I2C pull-up status) with CORS headers. |
| `/api/calibrate` | `POST`, `OPTIONS` | Persists Dry/Wet calibration bounds (`0–4095`, `dry != wet`) and `alert_threshold` (`0–100%`) to ESP32 NVS. Supports partial updates or `{"reset": true}`. |

---

## Hardware Wiring Summary
Follow [`docs/wiring_guide.md`](docs/wiring_guide.md) and [`docs/breadboard_expansion_diagram.svg`](docs/breadboard_expansion_diagram.svg):
- **BH1750FVI (Red Dome):** `1.VCC (Red) · 2.SCL (Brown) · 3.DAT (White) · 4.GND (Black)` — leave `5.ADDR` (Yellow) unconnected & taped (`0x23`).
- **Moisture v1.2 & v2.0:** `GND · VCC · AOUT` (`v1.2 → GPIO 34`, `v2.0 → GPIO 35`), powered strictly from `3.3V`.
