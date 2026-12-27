#include "cloud_sync.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <cstring>

#include "config.h"

namespace {
portMUX_TYPE g_cloudMux = portMUX_INITIALIZER_UNLOCKED;

CloudSyncConfig g_cfg{};
CloudSnapshotGetter g_getSnapshot = nullptr;
CloudCalibrationSetter g_applyRemoteCal = nullptr;

CloudSyncStatus g_status{
    false,  // enabled
    false,  // lastOk
    0,      // lastHttpCode
    0,      // consecutiveFailures
    -1,     // configVersion
    0       // lastSuccessMs
};

uint32_t g_localCalEpoch = 0;
uint32_t g_lastSyncedLocalEpoch = 0;
bool g_forcePushLocalOnce = false;
TaskHandle_t g_cloudTaskHandle = nullptr;

bool isNonEmpty(const char* s) {
    return s != nullptr && s[0] != '\0';
}

bool calibrationEquals(const CalibrationConfig& a, const CalibrationConfig& b) {
    return a.v12Dry == b.v12Dry &&
           a.v12Wet == b.v12Wet &&
           a.v20Dry == b.v20Dry &&
           a.v20Wet == b.v20Wet &&
           a.alertThreshold == b.alertThreshold;
}

uint32_t computeBackoffMs(uint32_t failures) {
    if (failures <= 1) return CLOUD_SYNC_INTERVAL_MS;
    if (failures == 2) return 10000;
    if (failures == 3) return 15000;
    return CLOUD_MAX_BACKOFF_MS;
}

void buildEndpointUrl(String& outUrl) {
    outUrl = g_cfg.url;
    outUrl.trim();
    while (outUrl.endsWith("/")) {
        outUrl.remove(outUrl.length() - 1);
    }
    outUrl += "/rest/v1/rpc/esp32_sync";
}

void cloudSyncTask(void* /*param*/) {
    String endpoint;
    buildEndpointUrl(endpoint);

    WiFiClientSecure* tlsClient = new WiFiClientSecure();
    tlsClient->setInsecure();  // Avoid expired/rotating root CA lockouts on field-deployed MCU

    HTTPClient http;
    http.setReuse(true);
    http.setTimeout(CLOUD_HTTP_TIMEOUT_MS);
    http.setConnectTimeout(CLOUD_HTTP_TIMEOUT_MS);

    int32_t lastKnownVersion = -1;
    bool firstSuccessLogged = false;

    // Brief initial delay so Wi-Fi and initial sensor readings settle cleanly
    vTaskDelay(pdMS_TO_TICKS(1500));

    for (;;) {
        if (WiFi.status() != WL_CONNECTED) {
            vTaskDelay(pdMS_TO_TICKS(1000));
            continue;
        }

        SensorSnapshot snap{};
        CalibrationConfig cal{};
        g_getSnapshot(snap, cal);

        uint32_t epochBefore = 0;
        bool shouldPushConfig = false;
        portENTER_CRITICAL(&g_cloudMux);
        epochBefore = g_localCalEpoch;
        shouldPushConfig = (epochBefore != g_lastSyncedLocalEpoch) || g_forcePushLocalOnce;
        portEXIT_CRITICAL(&g_cloudMux);

        // Build atomic esp32_sync RPC payload matching supabase/schema.sql
        JsonDocument reqDoc;
        reqDoc["p_device_id"]     = g_cfg.deviceId;
        reqDoc["p_ingest_secret"] = g_cfg.deviceSecret;
        if (snap.bh1750Ok) {
            reqDoc["p_lux"] = snap.lux;
        } else {
            reqDoc["p_lux"] = nullptr;
        }
        reqDoc["p_bh1750_ok"] = snap.bh1750Ok;
        reqDoc["p_v12_raw"]   = snap.v1_2.raw;
        reqDoc["p_v12_pct"]   = snap.v1_2.percent;
        reqDoc["p_v20_raw"]   = snap.v2_0.raw;
        reqDoc["p_v20_pct"]   = snap.v2_0.percent;
        reqDoc["p_rssi"]      = snap.rssi;
        reqDoc["p_uptime_s"]  = snap.uptimeS;

        JsonObject sys = reqDoc["p_system_info"].to<JsonObject>();
        sys["ip"]              = WiFi.localIP().toString();
        sys["ssid"]            = WiFi.SSID();
        sys["hostname"]        = String(g_cfg.mdnsHostname) + ".local";
        sys["free_heap_kb"]    = static_cast<uint32_t>(ESP.getFreeHeap() / 1024U);
        sys["total_heap_kb"]   = static_cast<uint32_t>(ESP.getHeapSize() / 1024U);
        sys["cpu_mhz"]         = ESP.getCpuFreqMHz();
        sys["chip_model"]      = ESP.getChipModel();
        sys["reset_reason"]    = g_cfg.resetReason;
        sys["i2c_sda_ok"]      = snap.i2cSdaOk;
        sys["i2c_scl_ok"]      = snap.i2cSclOk;
        sys["bh1750_retries"]  = snap.bh1750Retries;
        sys["cloud_enabled"]   = true;
        sys["cloud_ok"]        = true;
        sys["cloud_http_code"] = 200;

        reqDoc["p_push_config"]     = shouldPushConfig;
        reqDoc["p_v12_dry"]         = cal.v12Dry;
        reqDoc["p_v12_wet"]         = cal.v12Wet;
        reqDoc["p_v20_dry"]         = cal.v20Dry;
        reqDoc["p_v20_wet"]         = cal.v20Wet;
        reqDoc["p_alert_threshold"] = cal.alertThreshold;

        String body;
        serializeJson(reqDoc, body);

        int httpCode = -1;
        String respBody;

        if (http.begin(*tlsClient, endpoint)) {
            http.addHeader("Content-Type", "application/json");
            http.addHeader("apikey", g_cfg.anonKey);
            http.addHeader("Authorization", String("Bearer ") + g_cfg.anonKey);

            httpCode = http.POST(body);
            if (httpCode > 0) {
                respBody = http.getString();
            }
            if (httpCode <= 0) {
                // Tear down stale TLS socket on transport errors so next attempt reconnects cleanly
                http.end();
                tlsClient->stop();
            }
        } else {
            tlsClient->stop();
        }

        uint32_t failuresNow = 0;

        if (httpCode == 200) {
            JsonDocument respDoc;
            DeserializationError parseErr = deserializeJson(respDoc, respBody);

            if (!parseErr && (respDoc["ok"] | false)) {
                int32_t respVersion = respDoc["config_version"] | 1;

                CalibrationConfig remoteCal = cal;
                bool hasRemoteCal = false;
                if (respDoc["v1_2"].is<JsonObject>() && respDoc["v2_0"].is<JsonObject>()) {
                    remoteCal.v12Dry = respDoc["v1_2"]["dry"] | cal.v12Dry;
                    remoteCal.v12Wet = respDoc["v1_2"]["wet"] | cal.v12Wet;
                    remoteCal.v20Dry = respDoc["v2_0"]["dry"] | cal.v20Dry;
                    remoteCal.v20Wet = respDoc["v2_0"]["wet"] | cal.v20Wet;
                    remoteCal.alertThreshold =
                        static_cast<uint8_t>(respDoc["alert_threshold"] | cal.alertThreshold);
                    hasRemoteCal = true;
                }

                // Mark local push complete if we pushed in this request
                portENTER_CRITICAL(&g_cloudMux);
                if (shouldPushConfig) {
                    g_lastSyncedLocalEpoch = epochBefore;
                    g_forcePushLocalOnce = false;
                }
                const bool localEditedDuringRequest = (g_localCalEpoch != epochBefore);
                g_status.lastOk = true;
                g_status.lastHttpCode = httpCode;
                g_status.consecutiveFailures = 0;
                g_status.configVersion = respVersion;
                g_status.lastSuccessMs = millis();
                portEXIT_CRITICAL(&g_cloudMux);

                if (!firstSuccessLogged) {
                    firstSuccessLogged = true;
                    Serial.printf("[CLOUD] Connected to Supabase! device_id=%s config_v=%ld\n",
                                  g_cfg.deviceId, static_cast<long>(respVersion));
                }

                // Reconcile calibration between ESP32 NVS and Supabase device_config
                if (hasRemoteCal && !shouldPushConfig && !localEditedDuringRequest) {
                    const CalibrationConfig defaults = storageDefaults();
                    if (lastKnownVersion < 0) {
                        // First boot sync:
                        // - If cloud config was explicitly edited (version > 1), adopt cloud config.
                        // - If cloud is still default (version == 1) and local NVS has custom values,
                        //   schedule a one-time upward push so cloud matches ESP32 NVS.
                        if (respVersion > 1 && !calibrationEquals(remoteCal, cal)) {
                            String valErr;
                            if (storageValidate(remoteCal, valErr)) {
                                g_applyRemoteCal(remoteCal);
                                Serial.printf("[CLOUD] Applied remote calibration (v%ld): v1.2(%ld..%ld) v2.0(%ld..%ld) alert=%u%%\n",
                                              static_cast<long>(respVersion),
                                              static_cast<long>(remoteCal.v12Dry),
                                              static_cast<long>(remoteCal.v12Wet),
                                              static_cast<long>(remoteCal.v20Dry),
                                              static_cast<long>(remoteCal.v20Wet),
                                              remoteCal.alertThreshold);
                            }
                        } else if (respVersion == 1 && !calibrationEquals(cal, defaults)) {
                            portENTER_CRITICAL(&g_cloudMux);
                            g_forcePushLocalOnce = true;
                            portEXIT_CRITICAL(&g_cloudMux);
                        }
                    } else if (respVersion != lastKnownVersion && !calibrationEquals(remoteCal, cal)) {
                        String valErr;
                        if (storageValidate(remoteCal, valErr)) {
                            g_applyRemoteCal(remoteCal);
                            Serial.printf("[CLOUD] Synced remote calibration (v%ld): v1.2(%ld..%ld) v2.0(%ld..%ld) alert=%u%%\n",
                                          static_cast<long>(respVersion),
                                          static_cast<long>(remoteCal.v12Dry),
                                          static_cast<long>(remoteCal.v12Wet),
                                          static_cast<long>(remoteCal.v20Dry),
                                          static_cast<long>(remoteCal.v20Wet),
                                          remoteCal.alertThreshold);
                        }
                    }
                }

                lastKnownVersion = respVersion;
            } else {
                portENTER_CRITICAL(&g_cloudMux);
                g_status.lastOk = false;
                g_status.lastHttpCode = httpCode;
                g_status.consecutiveFailures++;
                failuresNow = g_status.consecutiveFailures;
                portEXIT_CRITICAL(&g_cloudMux);
                Serial.printf("[CLOUD] Unexpected RPC response (failures=%lu)\n",
                              static_cast<unsigned long>(failuresNow));
            }
        } else {
            portENTER_CRITICAL(&g_cloudMux);
            g_status.lastOk = false;
            g_status.lastHttpCode = httpCode;
            g_status.consecutiveFailures++;
            failuresNow = g_status.consecutiveFailures;
            portEXIT_CRITICAL(&g_cloudMux);

            if (failuresNow <= 3 || (failuresNow % 6 == 0)) {
                Serial.printf("[CLOUD] Sync failed (HTTP %d, failures=%lu)\n",
                              httpCode, static_cast<unsigned long>(failuresNow));
            }
        }

        // Wait before next sync; wake early if local calibration was edited while healthy
        const uint32_t waitMs = computeBackoffMs(failuresNow);
        const uint32_t waitStart = millis();
        while (millis() - waitStart < waitMs) {
            if (failuresNow == 0) {
                bool urgentPush = false;
                portENTER_CRITICAL(&g_cloudMux);
                urgentPush = (g_localCalEpoch != g_lastSyncedLocalEpoch) || g_forcePushLocalOnce;
                portEXIT_CRITICAL(&g_cloudMux);
                if (urgentPush) {
                    break;
                }
            }
            vTaskDelay(pdMS_TO_TICKS(500));
        }
    }
}
}  // namespace

