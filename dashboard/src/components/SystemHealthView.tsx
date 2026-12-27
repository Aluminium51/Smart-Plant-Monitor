import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Droplets,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Wifi,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  CloudDiagnostics,
  ConnectionMode,
  HealthSeverity,
  LinkDiagnostics,
  ProbeData,
  TelemetrySnapshot,
} from '../types';
import type { OverallHealthReport, SensorDiagnostic } from '../utils/sensorHealth';
import { clamp, classifyLux, formatLuxValue, formatUptime } from '../utils/sensorFormat';

interface SystemHealthViewProps {
  latest: TelemetrySnapshot | null;
  connectionMode: ConnectionMode;
  directUrl: string;
  linkDiagnostics: LinkDiagnostics;
  cloudDiagnostics?: CloudDiagnostics;
  health: OverallHealthReport;
  onRefresh: () => void;
  onOpenConnection: () => void;
  onOpenCalibrate: () => void;
}

function severityBadgeClass(sev: HealthSeverity): string {
  if (sev === 'healthy') return 'border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]';
  if (sev === 'warning') return 'border-[var(--lux-border)] bg-[var(--lux-soft)] text-[var(--lux)]';
  if (sev === 'error') return 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]';
  return 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]';
}

export function WifiSignalBars({
  bars,
  severity,
}: {
  bars: 0 | 1 | 2 | 3 | 4;
  severity: HealthSeverity;
}) {
  const activeColor =
    severity === 'healthy'
      ? 'bg-[var(--v12)]'
      : severity === 'warning'
        ? 'bg-[var(--lux)]'
        : 'bg-[var(--danger)]';
  const heights = ['h-1.5', 'h-2.5', 'h-3.5', 'h-4'];

  return (
    <span className="inline-flex items-end gap-0.5" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={h}
          className={`w-1 rounded-sm transition-colors ${h} ${
            i < bars ? activeColor : 'bg-[var(--border-strong)] opacity-45'
          }`}
        />
      ))}
    </span>
  );
}

/** Visual 0..4095 ADC calibration span bar so users immediately see live Raw ADC vs Wet/Dry bounds */
function AdcSpanMiniBar({
  probe,
  color,
  severity,
}: {
  probe: ProbeData | undefined;
  color: string;
  severity: HealthSeverity;
}) {
  if (!probe) return null;
  const low = Math.min(probe.wet, probe.dry);
  const high = Math.max(probe.wet, probe.dry);
  const leftPct = clamp((low / 4095) * 100, 0, 100);
  const widthPct = clamp(((high - low) / 4095) * 100, 2, 100 - leftPct);
  const rawPct = clamp((probe.raw / 4095) * 100, 0, 100);
  const markerColor =
    severity === 'error' ? 'var(--danger)' : severity === 'warning' ? 'var(--lux)' : color;

  return (
    <div className="mt-3 space-y-1">
      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)] tnum">
        <span>0</span>
        <span>Cal span {low}–{high}</span>
        <span>4095</span>
      </div>
      <div className="relative h-2 rounded-full bg-[var(--bg-recessed)]">
        <div
          className="absolute inset-y-0 rounded-full opacity-45"
          style={{ left: `${leftPct}%`, width: `${widthPct}%`, backgroundColor: color }}
        />
        <div
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-elevated-solid)] shadow"
          style={{
            left: `${rawPct}%`,
            backgroundColor: markerColor,
            transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </div>
    </div>
  );
}

function formatAgeSeconds(lastSuccessAt: number | null, nowMs: number): string {
  if (!lastSuccessAt) return 'Not synced yet';
  const sec = Math.max(0, Math.floor((nowMs - lastSuccessAt) / 1000));
  if (sec <= 1) return 'Updated just now';
  if (sec < 60) return `Updated ${sec}s ago`;
  return `Updated ${Math.floor(sec / 60)}m ago`;
}

