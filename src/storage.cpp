#include "storage.h"

#include <Preferences.h>
#include "config.h"

namespace {
constexpr const char* KEY_V12_DRY = "v12_dry";
constexpr const char* KEY_V12_WET = "v12_wet";
constexpr const char* KEY_V20_DRY = "v20_dry";
constexpr const char* KEY_V20_WET = "v20_wet";
constexpr const char* KEY_ALERT   = "alert_pct";
}  // namespace

CalibrationConfig storageDefaults() {
    CalibrationConfig cfg{};
    cfg.v12Dry         = DEFAULT_V12_DRY;
    cfg.v12Wet         = DEFAULT_V12_WET;
    cfg.v20Dry         = DEFAULT_V20_DRY;
    cfg.v20Wet         = DEFAULT_V20_WET;
    cfg.alertThreshold = DEFAULT_ALERT_THRESHOLD;
    return cfg;
}

bool storageValidate(const CalibrationConfig& cfg, String& errorOut) {
    if (cfg.v12Dry < 0 || cfg.v12Dry > ADC_MAX_VALUE ||
        cfg.v12Wet < 0 || cfg.v12Wet > ADC_MAX_VALUE) {
        errorOut = "Moisture v1.2 calibration values must be between 0 and 4095.";
        return false;
    }
    if (cfg.v12Dry == cfg.v12Wet) {
        errorOut = "Moisture v1.2 dry and wet values cannot be identical.";
        return false;
    }
    if (cfg.v20Dry < 0 || cfg.v20Dry > ADC_MAX_VALUE ||
        cfg.v20Wet < 0 || cfg.v20Wet > ADC_MAX_VALUE) {
        errorOut = "Moisture v2.0 calibration values must be between 0 and 4095.";
        return false;
    }
    if (cfg.v20Dry == cfg.v20Wet) {
        errorOut = "Moisture v2.0 dry and wet values cannot be identical.";
        return false;
    }
    if (cfg.alertThreshold > 100) {
        errorOut = "Alert threshold must be between 0 and 100%.";
        return false;
    }
    return true;
}

CalibrationConfig storageLoad() {
    CalibrationConfig cfg = storageDefaults();
    Preferences prefs;

    // Open RW so the namespace is initialized cleanly on first boot
    if (!prefs.begin(NVS_NAMESPACE, false)) {
        Serial.println(F("[NVS] Failed to open namespace; using compiled defaults."));
        return cfg;
    }

    cfg.v12Dry         = prefs.getInt(KEY_V12_DRY, DEFAULT_V12_DRY);
    cfg.v12Wet         = prefs.getInt(KEY_V12_WET, DEFAULT_V12_WET);
    cfg.v20Dry         = prefs.getInt(KEY_V20_DRY, DEFAULT_V20_DRY);
    cfg.v20Wet         = prefs.getInt(KEY_V20_WET, DEFAULT_V20_WET);
    cfg.alertThreshold = prefs.getUChar(KEY_ALERT, DEFAULT_ALERT_THRESHOLD);
    prefs.end();

    String validationErr;
    if (!storageValidate(cfg, validationErr)) {
        Serial.printf("[NVS] Invalid stored config (%s); reverting to defaults.\n",
                      validationErr.c_str());
        cfg = storageDefaults();
    }

    return cfg;
}

bool storageSave(const CalibrationConfig& cfg) {
    String validationErr;
    if (!storageValidate(cfg, validationErr)) {
        Serial.printf("[NVS] Refused to save invalid config: %s\n", validationErr.c_str());
        return false;
    }

    Preferences prefs;
    if (!prefs.begin(NVS_NAMESPACE, false)) {
        Serial.println(F("[NVS] Failed to open namespace for writing."));
        return false;
    }

    prefs.putInt(KEY_V12_DRY, cfg.v12Dry);
    prefs.putInt(KEY_V12_WET, cfg.v12Wet);
    prefs.putInt(KEY_V20_DRY, cfg.v20Dry);
    prefs.putInt(KEY_V20_WET, cfg.v20Wet);
    prefs.putUChar(KEY_ALERT, cfg.alertThreshold);
    prefs.end();

    return true;
}
