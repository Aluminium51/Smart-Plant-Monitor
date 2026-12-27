#include <Arduino.h>
#include <ArduinoJson.h>
#include <ESPAsyncWebServer.h>
#include <AsyncJson.h>
#include <ESPmDNS.h>
#include <WiFi.h>
#include <esp_system.h>

#include "cloud_sync.h"
#include "config.h"
#include "sensors.h"
#include "storage.h"
#include "web_ui.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Missing include/secrets.h! Copy include/secrets.h.example to include/secrets.h and fill in your Wi-Fi credentials."
#endif

#ifndef MDNS_HOSTNAME
#define MDNS_HOSTNAME "smartplant"
#endif

#ifndef SUPABASE_URL
#define SUPABASE_URL ""
#endif

#ifndef SUPABASE_ANON_KEY
#define SUPABASE_ANON_KEY ""
#endif

#ifndef SUPABASE_DEVICE_ID
#define SUPABASE_DEVICE_ID "plant-01"
#endif

#ifndef SUPABASE_DEVICE_SECRET
#define SUPABASE_DEVICE_SECRET ""
#endif

namespace {
AsyncWebServer g_server(HTTP_SERVER_PORT);
portMUX_TYPE g_stateMux = portMUX_INITIALIZER_UNLOCKED;

CalibrationConfig g_cal{};
SensorSnapshot g_snapshot{};
bool g_calDirty = false;

uint32_t g_lastSampleMs = 0;
uint32_t g_lastSerialLogMs = 0;
uint32_t g_lastWifiCheckMs = 0;
bool g_mdnsStarted = false;

const char* resetReasonToString(esp_reset_reason_t reason) {
    switch (reason) {
        case ESP_RST_POWERON:   return "Power On";
        case ESP_RST_EXT:       return "External Reset";
        case ESP_RST_SW:        return "Software Reset";
        case ESP_RST_PANIC:     return "Crash / Panic";
        case ESP_RST_INT_WDT:   return "Interrupt Watchdog";
        case ESP_RST_TASK_WDT:  return "Task Watchdog";
        case ESP_RST_WDT:       return "Watchdog Reset";
        case ESP_RST_DEEPSLEEP: return "Deep Sleep Wake";
        case ESP_RST_BROWNOUT:  return "Power Brownout";
        case ESP_RST_SDIO:      return "SDIO Reset";
        default:                return "Unknown";
    }
}

void startMdnsIfReady() {
    if (g_mdnsStarted || WiFi.status() != WL_CONNECTED) {
        return;
    }
    if (MDNS.begin(MDNS_HOSTNAME)) {
        MDNS.addService("http", "tcp", HTTP_SERVER_PORT);
        g_mdnsStarted = true;
        Serial.printf("[mDNS] Dashboard reachable at http://%s.local/\n", MDNS_HOSTNAME);
    } else {
        Serial.println(F("[mDNS] Failed to start mDNS responder."));
    }
}

void connectWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.setSleep(false);  // Keep web dashboard responses snappy and low-latency
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    Serial.printf("[WiFi] Connecting to \"%s\"", WIFI_SSID);
    uint32_t startMs = millis();
    while (WiFi.status() != WL_CONNECTED && (millis() - startMs < WIFI_CONNECT_TIMEOUT_MS)) {
        delay(250);
        Serial.print('.');
    }
    Serial.println();

    if (WiFi.status() == WL_CONNECTED) {
        Serial.printf("[WiFi] Connected! IP: %s | RSSI: %d dBm\n",
                      WiFi.localIP().toString().c_str(), WiFi.RSSI());
        Serial.printf("[HTTP] Open http://%s/ in your browser\n",
                      WiFi.localIP().toString().c_str());
        startMdnsIfReady();
    } else {
        Serial.println(F("[WiFi] Initial connection timed out; will keep retrying in background."));
    }
}

