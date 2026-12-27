# Smart Plant Monitor — Complete Hardware Wiring Guide

This guide covers wiring the **Smart Plant Web Dashboard** with **zero ESP32 ADC2/Wi-Fi conflicts**, verified directly on your physical hardware (**30-pin ESP32 DevKit V1 + Green Base Expansion Board + 830-Point Breadboard**).

### Visual Diagrams in `docs/`
- **Primary (Green Expansion Board + Breadboard):** [`breadboard_expansion_diagram.svg`](breadboard_expansion_diagram.svg)
- **Alternative (ESP32 directly on breadboard, Rows `a–i`):** [`breadboard_diagram.svg`](breadboard_diagram.svg)
- **Minimal Bench Test (Moisture Sensors Only, 4 Jumpers):** [`breadboard_moisture_only.svg`](breadboard_moisture_only.svg)

---

## 1. Bill of Materials & Verified Module Pin Orders

> **CRITICAL — Verify Pin 1 & Silkscreen Orientation Before Plugging In:**
> - **BH1750FVI (Red Round Dome PCB, 5-Pin JST `J1`):**
>   - Look closely at the `1 VCC` silkscreen next to the white connector—**Pin 1 (`VCC`) is on the RIGHT side** when reading the back of the PCB!
>   - Verified wire mapping (Pin 1 → Pin 5): **`1. VCC (Red)` · `2. SCL (Brown)` · `3. DAT/SDA (White)` · `4. GND (Black)` · `5. ADDR (Yellow — DO NOT CONNECT)`**
>   - **Leave `ADDR` completely disconnected (floating)** and tape/insulate its loose tip! The BH1750 defaults to **`0x23`** automatically, and grounding `ADDR` on this dome variant pulled `SDA` LOW (`0`) and locked up the I2C bus.
> - **Capacitive Soil Moisture v1.2 & v2.0:**
>   - Left-to-right silkscreen on probe PCB: **`GND · VCC · AOUT`**

| Qty | Component | Key Specifications |
| :-: | :--- | :--- |
| 1 | **ESP32 DevKit V1 (30-Pin)** | ESP-WROOM-32, 3.3 V logic, programmed via USB |
| 1 | **ESP32 30-Pin Base Expansion Board (Green)** | Female 30-pin socket + screw terminals / female headers + `3.3V / 5V` jumper |
| 1 | **830-Point Solderless Breadboard** | Uses only the unbroken left half (`Cols 1–25`) for the primary setup |
| 1 | **BH1750FVI Light Sensor (Dome)** | Pin order `1.VCC · 2.SCL · 3.DAT · 4.GND · 5.ADDR (leave unconnected)` → I2C `0x23`, 3.3 V |
| 1 | **Capacitive Soil Moisture Sensor v1.2** | Pin order `GND · VCC · AOUT` (3.3 V, analog output to `GPIO 34`) |
| 1 | **Capacitive Soil Moisture Sensor v2.0** | Pin order `GND · VCC · AOUT` (3.3 V, analog output to `GPIO 35`) |
| 6+ | **Male-to-Male (M-M) Jumper Wires** | Connects Green Expansion Board ↔ Breadboard (plus extending female JST leads if needed) |
| 6 | **Short U-Shape Solid-Core Wires** | Clean vertical hops from `Row j` to the bottom `+3.3V` and `GND` rails |

---

## 2. Electrical Safety & Things to Watch Out For (Lessons Learned on the Bench)

1. **Strict 3.3 V Only — Never Use `VIN` / `5V`:**
   - ESP32 GPIOs and ADC inputs are **not 5 V tolerant**.
   - If your Green Base Expansion Board has a **`3.3V / 5V` voltage selector jumper cap**, verify it is set to **`3.3V`**. Always tap the terminal explicitly labeled **`3V3`** (never `VIN` or `5V`).
2. **Do NOT Connect the BH1750 `ADDR` Wire (`Pin 5`, Yellow):**
   - Leave `ADDR` **unconnected (floating)** and wrap its bare pin tip with electrical tape (or remove its extension jumper) so it cannot accidentally touch `3.3V`, `GND`, or `SDA`/`SCL`.
   - The BH1750FVI defaults to I2C address **`0x23`** with `ADDR` floating.
