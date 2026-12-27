#pragma once

#include <stdint.h>
#include "sensors.h"
#include "storage.h"

struct CloudSyncConfig {
    const char* url;
    const char* anonKey;
    const char* deviceId;
    const char* deviceSecret;
    const char* mdnsHostname;
    const char* resetReason;
};

struct CloudSyncStatus {
    bool enabled;
    bool lastOk;
    int lastHttpCode;
    uint32_t consecutiveFailures;
    int32_t configVersion;
    uint32_t lastSuccessMs;
};

using CloudSnapshotGetter = void (*)(SensorSnapshot& snapOut, CalibrationConfig& calOut);
using CloudCalibrationSetter = void (*)(const CalibrationConfig& nextCal);

// Starts a dedicated FreeRTOS background task for Supabase sync if credentials are configured.
// Safe no-op when url, anonKey, or deviceSecret is empty.
void cloudSyncInit(const CloudSyncConfig& cfg,
                   CloudSnapshotGetter getSnapshot,
                   CloudCalibrationSetter applyRemoteCalibration);

// Signals that calibration was updated locally (e.g., via LAN POST /api/calibrate)
// so the next cloud sync pushes the local NVS values up to Supabase.
void cloudSyncNotifyLocalCalibration();

// Thread-safe status copy for /api/data system diagnostics.
CloudSyncStatus cloudSyncGetStatus();