void cloudSyncInit(const CloudSyncConfig& cfg,
                   CloudSnapshotGetter getSnapshot,
                   CloudCalibrationSetter applyRemoteCalibration) {
    g_cfg = cfg;
    g_getSnapshot = getSnapshot;
    g_applyRemoteCal = applyRemoteCalibration;

    if (!isNonEmpty(cfg.url) || !isNonEmpty(cfg.anonKey) ||
        !isNonEmpty(cfg.deviceId) || !isNonEmpty(cfg.deviceSecret)) {
        portENTER_CRITICAL(&g_cloudMux);
        g_status.enabled = false;
        portEXIT_CRITICAL(&g_cloudMux);
        Serial.println(F("[CLOUD] Disabled (set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_DEVICE_SECRET in include/secrets.h to enable)."));
        return;
    }

    if (std::strcmp(cfg.deviceSecret, "CHANGE_ME_DEVICE_SECRET") == 0) {
        Serial.println(F("[CLOUD] Warning: using placeholder SUPABASE_DEVICE_SECRET. Change it before public deployment."));
    }

    portENTER_CRITICAL(&g_cloudMux);
    g_status.enabled = true;
    portEXIT_CRITICAL(&g_cloudMux);

    BaseType_t ok = xTaskCreatePinnedToCore(
        cloudSyncTask,
        "cloud_sync",
        CLOUD_TASK_STACK_BYTES,
        nullptr,
        1,
        &g_cloudTaskHandle,
        1);

    if (ok == pdPASS) {
        Serial.printf("[CLOUD] Background sync enabled -> %s (device=%s, every %lus)\n",
                      cfg.url, cfg.deviceId,
                      static_cast<unsigned long>(CLOUD_SYNC_INTERVAL_MS / 1000U));
    } else {
        portENTER_CRITICAL(&g_cloudMux);
        g_status.enabled = false;
        portEXIT_CRITICAL(&g_cloudMux);
        Serial.println(F("[CLOUD] Failed to allocate FreeRTOS cloud_sync task."));
    }
}

void cloudSyncNotifyLocalCalibration() {
    portENTER_CRITICAL(&g_cloudMux);
    g_localCalEpoch++;
    portEXIT_CRITICAL(&g_cloudMux);
}

CloudSyncStatus cloudSyncGetStatus() {
    CloudSyncStatus copy{};
    portENTER_CRITICAL(&g_cloudMux);
    copy = g_status;
    portEXIT_CRITICAL(&g_cloudMux);
    return copy;
}
