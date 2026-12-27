export interface ProbeData {
  raw: number;
  percent: number;
  dry: number;
  wet: number;
}

export interface SystemInfo {
  ip: string;
  ssid: string;
  hostname: string;
  free_heap_kb: number;
  total_heap_kb: number;
  cpu_mhz: number;
  chip_model: string;
  reset_reason: string;
  i2c_sda_ok: boolean;
  i2c_scl_ok: boolean;
  bh1750_retries: number;
  cloud_enabled?: boolean;
  cloud_ok?: boolean;
  cloud_http_code?: number;
}

export interface TelemetrySnapshot {
  lux: number | null;
  bh1750_ok: boolean;
  v1_2: ProbeData;
  v2_0: ProbeData;
  alert_threshold: number;
  rssi: number;
  uptime_s: number;
  system?: SystemInfo;
}

export interface LinkDiagnostics {
  latencyMs: number | null;
  avgLatencyMs: number | null;
  lastSuccessAt: number | null;
  totalPolls: number;
  failedPolls: number;
  consecutiveFailures: number;
}

export interface CloudDiagnostics {
  deviceId: string;
  realtimeState: 'idle' | 'subscribing' | 'subscribed' | 'error';
  deviceUpdatedAt: number | null;
  configVersion: number | null;
}

export type HealthSeverity = 'healthy' | 'warning' | 'error' | 'unknown';

export interface CalibrateRequest {
  v1_2?: { dry?: number; wet?: number };
  v2_0?: { dry?: number; wet?: number };
  alert_threshold?: number;
  reset?: boolean;
}

export interface CalibrateResponse {
  ok: boolean;
  error?: string;
  config_version?: number;
  v1_2: { dry: number; wet: number };
  v2_0: { dry: number; wet: number };
  alert_threshold: number;
}

export interface HistoryPoint {
  timestamp: number;
  timeLabel: string;
  v12Pct: number;
  v12Raw: number;
  v20Pct: number;
  v20Raw: number;
  driftPct: number;
  lux: number | null;
}

export type ConnectionMode = 'cloud' | 'proxy' | 'direct' | 'sandbox';
export type ConnectionStatus =
  | 'connecting'
  | 'live'
  | 'cloud-live'
  | 'cloud-stale'
  | 'cloud-offline'
  | 'paused'
  | 'reconnecting'
  | 'sandbox';
export type HistoryRange = 'live' | '1h' | '24h' | '7d';
export type ActiveTab = 'habitat' | 'analytics' | 'system' | 'calibrate';
export type CameraPreset = 'overview' | 'probes' | 'canopy';
export type ProbeFocus = 'none' | 'v1_2' | 'v2_0';
export type ThemeMode = 'dark' | 'light';
export type SandboxPresetId = 'lush' | 'bench' | 'directSun' | 'rain' | 'offline';

export interface SandboxState {
  v12Pct: number;
  v20Pct: number;
  v20RawOverride?: number;
  lux: number;
  bh1750Ok: boolean;
  v12Dry: number;
  v12Wet: number;
  v20Dry: number;
  v20Wet: number;
  alertThreshold: number;
}

export interface LuxClassification {
  label: 'Offline' | 'Dark' | 'Shade' | 'Indirect' | 'Bright Sun';
  zoneIndex: -1 | 0 | 1 | 2 | 3;
  hint: string;
  /** 0..100 piecewise logarithmic position across the 4 zones */
  positionPct: number;
  /** 0..1 normalized daylight intensity for 3D sun & atmosphere */
  sunFactor: number;
}