void setupWebServer() {
    // Allow React + Vite dashboard on local LAN dev/preview servers to query REST endpoints
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Private-Network", "true");

    g_server.on("/api/data", HTTP_OPTIONS, [](AsyncWebServerRequest* request) {
        request->send(204);
    });
    g_server.on("/api/calibrate", HTTP_OPTIONS, [](AsyncWebServerRequest* request) {
        request->send(204);
    });

    // Serve embedded offline dashboard directly from flash (PROGMEM) with zero RAM copy
    g_server.on("/", HTTP_GET, [](AsyncWebServerRequest* request) {
        constexpr size_t kHtmlLen = sizeof(INDEX_HTML) - 1;
        AsyncWebServerResponse* response = request->beginResponse(
            "text/html; charset=utf-8",
            kHtmlLen,
            [](uint8_t* buffer, size_t maxLen, size_t index) -> size_t {
                constexpr size_t kTotal = sizeof(INDEX_HTML) - 1;
                if (index >= kTotal) {
                    return 0;
                }
                size_t chunk = kTotal - index;
                if (chunk > maxLen) {
                    chunk = maxLen;
                }
                memcpy_P(buffer, INDEX_HTML + index, chunk);
                return chunk;
            });
        response->addHeader("Cache-Control", "no-cache");
        request->send(response);
    });

    // Live sensor telemetry + active calibration snapshot
    g_server.on("/api/data", HTTP_GET, [](AsyncWebServerRequest* request) {
        SensorSnapshot snap;
        CalibrationConfig cal;

        portENTER_CRITICAL(&g_stateMux);
        snap = g_snapshot;
        cal  = g_cal;
        portEXIT_CRITICAL(&g_stateMux);

        JsonDocument doc;
        if (snap.bh1750Ok) {
            doc["lux"] = snap.lux;
        } else {
            doc["lux"] = nullptr;
        }
        doc["bh1750_ok"] = snap.bh1750Ok;

        JsonObject v12 = doc["v1_2"].to<JsonObject>();
        v12["raw"]     = snap.v1_2.raw;
        v12["percent"] = snap.v1_2.percent;
        v12["dry"]     = cal.v12Dry;
        v12["wet"]     = cal.v12Wet;

        JsonObject v20 = doc["v2_0"].to<JsonObject>();
        v20["raw"]     = snap.v2_0.raw;
        v20["percent"] = snap.v2_0.percent;
        v20["dry"]     = cal.v20Dry;
        v20["wet"]     = cal.v20Wet;

        doc["alert_threshold"] = cal.alertThreshold;
        doc["rssi"]            = snap.rssi;
        doc["uptime_s"]        = snap.uptimeS;

        JsonObject sys = doc["system"].to<JsonObject>();
        const bool wifiUp = (WiFi.status() == WL_CONNECTED);
        sys["ip"]             = wifiUp ? WiFi.localIP().toString() : "";
        sys["ssid"]           = wifiUp ? WiFi.SSID() : "";
        sys["hostname"]       = String(MDNS_HOSTNAME) + ".local";
        sys["free_heap_kb"]   = static_cast<uint32_t>(ESP.getFreeHeap() / 1024U);
        sys["total_heap_kb"]  = static_cast<uint32_t>(ESP.getHeapSize() / 1024U);
        sys["cpu_mhz"]        = ESP.getCpuFreqMHz();
        sys["chip_model"]     = ESP.getChipModel();
        sys["reset_reason"]   = resetReasonToString(esp_reset_reason());
        sys["i2c_sda_ok"]      = snap.i2cSdaOk;
        sys["i2c_scl_ok"]      = snap.i2cSclOk;
        sys["bh1750_retries"]  = snap.bh1750Retries;

        const CloudSyncStatus cloud = cloudSyncGetStatus();
        sys["cloud_enabled"]   = cloud.enabled;
        sys["cloud_ok"]        = cloud.lastOk;
        sys["cloud_http_code"] = cloud.lastHttpCode;

        String payload;
        serializeJson(doc, payload);

        AsyncWebServerResponse* response =
            request->beginResponse(200, "application/json", payload);
        response->addHeader("Cache-Control", "no-store");
        request->send(response);
    });

    // Update calibration constants and/or low-moisture alert threshold (persisted in loopTask)
    auto* calHandler = new AsyncCallbackJsonWebHandler(
        "/api/calibrate",
        [](AsyncWebServerRequest* request, JsonVariant& json) {
            JsonObject obj = json.as<JsonObject>();
            if (obj.isNull()) {
                request->send(400, "application/json",
                              "{\"ok\":false,\"error\":\"Invalid JSON payload.\"}");
                return;
            }

            CalibrationConfig next;
            portENTER_CRITICAL(&g_stateMux);
            next = g_cal;
            portEXIT_CRITICAL(&g_stateMux);

            if (obj["reset"] | false) {
                next = storageDefaults();
            } else {
                // Support nested schema: { "v1_2": { "dry": ..., "wet": ... } }
                if (obj["v1_2"].is<JsonObject>()) {
                    JsonObject o12 = obj["v1_2"].as<JsonObject>();
                    if (!o12["dry"].isNull()) next.v12Dry = o12["dry"].as<int32_t>();
                    if (!o12["wet"].isNull()) next.v12Wet = o12["wet"].as<int32_t>();
                }
                if (obj["v2_0"].is<JsonObject>()) {
                    JsonObject o20 = obj["v2_0"].as<JsonObject>();
                    if (!o20["dry"].isNull()) next.v20Dry = o20["dry"].as<int32_t>();
                    if (!o20["wet"].isNull()) next.v20Wet = o20["wet"].as<int32_t>();
                }

                // Also support flat keys for easy CLI/curl testing
                if (!obj["v12_dry"].isNull()) next.v12Dry = obj["v12_dry"].as<int32_t>();
                if (!obj["v12_wet"].isNull()) next.v12Wet = obj["v12_wet"].as<int32_t>();
                if (!obj["v20_dry"].isNull()) next.v20Dry = obj["v20_dry"].as<int32_t>();
                if (!obj["v20_wet"].isNull()) next.v20Wet = obj["v20_wet"].as<int32_t>();

                if (!obj["alert_threshold"].isNull()) {
                    int32_t thr = obj["alert_threshold"].as<int32_t>();
                    if (thr < 0 || thr > 100) {
                        request->send(400, "application/json",
                                      "{\"ok\":false,\"error\":\"Alert threshold must be between 0 and 100%.\"}");
                        return;
                    }
                    next.alertThreshold = static_cast<uint8_t>(thr);
                }
            }

            String validationErr;
            if (!storageValidate(next, validationErr)) {
                JsonDocument errDoc;
                errDoc["ok"]    = false;
                errDoc["error"] = validationErr;
                String errOut;
                serializeJson(errDoc, errOut);
                request->send(400, "application/json", errOut);
                return;
            }

            // Apply immediately in RAM and recompute current percentages; flush to NVS in loop()
            portENTER_CRITICAL(&g_stateMux);
            g_cal = next;
            g_snapshot.v1_2.percent =
                rawToMoisturePercent(g_snapshot.v1_2.raw, g_cal.v12Dry, g_cal.v12Wet);
            g_snapshot.v2_0.percent =
                rawToMoisturePercent(g_snapshot.v2_0.raw, g_cal.v20Dry, g_cal.v20Wet);
            g_calDirty = true;
            portEXIT_CRITICAL(&g_stateMux);

            cloudSyncNotifyLocalCalibration();

            JsonDocument resp;
            resp["ok"] = true;
            resp["v1_2"]["dry"]     = next.v12Dry;
            resp["v1_2"]["wet"]     = next.v12Wet;
            resp["v2_0"]["dry"]     = next.v20Dry;
            resp["v2_0"]["wet"]     = next.v20Wet;
            resp["alert_threshold"] = next.alertThreshold;

            String out;
            serializeJson(resp, out);
            request->send(200, "application/json", out);
        });

    calHandler->setMethod(HTTP_POST);
    g_server.addHandler(calHandler);

    g_server.onNotFound([](AsyncWebServerRequest* request) {
        request->send(404, "application/json", "{\"error\":\"Not found\"}");
    });

    g_server.begin();
    Serial.printf("[HTTP] AsyncWebServer started on port %u\n", HTTP_SERVER_PORT);
}
}  // namespace

