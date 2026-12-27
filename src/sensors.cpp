#include "sensors.h"

#include <Arduino.h>
#include <BH1750.h>
#include <WiFi.h>
#include <Wire.h>
#include <esp_timer.h>
#include <math.h>
#include "config.h"

namespace {
BH1750 g_lightMeter(BH1750_I2C_ADDR);
bool g_bh1750Ready = false;
bool g_i2cSdaOk = false;
bool g_i2cSclOk = false;
uint32_t g_bh1750Retries = 0;
uint32_t g_lastBh1750RetryMs = 0;

void scanI2cBus() {
    uint8_t foundCount = 0;
    Serial.print(F("[I2C] Scanning bus (SDA=21, SCL=22):"));
    for (uint8_t addr = 0x03; addr <= 0x77; ++addr) {
        Wire.beginTransmission(addr);
        uint8_t err = Wire.endTransmission();
        if (err == 0) {
            Serial.printf(" 0x%02X", addr);
            ++foundCount;
        }
    }
    if (foundCount == 0) {
        Serial.println(F(" NONE found (check soldering, 3.3V power, or swapped SDA/SCL)"));
    } else {
        Serial.printf(" (%u device%s)\n", foundCount, foundCount == 1 ? "" : "s");
    }
}

bool initBh1750() {
    bool ok = g_lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE, BH1750_I2C_ADDR, &Wire);
    if (ok) {
        Serial.printf("[BH1750] Initialized on I2C 0x%02X (SDA=%u, SCL=%u)\n",
                      BH1750_I2C_ADDR, PIN_I2C_SDA, PIN_I2C_SCL);
    } else {
        Serial.printf("[BH1750] Not detected at 0x%02X. Check VCC(3.3V), GND, SDA/DAT(%u), SCL(%u); leave ADDR unconnected.\n",
                      BH1750_I2C_ADDR, PIN_I2C_SDA, PIN_I2C_SCL);
    }
    return ok;
}
}  // namespace

void sensorsInit() {
    // Configure 12-bit ADC1 channels with 11 dB attenuation (~0 to 3.3V range)
    analogReadResolution(ADC_RESOLUTION_BITS);
    analogSetPinAttenuation(PIN_MOISTURE_V12, ADC_11db);
    analogSetPinAttenuation(PIN_MOISTURE_V20, ADC_11db);
    pinMode(PIN_MOISTURE_V12, INPUT);
    pinMode(PIN_MOISTURE_V20, INPUT);

    // Check idle levels with internal pull-ups enabled:
    // - Open/healthy line reads 1
    // - SDA=0 while SCL=1 can be an I2C slave stuck mid-byte after ESP32 EN reset -> pulse SCL 9x to release
    pinMode(PIN_I2C_SDA, INPUT_PULLUP);
    pinMode(PIN_I2C_SCL, INPUT_PULLUP);
    delay(5);
    int sdaIdle = digitalRead(PIN_I2C_SDA);
    int sclIdle = digitalRead(PIN_I2C_SCL);

    if (sdaIdle == LOW && sclIdle == HIGH) {
        Serial.println(F("[I2C] SDA held LOW with SCL HIGH — running 9-clock bus recovery..."));
        pinMode(PIN_I2C_SCL, OUTPUT_OPEN_DRAIN);
        for (uint8_t i = 0; i < 9; ++i) {
            digitalWrite(PIN_I2C_SCL, LOW);
            delayMicroseconds(10);
            digitalWrite(PIN_I2C_SCL, HIGH);
            delayMicroseconds(10);
            if (digitalRead(PIN_I2C_SDA) == HIGH) {
                break;
            }
        }
        // Generate STOP condition (SDA low->high while SCL high)
        pinMode(PIN_I2C_SDA, OUTPUT_OPEN_DRAIN);
        digitalWrite(PIN_I2C_SDA, LOW);
        delayMicroseconds(10);
        digitalWrite(PIN_I2C_SCL, HIGH);
        delayMicroseconds(10);
        digitalWrite(PIN_I2C_SDA, HIGH);
        delayMicroseconds(10);

        pinMode(PIN_I2C_SDA, INPUT_PULLUP);
        pinMode(PIN_I2C_SCL, INPUT_PULLUP);
        delay(5);
        sdaIdle = digitalRead(PIN_I2C_SDA);
        sclIdle = digitalRead(PIN_I2C_SCL);
    }

    Serial.printf("[I2C] Pull-up check: SDA(GPIO %u)=%d, SCL(GPIO %u)=%d (expect 1, 1)\n",
                  PIN_I2C_SDA, sdaIdle, PIN_I2C_SCL, sclIdle);
    g_i2cSdaOk = (sdaIdle == HIGH);
    g_i2cSclOk = (sclIdle == HIGH);

    // Initialize I2C at standard 100 kHz for noise immunity over breadboard jumpers
    Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
    Wire.setClock(100000);
    Wire.setTimeOut(50);

    if (sdaIdle == LOW || sclIdle == LOW) {
        Serial.println(F("[I2C] Bus line held LOW! Check BH1750 orientation (not flipped 180 deg), 3.3V VCC, or GND short."));
        g_bh1750Ready = false;
    } else {
        g_bh1750Ready = initBh1750();
        if (!g_bh1750Ready) {
            scanI2cBus();
        }
    }
    g_lastBh1750RetryMs = millis();

    // BH1750 continuous high-res mode needs up to 180 ms for its first integration cycle
    if (g_bh1750Ready) {
        delay(180);
    }
}