3. **Do NOT Reverse the BH1750 5-Pin Cable Left-to-Right:**
   - On the red dome PCB, **`1 VCC` is on the RIGHT** when looking at the label side (`1=Red, 2=Brown, 3=White, 4=Black, 5=Yellow`).
   - Reversing the order connects `VCC` to `GND` and `GND` to `D22 (SCL)`, pulling both `SDA` and `SCL` to `0` (`[BH1750] ERROR: undefined error`).
4. **Watch Mid-Cable Couplers & Loose Breadboard Contacts:**
   - When extending sensor JST cables with jumper wires, verify each wire color stays matched across the joint—never trust factory cable colors without tracing back to the PCB silkscreen.
   - If a capacitive moisture sensor reads **`0` (`100.0%`)** constantly, check for a loose `VCC`/`GND` jumper or poorly seated pin in `Cols 17–19` / `23–25`.
5. **ESP32 Orientation & Power on the Green Expansion Board:**
   - Match the ESP32's **Micro-USB port** to the **USB / DC-jack end** of the green board and verify `3V3` and `VIN` labels align before seating.
   - Power strictly via the **ESP32 USB port** while flashing/monitoring; do not attach an external DC supply simultaneously unless isolated.
6. **Why `GPIO 34` & `GPIO 35` (ADC1 Only) & Moisture Probe Sealing:**
   - `GPIO 34` (`ADC1_CH6`) and `GPIO 35` (`ADC1_CH7`) are Wi-Fi-safe ADC1 input-only pins (ADC2 conflicts with Wi-Fi).
   - Submerge capacitive moisture probes **only up to the white horizontal line**—keep the top electronics dry. Expect different raw baselines between versions (e.g., dry air `~2530` on v1.2 vs `~3315` on v2.0), which is why you calibrate each sensor independently in the dashboard.

---

## 3. Primary Setup: ESP32 on Green Expansion Board + Breadboard
*(Matches [`breadboard_expansion_diagram.svg`](breadboard_expansion_diagram.svg))*

Everything sits on the **unbroken left half of the breadboard (`Cols 1–25`)** using only the **Bottom `+3.3V` and `GND` rails**—no split-rail or top-rail bridges needed!

### Master Wiring Table (6 M-M Jumpers + 6 U-Shape Wires)

| Step | Wire Type | From | To (Breadboard) | Signal / Purpose |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Red M-M** | Green Board **`3V3`** *(right bottom)* | Bottom `+` rail (`Col 4`) | Energizes `+3.3V` bus |
| **1** | **Black M-M** | Green Board **`GND`** *(right bottom)* | Bottom `-` rail (`Col 5`) | Energizes common `GND` bus |
| **2** | **Red U-shape** | `Col 9, Row j` | Bottom `+` rail (`Col 9`) | BH1750 **`1. VCC`** *(Red dome wire)* |
| **2** | **Yellow/Orange M-M** | Green Board **`D22`** *(right, 2nd from top)* | `Col 10, Row h` | BH1750 **`2. SCL`** *(Brown dome wire)* |
| **2** | **Blue/White M-M** | Green Board **`D21`** *(right, 5th from top)* | `Col 11, Row i` | BH1750 **`3. DAT` / SDA** *(White dome wire)* |
| **2** | **Black U-shape** | `Col 12, Row j` | Bottom `-` rail (`Col 12`) | BH1750 **`4. GND`** *(Black dome wire)* |
| **2** | ***(None — NC)*** | BH1750 **`5. ADDR`** *(Yellow dome wire)* | **Leave disconnected & insulate tip** | Defaults to I2C **`0x23`** |
| **3** | **Black U-shape** | `Col 17, Row j` | Bottom `-` rail (`Col 17`) | Moisture v1.2 **`GND`** |
| **3** | **Red U-shape** | `Col 18, Row j` | Bottom `+` rail (`Col 18`) | Moisture v1.2 **`VCC`** |
| **3** | **Green M-M** | Green Board **`D34`** *(left, 4th from top)* | `Col 19, Row g` | Moisture v1.2 **`AOUT`** (`GPIO 34`) |
| **4** | **Black U-shape** | `Col 23, Row j` | Bottom `-` rail (`Col 23`) | Moisture v2.0 **`GND`** |
| **4** | **Red U-shape** | `Col 24, Row j` | Bottom `+` rail (`Col 24`) | Moisture v2.0 **`VCC`** |
| **4** | **Purple M-M** | Green Board **`D35`** *(left, 5th from top)* | `Col 25, Row g` | Moisture v2.0 **`AOUT`** (`GPIO 35`) |