void setup() {
    Serial.begin(115200);
    delay(300);
    Serial.println();
    Serial.println(F("========================================"));
    Serial.println(F("  Smart Plant Web Dashboard (ESP32)"));
    Serial.println(F("========================================"));

    g_cal = storageLoad();
    Serial.printf("[CAL] v1.2 Dry=%ld Wet=%ld | v2.0 Dry=%ld Wet=%ld | Alert=%u%%\n",
                  static_cast<long>(g_cal.v12Dry), static_cast<long>(g_cal.v12Wet),
                  static_cast<long>(g_cal.v20Dry), static_cast<long>(g_cal.v20Wet),
                  g_cal.alertThreshold);

    sensorsInit();

    // Prime first snapshot before starting HTTP server
    SensorSnapshot initial = sensorsSample(g_cal);
    portENTER_CRITICAL(&g_stateMux);
    g_snapshot = initial;
    portEXIT_CRITICAL(&g_stateMux);
    g_lastSampleMs = millis();

    connectWiFi();
    setupWebServer();

    CloudSyncConfig cloudCfg{
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        SUPABASE_DEVICE_ID,
        SUPABASE_DEVICE_SECRET,
        MDNS_HOSTNAME,
        resetReasonToString(esp_reset_reason())
    };

    cloudSyncInit(
        cloudCfg,
        [](SensorSnapshot& snapOut, CalibrationConfig& calOut) {
            portENTER_CRITICAL(&g_stateMux);
            snapOut = g_snapshot;
            calOut  = g_cal;
            portEXIT_CRITICAL(&g_stateMux);
        },
        [](const CalibrationConfig& nextCal) {
            portENTER_CRITICAL(&g_stateMux);
            g_cal = nextCal;
            g_snapshot.v1_2.percent =
                rawToMoisturePercent(g_snapshot.v1_2.raw, g_cal.v12Dry, g_cal.v12Wet);
            g_snapshot.v2_0.percent =
                rawToMoisturePercent(g_snapshot.v2_0.raw, g_cal.v20Dry, g_cal.v20Wet);
            g_calDirty = true;
            portEXIT_CRITICAL(&g_stateMux);
        });
}

