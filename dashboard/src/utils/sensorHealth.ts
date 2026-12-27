import type {
  CloudDiagnostics,
  ConnectionMode,
  ConnectionStatus,
  HealthSeverity,
  LinkDiagnostics,
  ProbeData,
  SystemInfo,
  TelemetrySnapshot,
} from '../types';
import { classifyLux, formatLuxValue } from './sensorFormat';

export interface WifiHealth {
  label: 'Excellent' | 'Good' | 'Fair' | 'Weak' | 'Offline';
  bars: 0 | 1 | 2 | 3 | 4;
  severity: HealthSeverity;
  advice: string;
}

export interface SensorDiagnostic {
  id: 'v1_2' | 'v2_0' | 'bh1750';
  name: string;
  shortName: string;
  pinLabel: string;
  severity: HealthSeverity;
  statusLabel: string;
  summary: string;
  detail: string;
  voltageText?: string;
  action?: 'calibrate' | 'wiring';
}

export interface Esp32Health {
  severity: HealthSeverity;
  statusLabel: string;
  summary: string;
  detail: string;
  wifi: WifiHealth;
  heapUsedPct: number | null;
  bootWarning: boolean;
}

export interface OverallHealthReport {
  severity: HealthSeverity;
  headline: string;
  subtitle: string;
  issueCount: number;
  esp32: Esp32Health;
  v12: SensorDiagnostic;
  v20: SensorDiagnostic;
  bh1750: SensorDiagnostic;
  highDriftWarning: boolean;
  driftPct: number;
}

export function evaluateWifiSignal(rssi: number | undefined, connected: boolean): WifiHealth {
  if (!connected || rssi === undefined || rssi === 0) {
    return {
      label: 'Offline',
      bars: 0,
      severity: 'error',
      advice: 'No active Wi-Fi signal reported by the ESP32.',
    };
  }
  if (rssi >= -55) {
    return {
      label: 'Excellent',
      bars: 4,
      severity: 'healthy',
      advice: 'Strong 2.4 GHz link with fast, steady sensor updates.',
    };
  }
  if (rssi >= -67) {
    return {
      label: 'Good',
      bars: 3,
      severity: 'healthy',
      advice: 'Reliable home Wi-Fi connection with low packet loss.',
    };
  }
  if (rssi >= -78) {
    return {
      label: 'Fair',
      bars: 2,
      severity: 'warning',
      advice: 'Moderate signal — occasional response delays may happen.',
    };
  }
  return {
    label: 'Weak',
    bars: 1,
    severity: 'error',
    advice: 'Weak signal — move the ESP32 closer to your 2.4 GHz router.',
  };
}

export function evaluateMoistureProbe(
  probe: ProbeData | undefined,
  id: 'v1_2' | 'v2_0',
  alertThreshold: number,
): SensorDiagnostic {
  const isV12 = id === 'v1_2';
  const name = isV12 ? 'Soil Moisture v1.2' : 'Soil Moisture v2.0';
  const shortName = isV12 ? 'v1.2' : 'v2.0';
  const gpio = isV12 ? 'GPIO 34' : 'GPIO 35';
  const pinLabel = isV12 ? 'GPIO 34 · ADC1_CH6' : 'GPIO 35 · ADC1_CH7';

  if (!probe) {
    return {
      id,
      name,
      shortName,
      pinLabel,
      severity: 'unknown',
      statusLabel: 'Waiting',
      summary: 'Awaiting first sample',
      detail: `Waiting for filtered ADC telemetry from ${gpio}.`,
    };
  }

  const voltage = ((Math.min(4095, Math.max(0, probe.raw)) / 4095) * 3.3).toFixed(2);
  const voltageText = `${voltage} V`;

  if (probe.raw <= 25) {
    return {
      id,
      name,
      shortName,
      pinLabel,
      severity: 'error',
      statusLabel: 'Check Wiring',
      summary: 'Signal stuck near 0V',
      detail: `Raw ADC is ${probe.raw} (~0V). Check that the AOUT jumper on ${gpio} is firmly seated and not shorted to GND.`,
      voltageText,
      action: 'wiring',
    };
  }

  if (probe.raw >= 4050) {
    return {
      id,
      name,
      shortName,
      pinLabel,
      severity: 'error',
      statusLabel: 'Check Power',
      summary: 'Signal pinned at 3.3V max',
      detail: `Raw ADC is ${probe.raw} (max 4095). Verify the sensor has clean 3.3V VCC and common GND.`,
      voltageText,
      action: 'wiring',
    };
  }

  if (probe.dry === probe.wet) {
    return {
      id,
      name,
      shortName,
      pinLabel,
      severity: 'error',
      statusLabel: 'Invalid Cal',
      summary: 'Dry and Wet values match',
      detail: 'Dry and Wet calibration constants are equal. Capture fresh Dry and Wet endpoints.',
      voltageText,
      action: 'calibrate',
    };
  }

  const lowBound = Math.min(probe.dry, probe.wet);
  const highBound = Math.max(probe.dry, probe.wet);
  if (probe.raw > highBound + 150 || probe.raw < lowBound - 150) {
    return {
      id,
      name,
      shortName,
      pinLabel,
      severity: 'warning',
      statusLabel: 'Needs Cal',
      summary: 'Reading outside calibrated span',
      detail: `Raw ADC (${probe.raw}) sits outside your saved ${lowBound}–${highBound} range. Recapture Dry/Wet in Calibrate for accurate %.`,
      voltageText,
      action: 'calibrate',
    };
  }

  return {
    id,
    name,
    shortName,
    pinLabel,
    severity: 'healthy',
    statusLabel: 'Healthy',
    summary: probe.percent < alertThreshold ? 'Sensor OK · Soil dry' : 'Signal stable',
    detail: `15-sample trimmed ADC reading cleanly on ${gpio} within calibrated range (${probe.wet}–${probe.dry}).`,
    voltageText,
  };
}

