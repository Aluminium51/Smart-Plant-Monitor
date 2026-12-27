---
name: Smart Plant Bio-Dome
description: Modern spatial sci-fi React + Vite + 3D WebGL dashboard for ESP32 soil moisture and light telemetry
colors:
  obsidian-space: "#060a10"
  obsidian-panel: "#0d1520"
  daylight-mist: "#edf2f7"
  porcelain-surface: "#ffffff"
  starlight-ink: "#edf4fb"
  slate-secondary: "#98aec4"
  biolum-emerald: "#34d399"
  hydro-cyan: "#38bdf8"
  solar-gold: "#fbbf24"
  signal-coral: "#fb7185"
typography:
  display:
    fontFamily: "Sora, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
  panel-title:
    fontFamily: "Sora, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  telemetry-mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: "tnum"
rounded:
  panel: "16px"
  control: "12px"
  chip: "8px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "12px"
  md: "16px"
  lg: "20px"
components:
  button-primary:
    backgroundColor: "{colors.biolum-emerald}"
    textColor: "{colors.obsidian-space}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  hud-panel:
    backgroundColor: "{colors.obsidian-panel}"
    textColor: "{colors.starlight-ink}"
    rounded: "{rounded.panel}"
    padding: "20px"
  nav-tab-active:
    backgroundColor: "{colors.obsidian-panel}"
    textColor: "{colors.starlight-ink}"
    rounded: "{rounded.chip}"
    padding: "6px 14px"
---

# Design System: Smart Plant Bio-Dome

## Overview

**Creative North Star: "Orbital Bio-Dome"**

The Smart Plant Bio-Dome pairs a living, interactive 3D WebGL botanical terrarium with clean spatial sci-fi telemetry built for real daily plant care. Running as a React + TypeScript + Vite web application on your local computer or Vercel, it sheds ESP32 Flash limits so physical sensor signals come alive: foliage droop and soil sheen mirror live dual-probe moisture (`GPIO 34` & `GPIO 35`), a 3D orbital sun and volumetric light beam track live `BH1750` Lux, and 60 fps instanced raindrops shower the habitat whenever hydration spikes or the user triggers Rain.

Dark-first frosted obsidian panels (`#060a10` atmospheric ground with subtle specular top hairlines) keep focus squarely on the illuminated 3D plant without noisy neon cyberpunk clutter, while a single click switches to a clean Daylight Porcelain light mode (`#edf2f7`).

**Key Characteristics:**
- **Living 3D Centerpiece:** Procedural 3D botanical plant, clickable physical `v1.2`/`v2.0` soil probes, dynamic orbital sun, and instanced rain + soil splash ripples.
- **Restrained Spatial Glass:** Frosted translucent HUD surfaces (`backdrop-filter: blur(18px)`) anchored by `1px` hairline borders and subtle top-edge specular highlights.
- **Channel-Strict Functional Color:** Emerald exclusively represents `v1.2`, Hydro Cyan represents `v2.0` & rain, Solar Gold represents Lux & sunbeams, and Signal Coral activates solely for dry alerts or faults.
- **Practical Daily Ergonomics:** Three focused views (`Habitat`, `Analytics`, `Calibrate`), CSV telemetry export, and instant switching between Local Vite Proxy, Direct ESP32/Tunnel URL, and Interactive Sandbox Mode.

## Colors

A dark-first atmospheric palette paired with a crisp Daylight Porcelain alternate theme, maintaining >= 4.5:1 text readability in both themes.

### Primary
- **Obsidian Space & Panel** (`#060a10` / `rgba(13, 21, 32, 0.72)` dark; `#edf2f7` / `rgba(255, 255, 255, 0.78)` light): Atmospheric canvas and frosted HUD surfaces, gently tinted at the top horizon by live BH1750 Lux.

### Secondary (Sensor & Environmental Channels)
- **Bioluminescent Emerald** (`#34d399` dark / `#059669` light): Capacitive Soil Moisture `v1.2` (`GPIO 34`), healthy canopy status, and primary action button in dark mode.
- **Hydro Cyan** (`#38bdf8` dark / `#0284c7` light): Capacitive Soil Moisture `v2.0` (`GPIO 35`), rain droplets, water ripples, orbital ring accents, and keyboard focus rings.
- **Solar Gold** (`#fbbf24` dark / `#b45309` light): BH1750 ambient light telemetry, 3D sun orb, volumetric rays, and Lux history trace.
- **Signal Coral** (`#fb7185` dark / `#e11d48` light): Dry-moisture threshold alerts, coral planter status collar, offline sensor warnings, and armed reset confirmation.

### Neutral
- **Starlight Ink & Slate Secondary** (`#edf4fb` / `#98aec4` dark; `#0f172a` / `#43556b` light): High-contrast primary and supporting copy.
- **Hairline Borders** (`rgba(148, 196, 224, 0.14)` dark / `rgba(15, 23, 42, 0.1)` light): Structural boundaries without heavy drop shadows.

