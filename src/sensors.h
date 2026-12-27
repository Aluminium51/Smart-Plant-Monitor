#pragma once

#include <stdint.h>
#include "storage.h"

struct MoistureReading {
    uint16_t raw;
    float percent;
};

struct SensorSnapshot {
    float lux;
    bool bh1750Ok;
    bool i2cSdaOk;
    bool i2cSclOk;
    uint32_t bh1750Retries;
    MoistureReading v1_2;
    MoistureReading v2_0;
    int32_t rssi;
    uint32_t uptimeS;
};

void sensorsInit();
uint16_t readFilteredAdc(uint8_t pin);
float rawToMoisturePercent(uint16_t raw, int32_t dryVal, int32_t wetVal);
SensorSnapshot sensorsSample(const CalibrationConfig& cal);
