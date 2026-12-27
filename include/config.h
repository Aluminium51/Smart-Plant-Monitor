#pragma once

#include <stdint.h>

// ============================================================================
// Hardware Pinout (Strict ADC1-only analog pins to avoid Wi-Fi/ADC2 conflicts)
// ============================================================================
constexpr uint8_t PIN_I2C_SDA       = 21;   // BH1750 DAT/SDA
constexpr uint8_t PIN_I2C_SCL       = 22;   // BH1750 SCL
constexpr uint8_t BH1750_I2C_ADDR   = 0x23; // Default address (leave ADDR unconnected on red dome module)

constexpr uint8_t PIN_MOISTURE_V12  = 34;   // ADC1_CH6 (Input-only) - Capacitive v1.2
constexpr uint8_t PIN_MOISTURE_V20  = 35;   // ADC1_CH7 (Input-only) - Capacitive v2.0

// ============================================================================
// ADC Noise Filtering (15-sample trimmed mean)
// ============================================================================
constexpr uint8_t  ADC_RESOLUTION_BITS = 12;   // 0..4095
constexpr uint16_t ADC_MAX_VALUE       = 4095;
constexpr uint8_t  ADC_SAMPLE_COUNT    = 15;   // Total samples per reading
constexpr uint8_t  ADC_TRIM_COUNT      = 3;    // Drop 3 lowest + 3 highest; average middle 9
constexpr uint16_t ADC_SAMPLE_DELAY_US = 500;  // Inter-sample delay (microseconds)

// ============================================================================
// Default Moisture Calibration Constants (Capacitive sensors: Dry > Wet)
// Independent defaults for v1.2 and v2.0; overridden at runtime via NVS.
// ============================================================================
constexpr int32_t DEFAULT_V12_DRY         = 2850;
constexpr int32_t DEFAULT_V12_WET         = 1250;
constexpr int32_t DEFAULT_V20_DRY         = 2750;
constexpr int32_t DEFAULT_V20_WET         = 1150;
constexpr uint8_t DEFAULT_ALERT_THRESHOLD = 30;   // Low-moisture alert % (0..100)

// ============================================================================
// Timing & Network Settings
// ============================================================================
constexpr uint32_t SENSOR_POLL_INTERVAL_MS    = 1000;  // Sample sensors every 1s in loop()
constexpr uint32_t SERIAL_LOG_INTERVAL_MS     = 5000;  // Print sensor summary to Serial every 5s
constexpr uint32_t BH1750_RETRY_INTERVAL_MS   = 10000; // Retry BH1750 init if disconnected
constexpr uint32_t WIFI_CONNECT_TIMEOUT_MS    = 20000; // Initial Wi-Fi wait before continuing
constexpr uint32_t WIFI_RECONNECT_INTERVAL_MS = 15000; // Background Wi-Fi reconnect retry
constexpr uint16_t HTTP_SERVER_PORT           = 80;

// ============================================================================
// Cloud Sync (Supabase REST RPC in dedicated background FreeRTOS task)
// ============================================================================
constexpr uint32_t CLOUD_SYNC_INTERVAL_MS     = 5000;  // Push live state & pull config every 5s
constexpr uint32_t CLOUD_HTTP_TIMEOUT_MS      = 4500;  // TLS + RPC request timeout
constexpr uint32_t CLOUD_MAX_BACKOFF_MS       = 30000; // Max retry delay on consecutive failures
constexpr uint32_t CLOUD_TASK_STACK_BYTES     = 8192;  // Stack headroom for WiFiClientSecure TLS

// NVS Namespace
constexpr const char* NVS_NAMESPACE = "plant_cal";
