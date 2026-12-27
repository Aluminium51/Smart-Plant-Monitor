#pragma once

#include <Arduino.h>
#include <stdint.h>

struct CalibrationConfig {
    int32_t v12Dry;
    int32_t v12Wet;
    int32_t v20Dry;
    int32_t v20Wet;
    uint8_t alertThreshold;
};

CalibrationConfig storageDefaults();
bool storageValidate(const CalibrationConfig& cfg, String& errorOut);
CalibrationConfig storageLoad();
bool storageSave(const CalibrationConfig& cfg);