### Step-by-Step Assembly Sequence

> **Power Off First:** Keep USB disconnected until Step 5 is verified.

1. **Seat ESP32 on Green Base Expansion Board:**
   - Align the ESP32 USB port with the power end of the green board and press evenly into the center female sockets.
   - Confirm any `3.3V / 5V` jumper cap is set to **`3.3V`**.
2. **Wire Power (`2 M-M Jumpers`):**
   - **Red M-M:** Green Board `3V3` → Breadboard Bottom `+` rail (`Col 4`).
   - **Black M-M:** Green Board `GND` → Breadboard Bottom `-` rail (`Col 5`).
3. **Wire BH1750FVI (`Cols 9–12`, Row `f` — Leave `ADDR` Unconnected!):**
   - Add **2 U-shape wires** on `Row j`: `Col 9 → Bot +` (`VCC`) and `Col 12 → Bot -` (`GND`).
   - Connect **2 M-M jumpers** from the green board's right edge (skip `TX0`/`RX0` between `D21` and `D22`!):
     - **`D22`** → `Col 10, Row h` (`SCL`)
     - **`D21`** → `Col 11, Row i` (`DAT` / SDA)
   - Plug the 4 active BH1750 leads into **`Row f`**: **`Col 9 = 1.VCC (Red)`**, **`Col 10 = 2.SCL (Brown)`**, **`Col 11 = 3.DAT (White)`**, **`Col 12 = 4.GND (Black)`**.
   - **Do NOT connect `5.ADDR` (Yellow)**—leave it floating and tape its metal end.
4. **Wire Moisture Sensor v1.2 (`Cols 17–19`, Row `f`):**
   - Add **2 U-shape wires** on `Row j`: `Col 17 → Bot -` (`GND`), `Col 18 → Bot +` (`VCC`).
   - Connect **Green M-M** (`D34 → Col 19, Row g`).
   - Plug v1.2 leads into **`Row f`**: **`Col 17 = GND`**, **`Col 18 = VCC`**, **`Col 19 = AOUT`**.
5. **Wire Moisture Sensor v2.0 (`Cols 23–25`, Row `f`):**
   - Add **2 U-shape wires** on `Row j`: `Col 23 → Bot -` (`GND`), `Col 24 → Bot +` (`VCC`).
   - Connect **Purple M-M** (`D35 → Col 25, Row g`).
   - Plug v2.0 leads into **`Row f`**: **`Col 23 = GND`**, **`Col 24 = VCC`**, **`Col 25 = AOUT`**.

---

## 4. Pre-Power Inspection & Serial Diagnostics Checklist

- [ ] **No `5V` / `VIN` connections:** Nothing is plugged into `VIN`/`5V`, and any green-board voltage cap is on **`3.3V`**.
- [ ] **BH1750 (`Cols 9–12`) verified right-way-round:** `9=VCC (Red/+)`, `10=SCL (Brown/D22)`, `11=DAT (White/D21)`, `12=GND (Black/-)`, and **`ADDR` (Yellow) is NOT connected** (tip taped).
- [ ] **Moisture v1.2 (`Cols 17–19`) & v2.0 (`Cols 23–25`) verified:** `GND (-) · VCC (+) · AOUT (D34 / D35)`.
- [ ] **Flash & verify boot logs (`115200` baud):** Look for these exact healthy boot lines:
  ```text
  [I2C] Pull-up check: SDA(GPIO 21)=1, SCL(GPIO 22)=1 (expect 1, 1)
  [BH1750] Initialized on I2C 0x23 (SDA=21, SCL=22)
  [DATA] Lux: ... lx | v1.2: ~2530 (...) | v2.0: ~3315 (...) | RSSI: ... dBm
  ```

