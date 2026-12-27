import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchEsp32Telemetry, normalizeBaseUrl, postEsp32Calibration } from '../services/esp32Api';
import {
  composeCloudSnapshot,
  fetchCloudHistory,
  fetchCloudSnapshot,
  getDefaultDeviceId,
  isSupabaseConfigured,
  postCloudCalibration,
  subscribeCloudDevice,
  type DeviceConfigRow,
  type DeviceStateRow,
} from '../services/supabaseApi';
import type {
  CalibrateRequest,
  CalibrateResponse,
  CloudDiagnostics,
  ConnectionMode,
  ConnectionStatus,
  HistoryPoint,
  HistoryRange,
  LinkDiagnostics,
  SandboxPresetId,
  SandboxState,
  TelemetrySnapshot,
} from '../types';
import { clamp, formatTimeLabel, mapPercentToRaw, mapRawToPercent } from '../utils/sensorFormat';

const POLL_INTERVAL_MS = 2000;
const CLOUD_RESYNC_INTERVAL_MS = 10000;
export const CLOUD_STALE_MS = 15000;
export const CLOUD_OFFLINE_MS = 60000;
const MAX_HISTORY_POINTS = 120;

const STORAGE_MODE_KEY = 'biodome-conn-mode';
const STORAGE_URL_KEY = 'biodome-direct-url';
const STORAGE_SANDBOX_CAL_KEY = 'biodome-sandbox-cal';

const FACTORY_DEFAULTS = {
  v12Dry: 2850,
  v12Wet: 1250,
  v20Dry: 2750,
  v20Wet: 1150,
  alertThreshold: 30,
};

export const SANDBOX_PRESETS: Record<
  SandboxPresetId,
  {
    label: string;
    description: string;
    v12Pct: number;
    v20Pct: number;
    v20RawOverride?: number;
    lux: number;
    bh1750Ok: boolean;
    rain?: boolean;
  }
> = {
  lush: {
    label: 'Lush Daylight',
    description: 'Hydrated soil, indirect sunlight',
    v12Pct: 68,
    v20Pct: 65,
    lux: 2150,
    bh1750Ok: true,
    rain: false,
  },
  bench: {
    label: 'Your Dry Bench',
    description: 'Matches your ESP32 dry bench logs (v2.0 raw 3312)',
    v12Pct: 20.1,
    v20Pct: 0.0,
    v20RawOverride: 3312,
    lux: 0.8,
    bh1750Ok: true,
    rain: false,
  },
  directSun: {
    label: 'Bright Noon',
    description: 'Zenith sunbeams (14,500 lx)',
    v12Pct: 54,
    v20Pct: 51,
    lux: 14500,
    bh1750Ok: true,
    rain: false,
  },
  rain: {
    label: 'Rain Shower',
    description: 'Active watering & shade',
    v12Pct: 84,
    v20Pct: 82,
    lux: 320,
    bh1750Ok: true,
    rain: true,
  },
  offline: {
    label: 'BH1750 Offline',
    description: 'Simulates disconnected I2C dome',
    v12Pct: 46,
    v20Pct: 43,
    lux: 0,
    bh1750Ok: false,
    rain: false,
  },
};

export function computeCloudConnectionStatus(
  deviceUpdatedAt: number | null,
  nowMs: number,
  failCount: number,
  paused: boolean,
): ConnectionStatus {
  if (paused) return 'paused';
  if (failCount >= 2) return 'reconnecting';
  if (deviceUpdatedAt === null) return 'connecting';
  const ageMs = Math.max(0, nowMs - deviceUpdatedAt);
  if (ageMs <= CLOUD_STALE_MS) return 'cloud-live';
  if (ageMs <= CLOUD_OFFLINE_MS) return 'cloud-stale';
  return 'cloud-offline';
}

export function detectDefaultMode(): ConnectionMode {
  const cloudReady = isSupabaseConfigured();

  try {
    const saved = localStorage.getItem(STORAGE_MODE_KEY);
    if (saved === 'cloud' && cloudReady) {
      return 'cloud';
    }
    if (saved === 'proxy' || saved === 'direct' || saved === 'sandbox') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }

  return cloudReady ? 'cloud' : 'direct';
}

function loadDirectUrl(): string {
  try {
    return localStorage.getItem(STORAGE_URL_KEY) || 'http://192.168.1.175';
  } catch {
    return 'http://192.168.1.175';
  }
}