export function SystemHealthView({
  latest,
  connectionMode,
  directUrl,
  linkDiagnostics,
  cloudDiagnostics,
  health,
  onRefresh,
  onOpenConnection,
  onOpenCalibrate,
}: SystemHealthViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [pinoutOpen, setPinoutOpen] = useState(health.severity === 'error');
  const pinoutRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 500);
  };

  const openWiringCheck = () => {
    setPinoutOpen(true);
    window.setTimeout(() => {
      pinoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
  };

  const sys = latest?.system;
  const successRate =
    linkDiagnostics.totalPolls > 0
      ? Math.round(
          ((linkDiagnostics.totalPolls - linkDiagnostics.failedPolls) / linkDiagnostics.totalPolls) *
            1000,
        ) / 10
      : null;

  const routeLabel =
    connectionMode === 'cloud'
      ? `Supabase Cloud (${cloudDiagnostics?.realtimeState === 'subscribed' ? 'Realtime' : 'HTTPS'})`
      : connectionMode === 'proxy'
        ? 'Local PC Proxy (/api)'
        : connectionMode === 'direct'
          ? directUrl || 'Direct URL'
          : 'Sandbox Simulator';

  const lastHeartbeatAt =
    connectionMode === 'cloud'
      ? (cloudDiagnostics?.deviceUpdatedAt ?? linkDiagnostics.lastSuccessAt)
      : linkDiagnostics.lastSuccessAt;

  const bannerStyle =
    health.severity === 'healthy'
      ? 'border-[var(--v12-border)] bg-[var(--v12-soft)]'
      : health.severity === 'warning'
        ? 'border-[var(--lux-border)] bg-[var(--lux-soft)]'
        : health.severity === 'error'
          ? 'border-[var(--danger-border)] bg-[var(--danger-soft)]'
          : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]';

  const BannerIcon =
    health.severity === 'healthy'
      ? ShieldCheck
      : health.severity === 'warning'
        ? AlertTriangle
        : ShieldAlert;

  const bannerIconColor =
    health.severity === 'healthy'
      ? 'text-[var(--v12)]'
      : health.severity === 'warning'
        ? 'text-[var(--lux)]'
        : health.severity === 'error'
          ? 'text-[var(--danger)]'
          : 'text-[var(--text-secondary)]';

  const luxInfo = classifyLux(latest?.lux ?? null, latest?.bh1750_ok ?? false);

  // Map RSSI (-90..-30 dBm) to 0..100% scale position
  const rssiScalePct =
    latest && latest.rssi !== 0 ? clamp(((latest.rssi + 90) / 60) * 100, 2, 98) : 0;

  const heapBarColor =
    sys && sys.free_heap_kb < 40
      ? 'bg-[var(--danger)]'
      : sys && sys.free_heap_kb < 90
        ? 'bg-[var(--lux)]'
        : 'bg-[var(--v12)]';

  const renderSensorAction = (diag: SensorDiagnostic) => {
    if (diag.action === 'calibrate') {
      return (
        <button
          type="button"
          onClick={onOpenCalibrate}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
        >
          <Sliders className="h-3.5 w-3.5" />
          Open Calibrate
        </button>
      );
    }
    if (diag.action === 'wiring') {
      return (
        <button
          type="button"
          onClick={openWiringCheck}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
        >
          <Cable className="h-3.5 w-3.5" />
          Check Pinout
        </button>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      {/* 1. Overall System Health Verdict Banner */}
      <section className={`rounded-2xl border p-4 backdrop-blur-xl sm:p-5 ${bannerStyle}`} aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated-solid)] ${bannerIconColor}`}
            >
              <BannerIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                  {health.headline}
                </h2>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated-solid)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] tnum">
                  {formatAgeSeconds(lastHeartbeatAt, nowMs)}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">{health.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh Now
            </button>
            <button
              type="button"
              onClick={onOpenConnection}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary-bg)] px-3.5 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Connection
            </button>
          </div>
        </div>
      </section>

      {/* 2. ESP32 Controller & Connectivity Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Wi-Fi & Network Card */}
        <section className="hud-panel rounded-2xl p-4 sm:p-5" aria-labelledby="wifiHealthTitle">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-[var(--v20)]" />
              <h3 id="wifiHealthTitle" className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Wi-Fi &amp; Network Connectivity
              </h3>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${severityBadgeClass(health.esp32.wifi.severity)}`}
            >
              {health.esp32.wifi.label}
            </span>
          </div>

          <div className="hud-inset mb-4 rounded-xl px-3.5 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <WifiSignalBars bars={health.esp32.wifi.bars} severity={health.esp32.wifi.severity} />
                <div>
                  <div className="font-display text-lg font-semibold text-[var(--text-primary)] tnum">
                    {latest ? `${latest.rssi} dBm` : '-- dBm'}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{health.esp32.wifi.advice}</p>
                </div>
              </div>
            </div>
            {/* RSSI Signal Spectrum Scale (-90 to -30 dBm) */}
            <div className="mt-3 space-y-1">
              <div className="relative grid h-2 grid-cols-4 gap-0.5 rounded-full bg-[var(--border-hairline)] p-0.5">
                <div className="rounded-l-full bg-rose-500/55" />
                <div className="bg-amber-400/55" />
                <div className="bg-emerald-500/55" />
                <div className="rounded-r-full bg-emerald-400/85" />
                {latest && latest.rssi !== 0 && (
                  <div
                    className="absolute -top-0.5 bottom-[-2px] w-1.5 -translate-x-1/2 rounded-full border border-[var(--bg-elevated-solid)] bg-[var(--text-primary)] shadow"
                    style={{
                      left: `${rssiScalePct}%`,
                      transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                )}
              </div>
              <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)] tnum">
                <span>-90 dBm</span>
                <span>-75</span>
                <span>-60</span>
                <span>-30 dBm</span>
              </div>
            </div>
          </div>

          <div className="hud-inset grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl text-xs">
            <div className="p-3">
              <div className="text-[var(--text-muted)]">Wi-Fi Network</div>
              <div className="mt-1 truncate font-mono font-medium text-[var(--text-primary)]">
                {sys?.ssid || '2.4 GHz LAN'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[var(--text-muted)]">ESP32 IP Address</div>
              <div className="mt-1 truncate font-mono font-medium text-[var(--text-primary)] tnum">
                {sys?.ip || 'Flash latest firmware'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[var(--text-muted)]">Local Hostname</div>
              <div className="mt-1 truncate font-mono font-medium text-[var(--text-primary)]">
                {sys?.hostname || 'smartplant.local'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[var(--text-muted)]">Dashboard Route</div>
              <div className="mt-1 truncate font-mono font-medium text-[var(--text-primary)]" title={routeLabel}>
                {routeLabel}
              </div>
            </div>
          </div>
        </section>

        {/* ESP32 Controller & API Link Card */}
        <section className="hud-panel rounded-2xl p-4 sm:p-5" aria-labelledby="mcuHealthTitle">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[var(--v12)]" />
              <h3 id="mcuHealthTitle" className="font-display text-sm font-semibold text-[var(--text-primary)]">
                ESP32 Controller &amp; Link
              </h3>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${severityBadgeClass(health.esp32.severity)}`}
            >
              {health.esp32.statusLabel}
            </span>
          </div>

          <div className="hud-inset grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl text-xs">
            <div className="p-3">
              <div className="text-[var(--text-muted)]">Device Uptime</div>
              <div className="mt-1 font-display text-base font-semibold text-[var(--text-primary)] tnum">
                {formatUptime(latest?.uptime_s)}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[var(--text-muted)]">
                {connectionMode === 'cloud' ? 'Cloud Sync RTT' : 'API Response Ping'}
              </div>
              <div className="mt-1 font-display text-base font-semibold text-[var(--text-primary)] tnum">
                {linkDiagnostics.latencyMs !== null ? `${linkDiagnostics.latencyMs} ms` : '--'}
                {linkDiagnostics.avgLatencyMs !== null && (
                  <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--text-muted)]">
                    avg {linkDiagnostics.avgLatencyMs}
                  </span>
                )}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[var(--text-muted)]">Link Reliability</div>
              <div className="mt-1 font-display text-base font-semibold text-[var(--text-primary)] tnum">
                {successRate !== null ? `${successRate}%` : '--'}
                <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--text-muted)]">
                  ({linkDiagnostics.failedPolls} drops)
                </span>
              </div>
            </div>
            <div className="p-3">
              <div className="text-[var(--text-muted)]">Last Boot Reason</div>
              <div
                className={`mt-1 truncate font-display text-sm font-semibold ${
                  health.esp32.bootWarning ? 'text-[var(--lux)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {sys?.reset_reason || 'Pending FW update'}
              </div>
            </div>
          </div>

          {/* ESP32 Free Heap RAM Bar */}
          <div className="hud-inset mt-3 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                ESP32 Memory (RAM){sys ? ` · ${sys.chip_model} @ ${sys.cpu_mhz} MHz` : ''}
              </span>
              <span className="font-mono font-medium text-[var(--text-primary)] tnum">
                {sys ? `${sys.free_heap_kb} / ${sys.total_heap_kb} KB free` : 'Flash latest FW'}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border-hairline)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${heapBarColor}`}
                style={{
                  width: `${
                    health.esp32.heapUsedPct !== null ? clamp(health.esp32.heapUsedPct, 4, 100) : 0
                  }%`,
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {sys
                ? `${health.esp32.heapUsedPct}% used${
                    sys.cloud_enabled
                      ? sys.cloud_ok
                        ? ` · Cloud sync OK (HTTP ${sys.cloud_http_code ?? 200})`
                        : ` · Cloud sync error (HTTP ${sys.cloud_http_code ?? -1})`
                      : ' · UI offloaded to React + Vite keeps ESP32 heap abundant.'
                  }`
                : 'Run "pio run -t upload" to stream live ESP32 heap RAM, IP, SSID, and boot diagnostics.'}
            </p>
          </div>
        </section>
      </div>

      {/* 3. Connected Sensors Health Cards */}
      <section aria-labelledby="sensorsDiagTitle" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="sensorsDiagTitle" className="font-display text-base font-semibold text-[var(--text-primary)]">
            Connected Sensors (3)
          </h3>
          {health.highDriftWarning && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lux-border)] bg-[var(--lux-soft)] px-3 py-1 text-xs font-medium text-[var(--lux)]">
              <AlertTriangle className="h-3.5 w-3.5" />
              High drift between v1.2 &amp; v2.0 ({health.driftPct.toFixed(1)}%) — verify depth or calibrate
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Moisture v1.2 Card */}
          <article className="hud-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]">
                    <Droplets className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {health.v12.name}
                    </h4>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">{health.v12.pinLabel}</p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${severityBadgeClass(health.v12.severity)}`}
                >
                  {health.v12.statusLabel}
                </span>
              </div>

              <div className="hud-inset mt-4 grid grid-cols-3 divide-x divide-[var(--border-hairline)] overflow-hidden rounded-xl text-center">
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Moisture</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {latest ? `${latest.v1_2.percent.toFixed(1)}%` : '--'}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Raw ADC</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {latest ? latest.v1_2.raw : '----'}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Est. Volt</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {health.v12.voltageText ?? '--'}
                  </div>
                </div>
              </div>

              <AdcSpanMiniBar probe={latest?.v1_2} color="var(--v12)" severity={health.v12.severity} />

              <div className="mt-3.5 space-y-1">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{health.v12.summary}</div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{health.v12.detail}</p>
              </div>
            </div>

            {health.v12.action && <div className="mt-4">{renderSensorAction(health.v12)}</div>}
          </article>

          {/* Moisture v2.0 Card */}
          <article className="hud-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--v20-border)] bg-[var(--v20-soft)] text-[var(--v20)]">
                    <Droplets className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {health.v20.name}
                    </h4>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">{health.v20.pinLabel}</p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${severityBadgeClass(health.v20.severity)}`}
                >
                  {health.v20.statusLabel}
                </span>
              </div>

              <div className="hud-inset mt-4 grid grid-cols-3 divide-x divide-[var(--border-hairline)] overflow-hidden rounded-xl text-center">
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Moisture</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {latest ? `${latest.v2_0.percent.toFixed(1)}%` : '--'}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Raw ADC</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {latest ? latest.v2_0.raw : '----'}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Est. Volt</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {health.v20.voltageText ?? '--'}
                  </div>
                </div>
              </div>

              <AdcSpanMiniBar probe={latest?.v2_0} color="var(--v20)" severity={health.v20.severity} />

              <div className="mt-3.5 space-y-1">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{health.v20.summary}</div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{health.v20.detail}</p>
              </div>
            </div>

            {health.v20.action && <div className="mt-4">{renderSensorAction(health.v20)}</div>}
          </article>

          {/* BH1750 Light Sensor Card */}
          <article className="hud-panel flex flex-col justify-between rounded-2xl p-4 sm:p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--lux-border)] bg-[var(--lux-soft)] text-[var(--lux)]">
                    <Sun className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {health.bh1750.name}
                    </h4>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">{health.bh1750.pinLabel}</p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${severityBadgeClass(health.bh1750.severity)}`}
                >
                  {health.bh1750.statusLabel}
                </span>
              </div>

              <div className="hud-inset mt-4 grid grid-cols-3 divide-x divide-[var(--border-hairline)] overflow-hidden rounded-xl text-center">
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Light</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                    {latest?.bh1750_ok && latest.lux !== null ? `${formatLuxValue(latest.lux)}` : 'Off'}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Zone</div>
                  <div className="mt-0.5 truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                    {latest ? luxInfo.label : '--'}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">Address</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">0x23</div>
                </div>
              </div>

              {/* I2C Pull-Up Bus Line Diagnostics */}
              <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[10px]">
                <div
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${
                    sys
                      ? sys.i2c_sda_ok
                        ? 'border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]'
                        : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-muted)]'
                  }`}
                >
                  <span>SDA · GPIO 21</span>
                  <span className="font-semibold">{sys ? (sys.i2c_sda_ok ? 'HIGH OK' : 'LOW') : '--'}</span>
                </div>
                <div
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${
                    sys
                      ? sys.i2c_scl_ok
                        ? 'border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]'
                        : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-muted)]'
                  }`}
                >
                  <span>SCL · GPIO 22</span>
                  <span className="font-semibold">{sys ? (sys.i2c_scl_ok ? 'HIGH OK' : 'LOW') : '--'}</span>
                </div>
              </div>

              <div className="mt-3.5 space-y-1">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{health.bh1750.summary}</div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {health.bh1750.detail}
                  {sys && sys.bh1750_retries > 0 && ` (${sys.bh1750_retries} auto-recovery retries)`}
                </p>
              </div>
            </div>

            {health.bh1750.action && <div className="mt-4">{renderSensorAction(health.bh1750)}</div>}
          </article>
        </div>
      </section>

      {/* 4. Collapsible Hardware Pinout Quick-Check */}
      <section ref={pinoutRef} className="hud-panel overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => setPinoutOpen((o) => !o)}
          aria-expanded={pinoutOpen}
          className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left transition hover:bg-[var(--bg-hover)] sm:px-5"
        >
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--v20)]" />
            <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Verified ESP32 Wiring Quick-Check
            </span>
          </div>
          {pinoutOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
          )}
        </button>

        <AnimatePresence initial={false}>
          {pinoutOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-[var(--border-hairline)]"
            >
              <div className="grid grid-cols-1 gap-2.5 p-4 text-xs sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                  <div className="font-semibold text-[var(--text-primary)]">Power Rails</div>
                  <p className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                    3.3V &amp; common GND only
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">Never wire sensors to 5V / VIN.</p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                  <div className="font-semibold text-[var(--v12)]">Moisture v1.2</div>
                  <p className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                    AOUT → GPIO 34 (ADC1)
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">Pin order: GND · VCC · AOUT</p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                  <div className="font-semibold text-[var(--v20)]">Moisture v2.0</div>
                  <p className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                    AOUT → GPIO 35 (ADC1)
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">Pin order: GND · VCC · AOUT</p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                  <div className="font-semibold text-[var(--lux)]">BH1750FVI (0x23)</div>
                  <p className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">
                    SDA → GPIO 21 · SCL → GPIO 22
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--v12)]" />
                    Leave ADDR unconnected &amp; taped
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