void loop() {
    uint32_t nowMs = millis();

    // 1. Flush any pending calibration updates to NVS safely from loopTask
    bool shouldSave = false;
    CalibrationConfig toSave{};
    portENTER_CRITICAL(&g_stateMux);
    if (g_calDirty) {
        shouldSave = true;
        toSave     = g_cal;
        g_calDirty = false;
    }
    portEXIT_CRITICAL(&g_stateMux);

    if (shouldSave) {
        if (storageSave(toSave)) {
            Serial.printf("[NVS] Saved calibration: v1.2(%ld..%ld) v2.0(%ld..%ld) alert=%u%%\n",
                          static_cast<long>(toSave.v12Dry), static_cast<long>(toSave.v12Wet),
                          static_cast<long>(toSave.v20Dry), static_cast<long>(toSave.v20Wet),
                          toSave.alertThreshold);
        }
    }

    // 2. Sample sensors on a steady 1-second cadence
    if (nowMs - g_lastSampleMs >= SENSOR_POLL_INTERVAL_MS) {
        g_lastSampleMs = nowMs;

        CalibrationConfig calCopy;
        portENTER_CRITICAL(&g_stateMux);
        calCopy = g_cal;
        portEXIT_CRITICAL(&g_stateMux);

        SensorSnapshot fresh = sensorsSample(calCopy);

        // Recompute percentages under lock with live g_cal to avoid overwriting concurrent /api/calibrate updates
        portENTER_CRITICAL(&g_stateMux);
        fresh.v1_2.percent = rawToMoisturePercent(fresh.v1_2.raw, g_cal.v12Dry, g_cal.v12Wet);
        fresh.v2_0.percent = rawToMoisturePercent(fresh.v2_0.raw, g_cal.v20Dry, g_cal.v20Wet);
        g_snapshot = fresh;
        portEXIT_CRITICAL(&g_stateMux);

        // Periodic Serial Monitor readout for quick bench verification (even without Wi-Fi)
        if (nowMs - g_lastSerialLogMs >= SERIAL_LOG_INTERVAL_MS) {
            g_lastSerialLogMs = nowMs;
            if (fresh.bh1750Ok) {
                Serial.printf("[DATA] Lux: %.1f lx | v1.2: %u (%.1f%%) | v2.0: %u (%.1f%%) | RSSI: %ld dBm\n",
                              fresh.lux, fresh.v1_2.raw, fresh.v1_2.percent,
                              fresh.v2_0.raw, fresh.v2_0.percent, static_cast<long>(fresh.rssi));
            } else {
                Serial.printf("[DATA] Lux: OFFLINE | v1.2: %u (%.1f%%) | v2.0: %u (%.1f%%) | RSSI: %ld dBm\n",
                              fresh.v1_2.raw, fresh.v1_2.percent,
                              fresh.v2_0.raw, fresh.v2_0.percent, static_cast<long>(fresh.rssi));
            }
        }
    }

    // 3. Maintain Wi-Fi connection if the router drops
    if (nowMs - g_lastWifiCheckMs >= WIFI_RECONNECT_INTERVAL_MS) {
        g_lastWifiCheckMs = nowMs;
        if (WiFi.status() != WL_CONNECTED) {
            Serial.println(F("[WiFi] Disconnected; attempting reconnect..."));
            g_mdnsStarted = false;
            WiFi.reconnect();
        } else if (!g_mdnsStarted) {
            Serial.printf("[WiFi] Reconnected! IP: %s\n", WiFi.localIP().toString().c_str());
            startMdnsIfReady();
        }
    }

    delay(10);
}