function loadSandboxState(): SandboxState {
  const base: SandboxState = {
    v12Pct: 68,
    v20Pct: 65,
    lux: 2150,
    bh1750Ok: true,
    ...FACTORY_DEFAULTS,
  };
  try {
    const raw = localStorage.getItem(STORAGE_SANDBOX_CAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...base,
        v12Dry: Number(parsed.v12Dry ?? base.v12Dry),
        v12Wet: Number(parsed.v12Wet ?? base.v12Wet),
        v20Dry: Number(parsed.v20Dry ?? base.v20Dry),
        v20Wet: Number(parsed.v20Wet ?? base.v20Wet),
        alertThreshold: Number(parsed.alertThreshold ?? base.alertThreshold),
      };
    }
  } catch {
    // ignore malformed storage
  }
  return base;
}

function createSeededHistory(s: SandboxState): HistoryPoint[] {
  const now = Date.now();
  const points: HistoryPoint[] = [];
  for (let i = 20; i >= 1; i -= 1) {
    const phase = (20 - i) * 0.35;
    const p12 = clamp(Math.round((s.v12Pct + Math.sin(phase) * 1.4) * 10) / 10, 0, 100);
    const p20 = clamp(Math.round((s.v20Pct + Math.cos(phase * 0.85) * 1.6) * 10) / 10, 0, 100);
    const lx = s.bh1750Ok
      ? Math.max(0, Math.round((s.lux + Math.sin(phase * 0.6) * Math.max(12, s.lux * 0.04)) * 10) / 10)
      : null;
    const ts = now - i * POLL_INTERVAL_MS;
    points.push({
      timestamp: ts,
      timeLabel: formatTimeLabel(ts),
      v12Pct: p12,
      v12Raw: mapPercentToRaw(p12, s.v12Dry, s.v12Wet),
      v20Pct: p20,
      v20Raw: mapPercentToRaw(p20, s.v20Dry, s.v20Wet),
      driftPct: Math.round(Math.abs(p12 - p20) * 10) / 10,
      lux: lx,
    });
  }
  return points;
}

