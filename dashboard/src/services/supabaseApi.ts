import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CalibrateRequest,
  CalibrateResponse,
  HistoryPoint,
  HistoryRange,
  SystemInfo,
  TelemetrySnapshot,
} from '../types';
import { formatHistoryLabel, mapRawToPercent } from '../utils/sensorFormat';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
const DEFAULT_DEVICE_ID = (import.meta.env.VITE_DEVICE_ID as string | undefined)?.trim() || 'plant-01';

let supabaseSingleton: SupabaseClient | null = null;

export class CalibrationPinError extends Error {
  readonly code = 'PIN_REQUIRED';
  constructor(message = 'Calibration PIN required to save remote changes.') {
    super(message);
    this.name = 'CalibrationPinError';
  }
}

export interface DeviceStateRow {
  device_id: string;
  updated_at: string;
  lux: number | null;
  bh1750_ok: boolean;
  v12_raw: number;
  v12_pct: number;
  v20_raw: number;
  v20_pct: number;
  rssi: number;
  uptime_s: number;
  system_info: Partial<SystemInfo> | null;
}

export interface DeviceConfigRow {
  device_id: string;
  v12_dry: number;
  v12_wet: number;
  v20_dry: number;
  v20_wet: number;
  alert_threshold: number;
  config_version: number;
  updated_at: string;
}

interface TelemetryHistoryRpcRow {
  recorded_at: string;
  lux: number | null;
  bh1750_ok: boolean;
  v12_raw: number;
  v12_pct: number;
  v20_raw: number;
  v20_pct: number;
  drift_pct: number;
  rssi: number | null;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getDefaultDeviceId(): string {
  return DEFAULT_DEVICE_ID;
}

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 4,
        },
      },
    });
  }
  return supabaseSingleton;
}

function normalizeSystemInfo(raw: Partial<SystemInfo> | null | undefined): SystemInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    ip: String(raw.ip ?? ''),
    ssid: String(raw.ssid ?? ''),
    hostname: String(raw.hostname ?? 'smartplant.local'),
    free_heap_kb: Number(raw.free_heap_kb ?? 0),
    total_heap_kb: Number(raw.total_heap_kb ?? 320),
    cpu_mhz: Number(raw.cpu_mhz ?? 240),
    chip_model: String(raw.chip_model ?? 'ESP32'),
    reset_reason: String(raw.reset_reason ?? 'Unknown'),
    i2c_sda_ok: Boolean(raw.i2c_sda_ok ?? true),
    i2c_scl_ok: Boolean(raw.i2c_scl_ok ?? true),
    bh1750_retries: Number(raw.bh1750_retries ?? 0),
    cloud_enabled: raw.cloud_enabled ?? true,
    cloud_ok: raw.cloud_ok ?? true,
    cloud_http_code: raw.cloud_http_code ?? 200,
  };
}

export function composeCloudSnapshot(
  state: DeviceStateRow,
  config: DeviceConfigRow | null,
): TelemetrySnapshot {
  const v12Dry = config?.v12_dry ?? 2850;
  const v12Wet = config?.v12_wet ?? 1250;
  const v20Dry = config?.v20_dry ?? 2750;
  const v20Wet = config?.v20_wet ?? 1150;
  const alertThreshold = config?.alert_threshold ?? 30;

  const stateTs = Date.parse(state.updated_at);
  const configTs = config ? Date.parse(config.updated_at) : 0;
  const configNewer = Boolean(config && Number.isFinite(configTs) && Number.isFinite(stateTs) && configTs > stateTs);

  const v12Raw = Number(state.v12_raw);
  const v20Raw = Number(state.v20_raw);
  const v12Pct = configNewer
    ? mapRawToPercent(v12Raw, v12Dry, v12Wet)
    : Number(state.v12_pct);
  const v20Pct = configNewer
    ? mapRawToPercent(v20Raw, v20Dry, v20Wet)
    : Number(state.v20_pct);

  return {
    lux: state.bh1750_ok && state.lux !== null ? Number(state.lux) : null,
    bh1750_ok: Boolean(state.bh1750_ok),
    v1_2: {
      raw: v12Raw,
      percent: v12Pct,
      dry: v12Dry,
      wet: v12Wet,
    },
    v2_0: {
      raw: v20Raw,
      percent: v20Pct,
      dry: v20Dry,
      wet: v20Wet,
    },
    alert_threshold: alertThreshold,
    rssi: Number(state.rssi),
    uptime_s: Number(state.uptime_s),
    system: normalizeSystemInfo(state.system_info),
  };
}

export interface CloudSnapshotResult {
  stateRow: DeviceStateRow | null;
  configRow: DeviceConfigRow | null;
  snapshot: TelemetrySnapshot | null;
  updatedAt: number | null;
  configVersion: number | null;
}