export function evaluateLightSensor(
  lux: number | null | undefined,
  bh1750Ok: boolean | undefined,
  system?: SystemInfo,
): SensorDiagnostic {
  const base = {
    id: 'bh1750' as const,
    name: 'Light Sensor BH1750FVI',
    shortName: 'BH1750',
    pinLabel: 'I2C 0x23 · SDA 21 / SCL 22',
  };

  if (bh1750Ok === undefined) {
    return {
      ...base,
      severity: 'unknown',
      statusLabel: 'Waiting',
      summary: 'Awaiting I2C check',
      detail: 'Waiting for BH1750 ambient light telemetry from ESP32.',
    };
  }

  if (!bh1750Ok || lux === null || lux === undefined) {
    const busStuck = system && (!system.i2c_sda_ok || !system.i2c_scl_ok);
    const stuckPin =
      system && !system.i2c_sda_ok && !system.i2c_scl_ok
        ? 'SDA (21) and SCL (22)'
        : system && !system.i2c_sda_ok
          ? 'SDA (GPIO 21)'
          : 'SCL (GPIO 22)';

    return {
      ...base,
      severity: 'error',
      statusLabel: 'Offline',
      summary: busStuck ? `I2C line held LOW (${stuckPin})` : 'No response at I2C 0x23',
      detail: busStuck
        ? `${stuckPin} failed idle pull-up check at boot. Check for swapped wires, short to GND, or leave ADDR unconnected.`
        : 'Sensor did not acknowledge 0x23. Verify 3.3V VCC, GND, SDA (GPIO 21), SCL (GPIO 22), and leave ADDR unconnected.',
      action: 'wiring',
    };
  }

  const info = classifyLux(lux, true);
  return {
    ...base,
    severity: 'healthy',
    statusLabel: 'Online',
    summary: `${formatLuxValue(lux)} lx · ${info.label}`,
    detail: `Responding cleanly on I2C 0x23 (${info.hint}).`,
  };
}