uint16_t readFilteredAdc(uint8_t pin) {
    static_assert(ADC_SAMPLE_COUNT > (2 * ADC_TRIM_COUNT),
                  "ADC_SAMPLE_COUNT must exceed 2 * ADC_TRIM_COUNT");

    uint16_t samples[ADC_SAMPLE_COUNT];

    // Dummy conversion to settle the ADC S&H capacitor after channel switching
    (void)analogRead(pin);
    delayMicroseconds(ADC_SAMPLE_DELAY_US);

    for (uint8_t i = 0; i < ADC_SAMPLE_COUNT; ++i) {
        samples[i] = static_cast<uint16_t>(analogRead(pin));
        if (i + 1 < ADC_SAMPLE_COUNT) {
            delayMicroseconds(ADC_SAMPLE_DELAY_US);
        }
    }

    // Insertion sort ascending (fast and zero heap allocation for N = 15)
    for (uint8_t i = 1; i < ADC_SAMPLE_COUNT; ++i) {
        uint16_t key = samples[i];
        int8_t j = static_cast<int8_t>(i) - 1;
        while (j >= 0 && samples[j] > key) {
            samples[j + 1] = samples[j];
            --j;
        }
        samples[j + 1] = key;
    }

    // Trimmed mean: discard lowest ADC_TRIM_COUNT and highest ADC_TRIM_COUNT outliers
    constexpr uint8_t kStart = ADC_TRIM_COUNT;
    constexpr uint8_t kEnd   = ADC_SAMPLE_COUNT - ADC_TRIM_COUNT;
    constexpr uint8_t kKept  = kEnd - kStart;

    uint32_t sum = 0;
    for (uint8_t i = kStart; i < kEnd; ++i) {
        sum += samples[i];
    }

    return static_cast<uint16_t>((sum + (kKept / 2U)) / kKept);
}

float rawToMoisturePercent(uint16_t raw, int32_t dryVal, int32_t wetVal) {
    if (dryVal == wetVal) {
        return 0.0f;
    }

    float pct = (static_cast<float>(dryVal - static_cast<int32_t>(raw)) /
                 static_cast<float>(dryVal - wetVal)) *
                100.0f;

    if (pct < 0.0f) {
        pct = 0.0f;
    } else if (pct > 100.0f) {
        pct = 100.0f;
    }

    return roundf(pct * 10.0f) / 10.0f;
}

SensorSnapshot sensorsSample(const CalibrationConfig& cal) {
    SensorSnapshot snap{};

    // Periodic recovery if BH1750 was unplugged or unavailable at boot
    uint32_t nowMs = millis();
    bool justRecovered = false;
    if (!g_bh1750Ready && (nowMs - g_lastBh1750RetryMs >= BH1750_RETRY_INTERVAL_MS)) {
        g_lastBh1750RetryMs = nowMs;
        ++g_bh1750Retries;
        g_bh1750Ready = initBh1750();
        justRecovered = g_bh1750Ready;
    }

    // Skip reading on the exact recovery tick so BH1750 has 1s to complete its first 120ms integration
    if (g_bh1750Ready && !justRecovered) {
        float lux = g_lightMeter.readLightLevel();
        if (lux < 0.0f || isnan(lux)) {
            g_bh1750Ready = false;
            g_lastBh1750RetryMs = nowMs;
            snap.bh1750Ok = false;
            snap.lux = -1.0f;
            Serial.println(F("[BH1750] Read error; marking sensor offline until next retry."));
        } else {
            snap.bh1750Ok = true;
            snap.lux = roundf(lux * 10.0f) / 10.0f;
        }
    } else {
        snap.bh1750Ok = false;
        snap.lux = -1.0f;
    }

    // Filtered moisture readings on ADC1 channels (Wi-Fi safe)
    snap.v1_2.raw     = readFilteredAdc(PIN_MOISTURE_V12);
    snap.v1_2.percent = rawToMoisturePercent(snap.v1_2.raw, cal.v12Dry, cal.v12Wet);

    snap.v2_0.raw     = readFilteredAdc(PIN_MOISTURE_V20);
    snap.v2_0.percent = rawToMoisturePercent(snap.v2_0.raw, cal.v20Dry, cal.v20Wet);

    snap.i2cSdaOk      = g_i2cSdaOk;
    snap.i2cSclOk      = g_i2cSclOk;
    snap.bh1750Retries = g_bh1750Retries;

    snap.rssi    = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : 0;
    snap.uptimeS = static_cast<uint32_t>(esp_timer_get_time() / 1000000ULL);

    return snap;
}