export async function fetchCloudSnapshot(deviceId = DEFAULT_DEVICE_ID): Promise<CloudSnapshotResult> {
  const supabase = getSupabaseClient();
  const [stateRes, configRes] = await Promise.all([
    supabase.from('device_state').select('*').eq('device_id', deviceId).maybeSingle(),
    supabase.from('device_config').select('*').eq('device_id', deviceId).maybeSingle(),
  ]);

  if (stateRes.error) {
    throw new Error(`Supabase state read failed: ${stateRes.error.message}`);
  }
  if (configRes.error) {
    throw new Error(`Supabase config read failed: ${configRes.error.message}`);
  }

  const stateRow = (stateRes.data as DeviceStateRow | null) ?? null;
  const configRow = (configRes.data as DeviceConfigRow | null) ?? null;

  if (!stateRow) {
    return {
      stateRow: null,
      configRow,
      snapshot: null,
      updatedAt: null,
      configVersion: configRow?.config_version ?? null,
    };
  }

  const parsedTs = Date.parse(stateRow.updated_at);
  return {
    stateRow,
    configRow,
    snapshot: composeCloudSnapshot(stateRow, configRow),
    updatedAt: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
    configVersion: configRow?.config_version ?? 1,
  };
}

export async function fetchCloudHistory(
  deviceId: string,
  range: HistoryRange,
  maxPoints = 240,
): Promise<HistoryPoint[]> {
  const supabase = getSupabaseClient();
  const hours = range === '7d' ? 168 : range === '24h' ? 24 : 1;
  const limit = range === 'live' ? Math.min(60, maxPoints) : maxPoints;

  const { data, error } = await supabase.rpc('get_telemetry_history', {
    p_device_id: deviceId,
    p_hours: hours,
    p_max_points: limit,
  });

  if (error) {
    throw new Error(`History query failed: ${error.message}`);
  }

  const rows = (Array.isArray(data) ? data : []) as TelemetryHistoryRpcRow[];
  return rows.map((row) => {
    const ts = Date.parse(row.recorded_at);
    const safeTs = Number.isFinite(ts) ? ts : Date.now();
    return {
      timestamp: safeTs,
      timeLabel: formatHistoryLabel(safeTs, range),
      v12Pct: Number(row.v12_pct),
      v12Raw: Number(row.v12_raw),
      v20Pct: Number(row.v20_pct),
      v20Raw: Number(row.v20_raw),
      driftPct: Number(row.drift_pct),
      lux: row.bh1750_ok && row.lux !== null ? Number(row.lux) : null,
    };
  });
}

export function subscribeCloudDevice(
  deviceId: string,
  callbacks: {
    onStateChange: (row: DeviceStateRow) => void;
    onConfigChange: (row: DeviceConfigRow) => void;
    onStatus: (state: 'subscribing' | 'subscribed' | 'error') => void;
  },
): () => void {
  const supabase = getSupabaseClient();
  callbacks.onStatus('subscribing');

  const channel = supabase
    .channel(`plant-device-${deviceId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'device_state',
        filter: `device_id=eq.${deviceId}`,
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          callbacks.onStateChange(payload.new as DeviceStateRow);
        }
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'device_config',
        filter: `device_id=eq.${deviceId}`,
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          callbacks.onConfigChange(payload.new as DeviceConfigRow);
        }
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        callbacks.onStatus('subscribed');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        callbacks.onStatus('error');
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function postCloudCalibration(
  deviceId: string,
  payload: CalibrateRequest,
  pin?: string,
): Promise<CalibrateResponse> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('update_device_calibration', {
    p_device_id: deviceId,
    p_v12_dry: payload.v1_2?.dry ?? null,
    p_v12_wet: payload.v1_2?.wet ?? null,
    p_v20_dry: payload.v2_0?.dry ?? null,
    p_v20_wet: payload.v2_0?.wet ?? null,
    p_alert_threshold: payload.alert_threshold ?? null,
    p_reset: Boolean(payload.reset),
    p_pin: pin && pin.trim() !== '' ? pin.trim() : null,
  });

  if (error) {
    if (/PIN_REQUIRED/i.test(error.message)) {
      throw new CalibrationPinError(error.message.replace(/^PIN_REQUIRED:\s*/i, ''));
    }
    throw new Error(error.message || 'Failed to save cloud calibration.');
  }

  const body = data as CalibrateResponse | null;
  if (!body || body.ok === false || !body.v1_2 || !body.v2_0) {
    throw new Error(body?.error || 'Unexpected response from cloud calibration RPC.');
  }
  return body;
}