export function usePlantTelemetry() {
  const cloudConfigured = isSupabaseConfigured();
  const deviceId = getDefaultDeviceId();

  const [connectionMode, setConnectionModeState] = useState<ConnectionMode>(detectDefaultMode);
  const [directUrl, setDirectUrlState] = useState<string>(loadDirectUrl);
  const [sandbox, setSandbox] = useState<SandboxState>(loadSandboxState);
  const [activePreset, setActivePreset] = useState<SandboxPresetId | null>('lush');

  const [paused, setPaused] = useState(false);
  const [failCount, setFailCount] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [latest, setLatest] = useState<TelemetrySnapshot | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>(() =>
    detectDefaultMode() === 'sandbox' ? createSeededHistory(loadSandboxState()) : [],
  );
  const [historyRange, setHistoryRangeState] = useState<HistoryRange>('live');
  const [historyLoading, setHistoryLoading] = useState(false);

  const [linkDiagnostics, setLinkDiagnostics] = useState<LinkDiagnostics>({
    latencyMs: null,
    avgLatencyMs: null,
    lastSuccessAt: null,
    totalPolls: 0,
    failedPolls: 0,
    consecutiveFailures: 0,
  });

  const [cloudDiagnostics, setCloudDiagnostics] = useState<CloudDiagnostics>({
    deviceId,
    realtimeState: 'idle',
    deviceUpdatedAt: null,
    configVersion: null,
  });

  const [nowTick, setNowTick] = useState(() => Date.now());

  // Interactive rain: manual toggle OR auto-shower triggered by real moisture spikes
  const [manualRain, setManualRain] = useState(false);
  const [autoRainActive, setAutoRainActive] = useState(false);

  const pollingRef = useRef(false);
  const cloudFetchingRef = useRef(false);
  const sandboxRef = useRef(sandbox);
  const pausedRef = useRef(paused);
  const historyRangeRef = useRef<HistoryRange>(historyRange);
  const historyReqIdRef = useRef(0);
  const cloudStateRowRef = useRef<DeviceStateRow | null>(null);
  const cloudConfigRowRef = useRef<DeviceConfigRow | null>(null);
  const lastAppendedCloudTsRef = useRef(0);

  const tickRef = useRef(0);
  const uptimeRef = useRef(428);
  const prevAvgMoistureRef = useRef<number | null>(null);
  const autoRainTimerRef = useRef<number | null>(null);
  const latencySamplesRef = useRef<number[]>([]);

  sandboxRef.current = sandbox;
  pausedRef.current = paused;
  historyRangeRef.current = historyRange;

  const clearAutoRain = useCallback(() => {
    setAutoRainActive(false);
    if (autoRainTimerRef.current) {
      window.clearTimeout(autoRainTimerRef.current);
      autoRainTimerRef.current = null;
    }
  }, []);

  const triggerAutoRain = useCallback(() => {
    setAutoRainActive(true);
    if (autoRainTimerRef.current) {
      window.clearTimeout(autoRainTimerRef.current);
    }
    autoRainTimerRef.current = window.setTimeout(() => {
      setAutoRainActive(false);
      autoRainTimerRef.current = null;
    }, 8000);
  }, []);

  const setConnectionMode = useCallback(
    (next: ConnectionMode) => {
      setConnectionModeState(next);
      setFailCount(0);
      setLastError(null);
      clearAutoRain();
      prevAvgMoistureRef.current = null;
      latencySamplesRef.current = [];
      cloudStateRowRef.current = null;
      cloudConfigRowRef.current = null;
      lastAppendedCloudTsRef.current = 0;
      setHistoryRangeState('live');
      historyRangeRef.current = 'live';
      setHistoryLoading(false);
      setLinkDiagnostics({
        latencyMs: null,
        avgLatencyMs: null,
        lastSuccessAt: null,
        totalPolls: 0,
        failedPolls: 0,
        consecutiveFailures: 0,
      });
      setCloudDiagnostics({
        deviceId,
        realtimeState: 'idle',
        deviceUpdatedAt: null,
        configVersion: null,
      });
      try {
        localStorage.setItem(STORAGE_MODE_KEY, next);
      } catch {
        // ignore
      }
      if (next === 'sandbox') {
        setHistory(createSeededHistory(sandboxRef.current));
      } else {
        setLatest(null);
        setHistory([]);
      }
    },
    [clearAutoRain, deviceId],
  );

  const setDirectUrl = useCallback((url: string) => {
    const clean = normalizeBaseUrl(url);
    setDirectUrlState(clean || url);
    try {
      localStorage.setItem(STORAGE_URL_KEY, clean || url);
    } catch {
      // ignore
    }
  }, []);

  const buildSandboxSnapshot = useCallback((s: SandboxState, advanceClock: boolean): TelemetrySnapshot => {
    if (advanceClock) {
      tickRef.current += 1;
      uptimeRef.current += 2;
    }
    const j12 = advanceClock ? Math.sin(tickRef.current * 0.55) * 0.6 + (Math.random() - 0.5) * 0.4 : 0;
    const j20 = advanceClock ? Math.cos(tickRef.current * 0.48) * 0.6 + (Math.random() - 0.5) * 0.4 : 0;
    const p12 = clamp(Math.round((s.v12Pct + j12) * 10) / 10, 0, 100);
    const r12 = mapPercentToRaw(p12, s.v12Dry, s.v12Wet);

    const r20 =
      s.v20RawOverride !== undefined
        ? Math.round(s.v20RawOverride + (advanceClock ? (Math.random() - 0.5) * 8 : 0))
        : mapPercentToRaw(clamp(Math.round((s.v20Pct + j20) * 10) / 10, 0, 100), s.v20Dry, s.v20Wet);
    const p20 =
      s.v20RawOverride !== undefined
        ? mapRawToPercent(r20, s.v20Dry, s.v20Wet)
        : clamp(Math.round((s.v20Pct + j20) * 10) / 10, 0, 100);

    const lxNoise = advanceClock ? Math.sin(tickRef.current * 0.4) * Math.max(0.2, s.lux * 0.025) : 0;
    const lux = s.bh1750Ok ? Math.max(0, Math.round((s.lux + lxNoise) * 10) / 10) : null;

    return {
      lux,
      bh1750_ok: s.bh1750Ok,
      v1_2: { raw: r12, percent: p12, dry: s.v12Dry, wet: s.v12Wet },
      v2_0: { raw: r20, percent: p20, dry: s.v20Dry, wet: s.v20Wet },
      alert_threshold: s.alertThreshold,
      rssi: -49 + Math.round(Math.sin(tickRef.current * 0.7) * 4),
      uptime_s: uptimeRef.current,
      system: {
        ip: '192.168.1.175',
        ssid: 'HomeWiFi (2.4G)',
        hostname: 'smartplant.local',
        free_heap_kb: 214,
        total_heap_kb: 320,
        cpu_mhz: 240,
        chip_model: 'ESP32-D0WDQ6',
        reset_reason: 'Power On',
        i2c_sda_ok: true,
        i2c_scl_ok: true,
        bh1750_retries: s.bh1750Ok ? 0 : 4,
      },
    };
  }, []);

  const ingestSnapshot = useCallback(
    (snap: TelemetrySnapshot, appendHistory: boolean, sampleTs?: number) => {
      const avg = (snap.v1_2.percent + snap.v2_0.percent) / 2;
      if (prevAvgMoistureRef.current !== null && avg - prevAvgMoistureRef.current >= 5) {
        triggerAutoRain();
      }
      prevAvgMoistureRef.current = avg;
      setLatest(snap);

      if (appendHistory) {
        const ts = sampleTs ?? Date.now();
        const pt: HistoryPoint = {
          timestamp: ts,
          timeLabel: formatTimeLabel(ts),
          v12Pct: snap.v1_2.percent,
          v12Raw: snap.v1_2.raw,
          v20Pct: snap.v2_0.percent,
          v20Raw: snap.v2_0.raw,
          driftPct: Math.round(Math.abs(snap.v1_2.percent - snap.v2_0.percent) * 10) / 10,
          lux: snap.bh1750_ok ? snap.lux : null,
        };
        setHistory((prev) => {
          const next = [...prev, pt];
          return next.length > MAX_HISTORY_POINTS ? next.slice(next.length - MAX_HISTORY_POINTS) : next;
        });
      }
    },
    [triggerAutoRain],
  );

  const recordLatency = useCallback((ms: number) => {
    const arr = [...latencySamplesRef.current, ms];
    if (arr.length > 12) arr.shift();
    latencySamplesRef.current = arr;
    const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
    setLinkDiagnostics((prev) => ({
      latencyMs: ms,
      avgLatencyMs: avg,
      lastSuccessAt: Date.now(),
      totalPolls: prev.totalPolls + 1,
      failedPolls: prev.failedPolls,
      consecutiveFailures: 0,
    }));
  }, []);

  const applyCloudRows = useCallback(
    (stateRow: DeviceStateRow, configRow: DeviceConfigRow | null, allowHistoryAppend: boolean) => {
      const snap = composeCloudSnapshot(stateRow, configRow);
      const parsedTs = Date.parse(stateRow.updated_at);
      const updatedAt = Number.isFinite(parsedTs) ? parsedTs : Date.now();

      setCloudDiagnostics((prev) => ({
        ...prev,
        deviceUpdatedAt: updatedAt,
        configVersion: configRow?.config_version ?? prev.configVersion,
      }));
      setNowTick(Date.now());

      const shouldAppend =
        allowHistoryAppend &&
        historyRangeRef.current === 'live' &&
        updatedAt > lastAppendedCloudTsRef.current;

      if (shouldAppend) {
        lastAppendedCloudTsRef.current = updatedAt;
      }

      ingestSnapshot(snap, shouldAppend, updatedAt);
    },
    [ingestSnapshot],
  );

  const loadCloudHistory = useCallback(
    async (range: HistoryRange) => {
      if (!cloudConfigured) return;
      const reqId = ++historyReqIdRef.current;
      setHistoryLoading(true);
      try {
        const points = await fetchCloudHistory(deviceId, range);
        if (reqId !== historyReqIdRef.current) return;
        setHistory(points);
        if (range === 'live' && points.length > 0) {
          lastAppendedCloudTsRef.current = Math.max(
            lastAppendedCloudTsRef.current,
            points[points.length - 1].timestamp,
          );
        }
      } catch (err) {
        if (reqId !== historyReqIdRef.current) return;
        setLastError(err instanceof Error ? err.message : 'Failed to load cloud history');
      } finally {
        if (reqId === historyReqIdRef.current) {
          setHistoryLoading(false);
        }
      }
    },
    [cloudConfigured, deviceId],
  );

  const syncCloudOnce = useCallback(
    async (force = false) => {
      if (!cloudConfigured) {
        setLastError('Supabase env vars are not configured yet (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY).');
        return;
      }
      if ((!force && pausedRef.current) || cloudFetchingRef.current) return;

      cloudFetchingRef.current = true;
      const started = performance.now();
      try {
        const res = await fetchCloudSnapshot(deviceId);
        const rtt = Math.max(1, Math.round(performance.now() - started));
        setFailCount(0);
        recordLatency(rtt);

        cloudStateRowRef.current = res.stateRow;
        cloudConfigRowRef.current = res.configRow;

        if (res.stateRow) {
          setLastError(null);
          applyCloudRows(res.stateRow, res.configRow, true);
        } else {
          setCloudDiagnostics((prev) => ({
            ...prev,
            deviceUpdatedAt: null,
            configVersion: res.configVersion,
          }));
          setLastError(`Connected to Supabase — waiting for ESP32 "${deviceId}" to send its first reading.`);
        }
      } catch (err) {
        setFailCount((c) => c + 1);
        setLastError(err instanceof Error ? err.message : 'Supabase sync error');
        setLinkDiagnostics((prev) => ({
          ...prev,
          totalPolls: prev.totalPolls + 1,
          failedPolls: prev.failedPolls + 1,
          consecutiveFailures: prev.consecutiveFailures + 1,
        }));
      } finally {
        cloudFetchingRef.current = false;
      }
    },
    [cloudConfigured, deviceId, recordLatency, applyCloudRows],
  );

  const pollOnce = useCallback(
    async (force = false) => {
      if (connectionMode === 'cloud') {
        await syncCloudOnce(force);
        if (force && historyRangeRef.current !== 'live') {
          await loadCloudHistory(historyRangeRef.current);
        }
        return;
      }

      if ((!force && paused) || pollingRef.current) return;
      if (connectionMode === 'sandbox') {
        const snap = buildSandboxSnapshot(sandboxRef.current, true);
        setFailCount(0);
        setLastError(null);
        recordLatency(18 + Math.round(Math.random() * 9));
        ingestSnapshot(snap, true);
        return;
      }

      pollingRef.current = true;
      const started = performance.now();
      try {
        const data = await fetchEsp32Telemetry(connectionMode, directUrl);
        const rtt = Math.max(1, Math.round(performance.now() - started));
        setFailCount(0);
        setLastError(null);
        recordLatency(rtt);
        ingestSnapshot(data, true);
      } catch (err) {
        setFailCount((c) => c + 1);
        setLastError(err instanceof Error ? err.message : 'Network error');
        setLinkDiagnostics((prev) => ({
          ...prev,
          totalPolls: prev.totalPolls + 1,
          failedPolls: prev.failedPolls + 1,
          consecutiveFailures: prev.consecutiveFailures + 1,
        }));
      } finally {
        pollingRef.current = false;
      }
    },
    [
      connectionMode,
      paused,
      directUrl,
      syncCloudOnce,
      loadCloudHistory,
      buildSandboxSnapshot,
      ingestSnapshot,
      recordLatency,
    ],
  );

  // Cloud Realtime + safety resync + staleness ticker
  useEffect(() => {
    if (connectionMode !== 'cloud') return;
    if (!cloudConfigured) {
      setLastError('Supabase env vars are not configured yet (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY).');
      return;
    }

    void syncCloudOnce(true);
    void loadCloudHistory(historyRangeRef.current);

    const unsubscribe = subscribeCloudDevice(deviceId, {
      onStateChange: (row) => {
        cloudStateRowRef.current = row;
        if (pausedRef.current) return;
        setFailCount(0);
        setLastError(null);
        setLinkDiagnostics((prev) => ({
          ...prev,
          lastSuccessAt: Date.now(),
          consecutiveFailures: 0,
        }));
        applyCloudRows(row, cloudConfigRowRef.current, true);
      },
      onConfigChange: (row) => {
        cloudConfigRowRef.current = row;
        setCloudDiagnostics((prev) => ({
          ...prev,
          configVersion: row.config_version,
        }));
        if (!pausedRef.current && cloudStateRowRef.current) {
          applyCloudRows(cloudStateRowRef.current, row, false);
        }
      },
      onStatus: (state) => {
        setCloudDiagnostics((prev) => ({ ...prev, realtimeState: state }));
      },
    });

    const resyncId = window.setInterval(() => {
      if (!pausedRef.current) {
        void syncCloudOnce(false);
      }
    }, CLOUD_RESYNC_INTERVAL_MS);

    const clockId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);

    return () => {
      unsubscribe();
      window.clearInterval(resyncId);
      window.clearInterval(clockId);
    };
  }, [connectionMode, cloudConfigured, deviceId, syncCloudOnce, loadCloudHistory, applyCloudRows]);

  // Local LAN (proxy / direct) & Sandbox 2s polling loop
  useEffect(() => {
    if (connectionMode === 'cloud') return;
    void pollOnce();
    const id = window.setInterval(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [connectionMode, pollOnce]);

  useEffect(() => {
    return () => {
      if (autoRainTimerRef.current) window.clearTimeout(autoRainTimerRef.current);
    };
  }, []);

  const setHistoryRange = useCallback(
    (range: HistoryRange) => {
      setHistoryRangeState(range);
      historyRangeRef.current = range;
      if (connectionMode === 'cloud' && cloudConfigured) {
        void loadCloudHistory(range);
      }
    },
    [connectionMode, cloudConfigured, loadCloudHistory],
  );

  const updateSandboxValues = useCallback(
    (patch: Partial<Pick<SandboxState, 'v12Pct' | 'v20Pct' | 'lux' | 'bh1750Ok'>>) => {
      setActivePreset(null);
      const prev = sandboxRef.current;
      const next: SandboxState = {
        ...prev,
        ...patch,
        v20RawOverride: patch.v20Pct !== undefined ? undefined : prev.v20RawOverride,
      };
      sandboxRef.current = next;
      setSandbox(next);
      const snap = buildSandboxSnapshot(next, false);
      prevAvgMoistureRef.current = (snap.v1_2.percent + snap.v2_0.percent) / 2;
      setLatest(snap);
    },
    [buildSandboxSnapshot],
  );

  const applySandboxPreset = useCallback(
    (presetId: SandboxPresetId) => {
      const preset = SANDBOX_PRESETS[presetId];
      setActivePreset(presetId);
      if (connectionMode !== 'sandbox') {
        setConnectionModeState('sandbox');
        setFailCount(0);
        setLastError(null);
        setHistoryRangeState('live');
        historyRangeRef.current = 'live';
        latencySamplesRef.current = [];
        setLinkDiagnostics({
          latencyMs: null,
          avgLatencyMs: null,
          lastSuccessAt: null,
          totalPolls: 0,
          failedPolls: 0,
          consecutiveFailures: 0,
        });
        try {
          localStorage.setItem(STORAGE_MODE_KEY, 'sandbox');
        } catch {
          // ignore
        }
      }
      clearAutoRain();
      setManualRain(Boolean(preset.rain));
      const next: SandboxState = {
        ...sandboxRef.current,
        v12Pct: preset.v12Pct,
        v20Pct: preset.v20Pct,
        v20RawOverride: preset.v20RawOverride,
        lux: preset.lux,
        bh1750Ok: preset.bh1750Ok,
      };
      sandboxRef.current = next;
      setSandbox(next);
      const snap = buildSandboxSnapshot(next, false);
      prevAvgMoistureRef.current = (snap.v1_2.percent + snap.v2_0.percent) / 2;
      setLatest(snap);
      setHistory(createSeededHistory(next));
    },
    [connectionMode, buildSandboxSnapshot, clearAutoRain],
  );

  const calibrate = useCallback(
    async (payload: CalibrateRequest, pin?: string): Promise<CalibrateResponse> => {
      if (connectionMode === 'sandbox') {
        const cur = sandboxRef.current;
        const next: SandboxState = payload.reset
          ? { ...cur, ...FACTORY_DEFAULTS }
          : {
              ...cur,
              v12Dry: payload.v1_2?.dry ?? cur.v12Dry,
              v12Wet: payload.v1_2?.wet ?? cur.v12Wet,
              v20Dry: payload.v2_0?.dry ?? cur.v20Dry,
              v20Wet: payload.v2_0?.wet ?? cur.v20Wet,
              alertThreshold: payload.alert_threshold ?? cur.alertThreshold,
            };

        const rawList = [next.v12Dry, next.v12Wet, next.v20Dry, next.v20Wet];
        if (rawList.some((v) => !Number.isFinite(v) || v < 0 || v > 4095)) {
          throw new Error('Raw ADC calibration values must be between 0 and 4095.');
        }
        if (next.v12Dry === next.v12Wet || next.v20Dry === next.v20Wet) {
          throw new Error('Dry and Wet raw ADC values cannot be equal for the same sensor.');
        }
        if (!Number.isFinite(next.alertThreshold) || next.alertThreshold < 0 || next.alertThreshold > 100) {
          throw new Error('Alert threshold must be between 0 and 100%.');
        }

        sandboxRef.current = next;
        setSandbox(next);
        try {
          localStorage.setItem(
            STORAGE_SANDBOX_CAL_KEY,
            JSON.stringify({
              v12Dry: next.v12Dry,
              v12Wet: next.v12Wet,
              v20Dry: next.v20Dry,
              v20Wet: next.v20Wet,
              alertThreshold: next.alertThreshold,
            }),
          );
        } catch {
          // ignore
        }

        const snap = buildSandboxSnapshot(next, false);
        setLatest(snap);
        return {
          ok: true,
          v1_2: { dry: next.v12Dry, wet: next.v12Wet },
          v2_0: { dry: next.v20Dry, wet: next.v20Wet },
          alert_threshold: next.alertThreshold,
        };
      }

      const body =
        connectionMode === 'cloud'
          ? await postCloudCalibration(deviceId, payload, pin)
          : await postEsp32Calibration(connectionMode, directUrl, payload);

      if (connectionMode === 'cloud') {
        const nowIso = new Date().toISOString();
        cloudConfigRowRef.current = {
          device_id: deviceId,
          v12_dry: body.v1_2.dry,
          v12_wet: body.v1_2.wet,
          v20_dry: body.v2_0.dry,
          v20_wet: body.v2_0.wet,
          alert_threshold: body.alert_threshold,
          config_version: body.config_version ?? (cloudConfigRowRef.current?.config_version ?? 1) + 1,
          updated_at: nowIso,
        };
        setCloudDiagnostics((prev) => ({
          ...prev,
          configVersion: cloudConfigRowRef.current?.config_version ?? prev.configVersion,
        }));
      }

      setLatest((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          alert_threshold: body.alert_threshold,
          v1_2: {
            ...prev.v1_2,
            dry: body.v1_2.dry,
            wet: body.v1_2.wet,
            percent: mapRawToPercent(prev.v1_2.raw, body.v1_2.dry, body.v1_2.wet),
          },
          v2_0: {
            ...prev.v2_0,
            dry: body.v2_0.dry,
            wet: body.v2_0.wet,
            percent: mapRawToPercent(prev.v2_0.raw, body.v2_0.dry, body.v2_0.wet),
          },
        };
      });

      if (!paused && connectionMode !== 'cloud') {
        void pollOnce();
      }
      return body;
    },
    [connectionMode, deviceId, directUrl, paused, pollOnce, buildSandboxSnapshot],
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    lastAppendedCloudTsRef.current = 0;
  }, []);

  const connectionStatus: ConnectionStatus =
    connectionMode === 'cloud'
      ? computeCloudConnectionStatus(cloudDiagnostics.deviceUpdatedAt, nowTick, failCount, paused)
      : connectionMode === 'sandbox'
        ? paused
          ? 'paused'
          : 'sandbox'
        : paused
          ? 'paused'
          : (failCount >= 1 && !latest) || failCount >= 2
            ? 'reconnecting'
            : latest
              ? 'live'
              : 'connecting';

  const rainActive = manualRain || autoRainActive;

  return {
    connectionMode,
    setConnectionMode,
    directUrl,
    setDirectUrl,
    connectionStatus,
    failCount,
    lastError,
    linkDiagnostics,
    cloudDiagnostics,
    cloudConfigured,
    latest,
    history,
    historyRange,
    setHistoryRange,
    historyLoading,
    paused,
    setPaused,
    clearHistory,
    pollOnce,
    calibrate,
    sandbox,
    activePreset,
    updateSandboxValues,
    applySandboxPreset,
    manualRain,
    setManualRain,
    autoRainActive,
    rainActive,
  };
}