export function evaluateOverallHealth(
  latest: TelemetrySnapshot | null,
  connectionMode: ConnectionMode,
  connectionStatus: ConnectionStatus,
  link: LinkDiagnostics,
  cloud?: CloudDiagnostics,
): OverallHealthReport {
  const isCloud = connectionMode === 'cloud';
  const isCloudOffline = isCloud && connectionStatus === 'cloud-offline';
  const isCloudStale = isCloud && connectionStatus === 'cloud-stale';
  const isUnreachable =
    (connectionMode !== 'sandbox' && connectionStatus === 'reconnecting') || isCloudOffline;
  const wifi = evaluateWifiSignal(latest?.rssi, Boolean(latest) && !isUnreachable);
  const thr = latest?.alert_threshold ?? 30;

  const v12 = evaluateMoistureProbe(latest?.v1_2, 'v1_2', thr);
  const v20 = evaluateMoistureProbe(latest?.v2_0, 'v2_0', thr);
  const bh1750 = evaluateLightSensor(latest?.lux, latest?.bh1750_ok, latest?.system);

  const sys = latest?.system;
  const heapUsedPct =
    sys && sys.total_heap_kb > 0
      ? Math.round(((sys.total_heap_kb - sys.free_heap_kb) / sys.total_heap_kb) * 100)
      : null;

  const bootReason = sys?.reset_reason ?? '';
  const bootWarning = /brownout|crash|panic|watchdog/i.test(bootReason);
  const lowHeap = sys !== undefined && sys.free_heap_kb < 40;
  const highLatency = !isCloud && link.avgLatencyMs !== null && link.avgLatencyMs > 600;

  let esp32: Esp32Health;
  if (isCloudOffline) {
    esp32 = {
      severity: 'error',
      statusLabel: 'ESP32 Offline',
      summary: 'No cloud heartbeat for > 60s',
      detail: `Supabase is online, but device "${cloud?.deviceId ?? 'plant-01'}" stopped pushing telemetry. Check ESP32 USB power and 2.4 GHz Wi-Fi.`,
      wifi,
      heapUsedPct,
      bootWarning,
    };
  } else if (isUnreachable) {
    esp32 = {
      severity: 'error',
      statusLabel: 'Offline',
      summary: isCloud ? 'Cannot reach Supabase' : 'Cannot reach ESP32',
      detail: isCloud
        ? 'Cloud API connection failed. Check internet connectivity and your Supabase project URL/key.'
        : 'No response from /api/data. Confirm USB power, 2.4 GHz Wi-Fi, and IP in Connection Settings.',
      wifi,
      heapUsedPct,
      bootWarning,
    };
  } else if (!latest) {
    esp32 = {
      severity: 'unknown',
      statusLabel: 'Connecting',
      summary: isCloud ? 'Waiting for ESP32 cloud sync' : 'Handshaking with ESP32',
      detail: isCloud
        ? `Listening on Supabase Realtime for device "${cloud?.deviceId ?? 'plant-01'}"...`
        : 'Requesting initial snapshot from /api/data...',
      wifi,
      heapUsedPct,
      bootWarning,
    };
  } else if (isCloudStale) {
    esp32 = {
      severity: 'warning',
      statusLabel: 'Sync Delayed',
      summary: 'Last cloud heartbeat 15–60s ago',
      detail: 'ESP32 missed recent 5-second cloud pushes. Check home Wi-Fi stability or router connection.',
      wifi,
      heapUsedPct,
      bootWarning,
    };
  } else if (bootWarning || lowHeap || wifi.severity === 'error') {
    esp32 = {
      severity: wifi.severity === 'error' ? 'error' : 'warning',
      statusLabel: bootWarning ? 'Power Warning' : wifi.severity === 'error' ? 'Weak Wi-Fi' : 'Low RAM',
      summary: bootWarning
        ? `Last boot: ${bootReason}`
        : wifi.severity === 'error'
          ? `Weak Wi-Fi (${latest.rssi} dBm)`
          : `Free RAM low (${sys?.free_heap_kb} KB)`,
      detail: bootWarning
        ? 'Unexpected restart detected. Use a reliable 5V USB power adapter and data cable.'
        : wifi.severity === 'error'
          ? wifi.advice
          : 'ESP32 heap memory is lower than usual; reboot if responses slow down.',
      wifi,
      heapUsedPct,
      bootWarning,
    };
  } else if (wifi.severity === 'warning' || highLatency) {
    esp32 = {
      severity: 'warning',
      statusLabel: highLatency ? 'Slow Link' : 'Fair Wi-Fi',
      summary: highLatency
        ? `Avg ping ${link.avgLatencyMs} ms`
        : `${wifi.label} Wi-Fi (${latest.rssi} dBm)`,
      detail: highLatency
        ? 'API responses are taking longer than normal over Wi-Fi.'
        : wifi.advice,
      wifi,
      heapUsedPct,
      bootWarning,
    };
  } else {
    esp32 = {
      severity: 'healthy',
      statusLabel:
        connectionMode === 'sandbox'
          ? 'Simulated'
          : isCloud
            ? 'Cloud Live'
            : 'Online',
      summary:
        connectionMode === 'sandbox'
          ? 'Sandbox telemetry active'
          : isCloud
            ? `${wifi.label} Wi-Fi · Supabase ${cloud?.realtimeState === 'subscribed' ? 'Realtime' : 'Sync'}`
            : `${wifi.label} Wi-Fi · ${link.latencyMs !== null ? `${link.latencyMs} ms` : 'Connected'}`,
      detail:
        connectionMode === 'sandbox'
          ? 'Showing simulated ESP32 diagnostics. Switch to Supabase Cloud or Local Proxy to monitor live hardware.'
          : isCloud
            ? 'ESP32 is streaming live telemetry to Supabase every 5 seconds with Realtime delivery.'
            : 'ESP32 controller and Wi-Fi link are operating smoothly.',
      wifi,
      heapUsedPct,
      bootWarning,
    };
  }

  const driftPct = latest ? Math.abs(latest.v1_2.percent - latest.v2_0.percent) : 0;
  const highDriftWarning = Boolean(latest && v12.severity === 'healthy' && v20.severity === 'healthy' && driftPct >= 15);

  const items = [esp32.severity, v12.severity, v20.severity, bh1750.severity];
  const errorCount = items.filter((s) => s === 'error').length;
  const warnCount = items.filter((s) => s === 'warning').length + (highDriftWarning ? 1 : 0);
  const issueCount = errorCount + warnCount;

  if (isCloudOffline) {
    return {
      severity: 'error',
      headline: 'ESP32 Offline (Cloud Stale)',
      subtitle: 'Showing the last saved cloud reading. Check ESP32 USB power or home Wi-Fi to resume 5-second sync.',
      issueCount: Math.max(1, issueCount),
      esp32,
      v12,
      v20,
      bh1750,
      highDriftWarning,
      driftPct,
    };
  }

  if (isUnreachable) {
    return {
      severity: 'error',
      headline: isCloud ? 'Supabase Cloud Unreachable' : 'ESP32 Unreachable',
      subtitle: isCloud
        ? 'Dashboard could not reach Supabase. Retrying automatically.'
        : 'Dashboard lost contact with your controller. Retrying automatically every 2 seconds.',
      issueCount: Math.max(1, issueCount),
      esp32,
      v12,
      v20,
      bh1750,
      highDriftWarning,
      driftPct,
    };
  }

  if (!latest) {
    return {
      severity: 'unknown',
      headline: isCloud ? 'Waiting for Cloud Sync' : 'Connecting to Hardware',
      subtitle: isCloud
        ? `Connected to Supabase — waiting for ESP32 "${cloud?.deviceId ?? 'plant-01'}" to publish telemetry.`
        : 'Waiting for the first telemetry snapshot...',
      issueCount: 0,
      esp32,
      v12,
      v20,
      bh1750,
      highDriftWarning: false,
      driftPct: 0,
    };
  }

  if (errorCount > 0) {
    return {
      severity: 'error',
      headline: `${issueCount} Hardware ${issueCount === 1 ? 'Issue' : 'Issues'} Detected`,
      subtitle: 'Review the highlighted cards below for plain-language wiring or connectivity fixes.',
      issueCount,
      esp32,
      v12,
      v20,
      bh1750,
      highDriftWarning,
      driftPct,
    };
  }

  if (warnCount > 0) {
    return {
      severity: 'warning',
      headline: `${warnCount} ${warnCount === 1 ? 'Item' : 'Items'} Need Attention`,
      subtitle: isCloudStale
        ? 'Cloud heartbeat is delayed (15–60s). Readings may lag slightly behind live hardware.'
        : 'Hardware is online, with a calibration, signal, or drift check recommended.',
      issueCount,
      esp32,
      v12,
      v20,
      bh1750,
      highDriftWarning,
      driftPct,
    };
  }

  return {
    severity: 'healthy',
    headline:
      connectionMode === 'sandbox'
        ? 'All Systems Healthy (Sandbox)'
        : isCloud
          ? 'All Hardware Healthy (Cloud)'
          : 'All Hardware Healthy',
    subtitle: isCloud
      ? 'ESP32 Wi-Fi, Supabase Realtime sync, both capacitive moisture probes, and the BH1750 light sensor are reporting normally.'
      : 'ESP32 Wi-Fi, both capacitive moisture probes, and the BH1750 light sensor are reporting normally.',
    issueCount: 0,
    esp32,
    v12,
    v20,
    bh1750,
    highDriftWarning,
    driftPct,
  };
}