### Quick Troubleshooting Cheat Sheet
| Serial Monitor Symptom | Likely Cause & Fix |
| :--- | :--- |
| `SDA=0, SCL=0` + `ERROR: undefined error` | BH1750 5-pin plug is reversed left-to-right or `VCC` (`Col 9`) is missing `3.3V`. |
| `SDA=0, SCL=1` | `ADDR` wire was grounded (unplug Yellow `ADDR`!) or a wire shorted `DAT` to `GND`. Press `EN` (or unplug USB 5s) after fixing. |
| `SDA=1, SCL=1` + `received NACK` | `SCL` (`D22`) and `DAT` (`D21`) swapped, loose header pin, or BH1750 unplugged. |
| Moisture sensor stuck at `0 (100.0%)` | Loose `VCC`/`GND`/`AOUT` jumper on that sensor—swap `D34`/`D35` to isolate cable vs ESP32 pin. |

---

## 5. Alternative: Direct on Breadboard (Without Green Expansion Board)
*(Matches [`breadboard_diagram.svg`](breadboard_diagram.svg))*

If wiring the **30-pin ESP32 directly on an 830-point breadboard** (1.0" pitch), seat it in **Rows `a` and `i`, Cols `4–18`** (USB left, antenna right) so **Row `j`** stays open:

1. **Before pressing the ESP32 down**, lay two flat U-shape breakout wires underneath:
   - `Col 14, Row d → Col 21, Row d` *(breaks out `D35`)*
   - `Col 15, Row e → Col 22, Row e` *(breaks out `D34`)*
2. **Power & Rail Bridges:**
   - `Col 4, Row j` (`3V3`) → Bottom `+` rail; `Col 5, Row j` (`GND`) → Bottom `-` rail.
   - Bridge split rails (`Col 29/31 → Col 34`) if split, and bridge Bottom → Top rails at `Cols 60–61`.
3. **Sensors (Same Verified Pin Orders):**
   - **BH1750FVI (`Row f`, Cols `27–31`):** `27=VCC (Bot +)`, `28=SCL (Col 17, Row j / D22)`, `29=DAT (Col 14, Row j / D21)`, `30=GND (Bot -)`, **`31=ADDR (Leave NC / unconnected → 0x23)`**.
   - **Moisture v2.0 (`GND · VCC · AOUT`):** `GND → Top - (Col 40)`, `VCC → Top + (Col 41)`, `AOUT → Col 21, Row a` (`D35`).
   - **Moisture v1.2 (`GND · VCC · AOUT`):** `GND → Top - (Col 52)`, `VCC → Top + (Col 53)`, `AOUT → Col 22, Row a` (`D34`).

### 38-Pin ESP32 DevKitC Cross-Reference (0.9" pitch, Rows `b–i`, Cols `4–22`)
| ESP32 Function | 38-Pin Label | Breadboard Column & Row | Connects To |
| :--- | :--- | :--- | :--- |
| `+3.3V` Output | `3V3` | Col `22`, Row `a` | Top `+` Rail |
| `GND` | `GND` | Col `22`, Row `j` | Bottom `-` Rail |
| `GPIO 34` (`ADC1_CH6`) | `IO34` | Col `18`, Row `a` | Moisture v1.2 `AOUT` |
| `GPIO 35` (`ADC1_CH7`) | `IO35` | Col `17`, Row `a` | Moisture v2.0 `AOUT` |
| `GPIO 21` (`SDA/DAT`) | `IO21` | Col `17`, Row `j` | BH1750 `DAT` |
| `GPIO 22` (`SCL`) | `IO22` | Col `20`, Row `j` | BH1750 `SCL` |