### Named Rules
**The Live-Signal Rule.** Glow, emission, and saturated color belong strictly to physical sensor states (the planter status collar, 3D probe LEDs, sun corona, rain droplets, and active alerts)—never to decorative chrome around static containers.

## Typography

**Display & Primary Metrics:** `Sora` (500–700) gives crisp geometric futuristic clarity without gamer-font illegibility.
**UI Body & Controls:** `Inter` (400–600) keeps navigation, alerts, and calibration controls effortless to scan.
**Telemetry & Hardware Metadata:** `JetBrains Mono` (400–600) with `tabular-nums` prevents horizontal jitter on live 2-second updates for Raw ADC, Lux, RSSI, uptime, and chart ticks.

### Hierarchy
- **Primary Telemetry Metric** (`Sora`, `600`, `1.875rem` / `30px`, line-height `1.1`, tracking `-0.025em`, `tnum`): Lux readout and key stats.
- **Probe Gauge Value** (`Sora`, `600`, `1.25rem` / `20px`, `tnum`): Side-by-side `v1.2` and `v2.0` moisture readouts.
- **Panel Heading** (`Sora`, `600`, `0.875rem–1rem`, tracking `-0.015em`): Direct section titles with zero eyebrow kickers above them.
- **Body & Controls** (`Inter`, `400–600`, `0.75rem–0.875rem`): Buttons, tabs, labels, and recovery guidance.
- **Hardware & Axis Labels** (`JetBrains Mono`, `500`, `0.6875rem–0.75rem`, `tnum`): `GPIO 34`, `GPIO 35`, `I2C 0x23`, Raw ADC, RSSI, and chart axes.

## Layout

- **Max container width:** `1380px` centered (`896px` focused container on `Calibrate`).
- **Habitat Split (`>= 1024px`):** Asymmetric 2-column spatial cockpit (`1.42fr` hero 3D Bio-Dome stage at `612px` tall alongside `1fr` precision telemetry rail).
- **Mobile & Tablet (`< 1024px`):** 3D Bio-Dome stage leads at `450px–540px` tall with thumb-reachable bottom floating Rain / Camera / Sandbox dock, followed cleanly by Moisture Probes, Ambient Light, and Live Trend.

## Elevation & Depth

**Frosted Spatial Glass with Specular Top Edge.**

Panels sit above the atmospheric gradient via `backdrop-filter: blur(18px)`, a single `1px solid` perimeter hairline, and a crisp `inset 0 1px 0` top specular line. No neon outer box-shadow halos or stacked nested cards.

## Shapes

- **HUD Panels & Modals:** `16px` radius (`rounded-2xl`).
- **Inputs, Buttons & Probe Tiles:** `12px` radius (`rounded-xl`).
- **Segmented Tab Indicator & Preset Chips:** `8px` radius (`rounded-lg`).
- **Live Status Badges & Daylight Ruler:** `999px` pill radius.

## Components

- **Interactive 3D Bio-Dome (`BioDomeScene`):** Orbitable React Three Fiber terrarium containing the procedural 9-stem `SmartPlantModel`, clickable `v1.2`/`v2.0` 3D probes, Lux-driven `SunEnvironment`, and 60 fps instanced `RainSystem` with graceful SVG fallback.
- **Floating Stage HUD (`HabitatStageHud`):** Corner vitality/atmosphere pill + bottom dock (`Overview | Probes | Canopy`, `Rain`, `Orbit Spin`, and `Simulate` slider popover).
- **Dual-Probe Moisture Panel (`TelemetryRail`):** Interactive radial SVG arc gauges synced bidirectionally with the 3D probes + unified drift strip.
- **Rolling Analytics Console (`AnalyticsView`):** Multi-series Recharts `ComposedChart` with shaded alert band, toggleable Lux axis, Pause/Resume, Clear, and CSV export.
- **Bench Calibration Workbench (`CalibrateView`):** Live 2s Raw ADC strip, one-tap `Capture Dry (0%)` / `Capture Wet (100%)` buttons, manual `0–4095` inputs, synced alert threshold slider, and two-step inline `Reset Defaults`.

## Do's and Don'ts

### Do:
- **Do** keep every 3D animation (`useFrame`) zero-allocation and smooth via `THREE.MathUtils.lerp` targeting 60 fps.
- **Do** map `v1.2` strictly to Emerald (`#34d399` / `#059669`), `v2.0` strictly to Hydro Cyan (`#38bdf8` / `#0284c7`), and Lux strictly to Solar Gold (`#fbbf24` / `#b45309`).
- **Do** maintain full `1px` semantic borders and soft tints for alerts and honest recovery actions (including Mixed-Content guidance on HTTPS deployments).

### Don't:
- **Don't** add neon box-shadow glow halos, CRT scanlines, or cluttered cyberpunk HUD frames over the 3D viewport.
- **Don't** place eyebrow/kicker labels above headings or one-sided `border-left` stripes on panels or alerts.
- **Don't** remove WebGL error-boundary fallbacks or `prefers-reduced-motion` safeguards.
