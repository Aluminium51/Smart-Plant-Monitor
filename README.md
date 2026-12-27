# Smart Plant Bio-Dome Dashboard (ESP32 + React + Vite + 3D)

A complete IoT plant monitoring system pairing an **ESP32 DevKit V1** (PlatformIO / Arduino REST + **Supabase Cloud Sync** backend) with a modern spatial sci-fi **React + TypeScript + Vite + Three.js** 3D Bio-Dome dashboard in [`dashboard/`](dashboard/) that runs locally on your PC or streams live worldwide on **Vercel** from any phone or computer.

- **Interactive 3D Orbital Bio-Dome:** Orbitable procedural 3D plant, live soil wetness & clickable physical `v1.2`/`v2.0` probes, dynamic BH1750 orbital sun & volumetric light beams, and 60 fps instanced rain/watering particles.
- **Supabase Cloud Sync & Multi-Day History:** ESP32 pushes live telemetry every 5s via one atomic RPC (`esp32_sync`) to Supabase Postgres, broadcasting over **Supabase Realtime** to Vercel & phones with **Live / 1H / 24H / 7D** charts, honest offline detection, and remote calibration sync back to ESP32 NVS.
- **Hardware Sensors:** **BH1750FVI** ambient light (`GPIO 21/22`, I2C `0x23`), **Capacitive Soil Moisture v1.2** (`GPIO 34`), and **v2.0** (`GPIO 35`) with 15-sample trimmed-mean ADC filtering and NVS calibration persistence.
- **Standalone Fallback:** Direct `http://<ESP32_IP>/` still serves the lightweight offline dashboard from ESP32 Flash (`PROGMEM`) when your PC server or internet is off.

---

## Project Structure

```text
Smart Plant Web Dashboard/
├── platformio.ini                       # PlatformIO build config & ESP32 library dependencies
├── PRODUCT.md                           # Product truth & architecture constraints
├── DESIGN.md                            # Orbital Bio-Dome design system & tokens
├── supabase/
│   └── schema.sql                       # Supabase tables, RLS, Realtime & atomic RPCs (esp32_sync, calibration, history)
├── include/
│   ├── config.h                         # Pinout, 15-sample ADC filter, cloud sync timing & default calibration
│   ├── secrets.h.example                # Wi-Fi + optional Supabase credentials template (copy to include/secrets.h)
│   └── web_ui.h                         # Lightweight offline fallback UI in ESP32 PROGMEM
├── src/
│   ├── main.cpp                         # Wi-Fi, mDNS, AsyncWebServer REST API + CORS, cloud sync wiring
│   ├── cloud_sync.h / cloud_sync.cpp    # Dedicated FreeRTOS background HTTPS task calling Supabase esp32_sync
│   ├── sensors.h / sensors.cpp          # 15-sample trimmed-mean ADC filter & resilient BH1750 driver
│   └── storage.h / storage.cpp          # NVS (Preferences) persistence & validation
├── dashboard/                           # React + TypeScript + Vite + Three.js 3D Web Dashboard
│   ├── package.json
│   ├── vite.config.ts                   # LAN host + /api proxy to ESP32 (VITE_ESP32_URL)
│   ├── vercel.json                      # SPA routing for Vercel deployment
│   ├── .env.example                     # Copy to .env.local for ESP32 LAN IP & optional Supabase credentials
│   └── src/
│       ├── components/scene/            # BioDomeScene, SmartPlantModel, SunEnvironment, RainSystem
│       ├── components/                  # TopBar, HabitatStageHud, TelemetryRail, AnalyticsView, SystemHealthView, CalibrateView, ConnectionModal
│       ├── hooks/usePlantTelemetry.ts   # Cloud Realtime, staleness detection, LAN polling & interactive Sandbox engine
│       ├── utils/sensorHealth.ts        # Plain-English Wi-Fi, Cloud, ESP32 MCU & per-sensor diagnostic rules
│       └── services/                    # supabaseApi.ts (Cloud Realtime/RPC) & esp32Api.ts (Proxy/Direct REST)
└── docs/
    ├── wiring_guide.md                  # Step-by-step wiring guide (Green Expansion Board + breadboard)
    ├── breadboard_expansion_diagram.svg # Primary diagram: 30-pin ESP32 Green Base + Breadboard
    ├── breadboard_diagram.svg           # Alternative: ESP32 directly on breadboard
    └── breadboard_moisture_only.svg     # Minimal 4-jumper bench test
```

---

## Live Anywhere: Supabase Cloud + Vercel Setup

Use **Supabase (Free Tier)** so your ESP32 streams real-time readings to **Vercel** and every phone/tablet/laptop on any Wi-Fi or 4G/5G network—without keeping your laptop running.

### 1. Create Supabase Database & RPCs
1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor → New Query**, paste [`supabase/schema.sql`](supabase/schema.sql).
3. At the bottom of the script, replace `'CHANGE_ME_DEVICE_SECRET'` with your own random secret string (and optionally set a 4–6 digit `cal_pin` string instead of `NULL` if you want remote web calibration PIN-protected).
4. Click **Run**.
5. Go to **Project Settings → API** and copy your **Project URL** and **`anon` `public` key**.

### 2. Add Credentials to ESP32 Firmware (`include/secrets.h`) & Flash
Add these lines to your local `include/secrets.h` (gitignored, never pushed to GitHub):
```cpp
#define SUPABASE_URL           "https://YOUR-PROJECT-REF.supabase.co"
#define SUPABASE_ANON_KEY      "YOUR_SUPABASE_ANON_PUBLIC_KEY"
#define SUPABASE_DEVICE_ID     "plant-01"
#define SUPABASE_DEVICE_SECRET "THE_SECRET_YOU_SET_IN_SCHEMA_SQL"
```
Then flash the ESP32 and check Serial Monitor (`115200` baud) for `[CLOUD] Connected to Supabase! device_id=plant-01`:
```powershell
pio run -t upload
pio device monitor -b 115200
```

### 3. Deploy / Connect Vercel
1. In **Vercel → Project Settings → General**, set **Root Directory** to `dashboard` (Framework Preset: **Vite**).
2. In **Vercel → Project Settings → Environment Variables**, add:
   - `VITE_SUPABASE_URL` = `https://YOUR-PROJECT-REF.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `YOUR_SUPABASE_ANON_PUBLIC_KEY`
   - `VITE_DEVICE_ID` = `plant-01`
3. **Redeploy** in Vercel! Every phone and browser opening your Vercel URL now connects directly to **Live · Cloud (Supabase Realtime)** with **Live / 1H / 24H / 7D** charts and remote calibration synced back to ESP32 NVS.

> By default, new visits start in **`Live · Direct`** mode and display a plain-English connection error with a one-click **`Try Sandbox Mode`** button whenever no ESP32 is reachable. Switch to **Supabase Cloud** inside **Data Source & Connection** once your Supabase keys are configured.

---

## Quick Start: Local LAN Only (No Cloud Needed)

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
