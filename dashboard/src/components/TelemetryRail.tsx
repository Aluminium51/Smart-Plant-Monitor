import { ArrowUpRight, Cpu, Droplets, Sun, TriangleAlert } from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  YAxis,
} from 'recharts';
import type { HealthSeverity, HistoryPoint, LinkDiagnostics, ProbeFocus, TelemetrySnapshot } from '../types';
import type { OverallHealthReport } from '../utils/sensorHealth';
import { clamp, classifyLux, formatLuxValue } from '../utils/sensorFormat';
import { WifiSignalBars } from './SystemHealthView';

interface TelemetryRailProps {
  latest: TelemetrySnapshot | null;
  history: HistoryPoint[];
  health: OverallHealthReport;
  linkDiagnostics: LinkDiagnostics;
  focusedProbe: ProbeFocus;
  onSelectProbe: (probe: ProbeFocus) => void;
  onOpenAnalytics: () => void;
  onOpenSystem: () => void;
}

function statusDotClass(sev: HealthSeverity): string {
  if (sev === 'healthy') return 'bg-emerald-400';
  if (sev === 'warning') return 'bg-amber-400';
  if (sev === 'error') return 'bg-rose-400';
  return 'bg-slate-400';
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Bespoke 240-degree orbital instrumentation moisture gauge displaying exact decimal
 * moisture, perimeter degree ticks, live coral threshold notch, and animated endpoint pip.
 */
function PrecisionMoistureGauge({
  percent,
  threshold,
  color,
  isDry,
  loading,
}: {
  percent: number;
  threshold: number;
  color: string;
  isDry: boolean;
  loading: boolean;
}) {
  const safe = clamp(percent, 0, 100);
  const safeThr = clamp(threshold, 0, 100);
  const cx = 46;
  const cy = 44;
  const r = 34;
  const startAngle = -120;
  const sweep = 240;

  const trackPath = describeArc(cx, cy, r, startAngle, startAngle + sweep);
  const activeEnd = startAngle + (sweep * Math.max(0.5, safe)) / 100;
  const activePath = describeArc(cx, cy, r, startAngle, activeEnd);
  const tipPos = polarToCartesian(cx, cy, r, activeEnd);

  const thrAngle = startAngle + (sweep * safeThr) / 100;
  const thrInner = polarToCartesian(cx, cy, r - 4.8, thrAngle);
  const thrOuter = polarToCartesian(cx, cy, r + 4.8, thrAngle);

  const strokeColor = isDry ? 'var(--danger)' : color;

  return (
    <svg width="92" height="82" viewBox="0 0 92 82" className="shrink-0" aria-hidden="true">
      {/* Perimeter calibration degree ticks */}
      {Array.from({ length: 11 }, (_, idx) => {
        const ang = startAngle + (sweep * idx) / 10;
        const p1 = polarToCartesian(cx, cy, r + 5.5, ang);
        const p2 = polarToCartesian(cx, cy, r + (idx % 5 === 0 ? 8.8 : 7.2), ang);
        return (
          <line
            key={idx}
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="var(--border-strong)"
            strokeWidth={idx % 5 === 0 ? '1.3' : '0.9'}
            strokeLinecap="round"
            opacity={idx % 5 === 0 ? 0.75 : 0.42}
          />
        );
      })}

      {/* Background arc track */}
      <path
        d={trackPath}
        fill="none"
        stroke="var(--border-hairline)"
        strokeWidth="5.8"
        strokeLinecap="round"
      />

      {/* Active telemetry fill arc */}
      {!loading && safe > 0 && (
        <path
          d={activePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="5.8"
          strokeLinecap="round"
        />
      )}

      {/* Live coral threshold marker notch */}
      <line
        x1={thrInner.x}
        y1={thrInner.y}
        x2={thrOuter.x}
        y2={thrOuter.y}
        stroke="var(--danger)"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.88"
      />

      {/* Active endpoint indicator pip */}
      {!loading && safe > 0 && (
        <circle
          cx={tipPos.x}
          cy={tipPos.y}
          r="3.4"
          fill="var(--bg-elevated-solid)"
          stroke={strokeColor}
          strokeWidth="2.1"
        />
      )}

      {/* Single authoritative moisture percentage readout (zero duplication) */}
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fill="var(--text-primary)"
        fontFamily="Sora, system-ui, sans-serif"
        fontSize="14.5"
        fontWeight="600"
        className="tnum"
      >
        {loading ? '--' : `${safe.toFixed(1)}%`}
      </text>
      <text
        x={cx}
        y={cy + 17.5}
        textAnchor="middle"
        fill={isDry && !loading ? 'var(--danger)' : 'var(--text-muted)'}
        fontFamily="JetBrains Mono, monospace"
        fontSize="8.5"
        fontWeight="600"
      >
        {loading ? 'SYNC' : isDry ? 'DRY' : 'OK'}
      </text>
    </svg>
  );
}

export function TelemetryRail({
  latest,
  history,
  health,
  linkDiagnostics,
  focusedProbe,
  onSelectProbe,
  onOpenAnalytics,
  onOpenSystem,
}: TelemetryRailProps) {
  const loading = latest === null;
  const thr = latest?.alert_threshold ?? 30;
  const p12 = latest?.v1_2.percent ?? 0;
  const p20 = latest?.v2_0.percent ?? 0;
  const dry12 = latest ? p12 < thr : false;
  const dry20 = latest ? p20 < thr : false;

  const driftPct = latest ? Math.abs(p12 - p20) : 0;
  const driftRaw = latest ? Math.abs(latest.v1_2.raw - latest.v2_0.raw) : 0;
  const driftDirection = !latest
    ? 'Waiting'
    : driftPct < 0.8
      ? 'Aligned'
      : p12 > p20
        ? 'v1.2 higher'
        : 'v2.0 higher';

  const minPin = Math.min(clamp(p12, 0, 100), clamp(p20, 0, 100));
  const maxPin = Math.max(clamp(p12, 0, 100), clamp(p20, 0, 100));

  const luxOk = latest ? latest.bh1750_ok && latest.lux !== null : true;
  const luxInfo = classifyLux(latest?.lux ?? null, luxOk);
  const recentHistory = history.slice(-36);

  return (
    <div className="flex flex-col gap-3.5">
      {/* 1. Dual-Probe Moisture Comparison Panel */}
      <section className="hud-panel rounded-2xl p-4" aria-labelledby="moistureTitle">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[var(--v20)]" />
            <h2 id="moistureTitle" className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Soil Moisture Probes
            </h2>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tnum ${
              dry12 || dry20
                ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                : 'border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]'
            }`}
          >
            Alert &lt; {thr}%
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {/* Probe v1.2 */}
          <button
            type="button"
            onClick={() => onSelectProbe(focusedProbe === 'v1_2' ? 'none' : 'v1_2')}
            aria-pressed={focusedProbe === 'v1_2'}
            className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
              focusedProbe === 'v1_2'
                ? 'border-[var(--v12-border)] bg-[var(--v12-soft)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <PrecisionMoistureGauge
              percent={p12}
              threshold={thr}
              color="var(--v12)"
              isDry={dry12}
              loading={loading}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--v12)]" />
                  v1.2
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">GPIO 34</span>
              </div>
              {loading ? (
                <div className="skeleton-bar h-5 w-16 rounded-md" />
              ) : (
                <div className="font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                  {latest.v1_2.raw} <span className="text-[10px] font-normal text-[var(--text-muted)]">ADC</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-1 font-mono text-[11px] text-[var(--text-secondary)] tnum">
                <span>{health.v12.voltageText ?? '-.-- V'}</span>
                <span className={`text-[10px] font-medium ${focusedProbe === 'v1_2' ? 'text-[var(--v12)]' : 'text-[var(--text-muted)]'}`}>
                  {focusedProbe === 'v1_2' ? '3D Focus' : 'Inspect'}
                </span>
              </div>
            </div>
          </button>

          {/* Probe v2.0 */}
          <button
            type="button"
            onClick={() => onSelectProbe(focusedProbe === 'v2_0' ? 'none' : 'v2_0')}
            aria-pressed={focusedProbe === 'v2_0'}
            className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
              focusedProbe === 'v2_0'
                ? 'border-[var(--v20-border)] bg-[var(--v20-soft)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <PrecisionMoistureGauge
              percent={p20}
              threshold={thr}
              color="var(--v20)"
              isDry={dry20}
              loading={loading}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--v20)]" />
                  v2.0
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">GPIO 35</span>
              </div>
              {loading ? (
                <div className="skeleton-bar h-5 w-16 rounded-md" />
              ) : (
                <div className="font-mono text-sm font-semibold text-[var(--text-primary)] tnum">
                  {latest.v2_0.raw} <span className="text-[10px] font-normal text-[var(--text-muted)]">ADC</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-1 font-mono text-[11px] text-[var(--text-secondary)] tnum">
                <span>{health.v20.voltageText ?? '-.-- V'}</span>
                <span className={`text-[10px] font-medium ${focusedProbe === 'v2_0' ? 'text-[var(--v20)]' : 'text-[var(--text-muted)]'}`}>
                  {focusedProbe === 'v2_0' ? '3D Focus' : 'Inspect'}
                </span>
              </div>
            </div>
          </button>
        </div>

        {/* Dual-Probe Drift & Threshold Balance Visualizer */}
        <div className="hud-inset mt-3 rounded-xl px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)]">
              Probe Drift <span className="font-mono text-[var(--text-muted)]">({driftDirection})</span>
            </span>
            <div className="flex items-center gap-2.5 font-mono text-[11px] font-medium text-[var(--text-primary)] tnum">
              <span className={driftPct >= 15 ? 'text-[var(--lux)]' : ''}>
                Δ {latest ? `${driftPct.toFixed(1)}%` : '--'}
              </span>
              <span className="text-[var(--text-muted)]">{latest ? `${driftRaw} ADC` : '--'}</span>
            </div>
          </div>

          <div className="relative mt-2.5 h-2 rounded-full bg-[var(--border-hairline)]">
            {/* Coral dry-alert band */}
            <div
              className="absolute inset-y-0 left-0 rounded-l-full bg-[var(--danger-soft)]"
              style={{ width: `${clamp(thr, 0, 100)}%` }}
            />
            <div
              className="absolute -top-0.5 bottom-[-2px] w-px bg-[var(--danger)] opacity-75"
              style={{ left: `${clamp(thr, 0, 100)}%` }}
            />

            {latest && (
              <>
                {/* Span bar linking v1.2 and v2.0 */}
                <div
                  className="absolute inset-y-0 rounded-full bg-[var(--text-muted)] opacity-45"
                  style={{
                    left: `${minPin}%`,
                    width: `${Math.max(1.5, maxPin - minPin)}%`,
                    transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                {/* v1.2 Emerald marker */}
                <div
                  title={`v1.2: ${p12.toFixed(1)}%`}
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-elevated-solid)] bg-[var(--v12)]"
                  style={{
                    left: `${clamp(p12, 0, 100)}%`,
                    transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                {/* v2.0 Cyan marker */}
                <div
                  title={`v2.0: ${p20.toFixed(1)}%`}
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-elevated-solid)] bg-[var(--v20)]"
                  style={{
                    left: `${clamp(p20, 0, 100)}%`,
                    transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </>
            )}
          </div>
        </div>
      </section>

      {/* 2. Ambient Light & Logarithmic Daylight Spectrum */}
      <section className="hud-panel rounded-2xl p-4" aria-labelledby="luxTitle">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sun className="h-4 w-4 text-[var(--lux)]" />
            <h2 id="luxTitle" className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Ambient Light
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">I2C 0x23</span>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              !luxOk
                ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                : luxInfo.zoneIndex >= 2
                  ? 'border-[var(--lux-border)] bg-[var(--lux-soft)] text-[var(--lux)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {latest ? luxInfo.label : 'Waiting'}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          {loading ? (
            <div className="skeleton-bar h-9 w-28 rounded-lg" />
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span
                className={`font-display text-3xl font-semibold tracking-tight tnum ${
                  !luxOk ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {formatLuxValue(latest.lux)}
              </span>
              {luxOk && <span className="font-mono text-sm text-[var(--text-secondary)]">lx</span>}
            </div>
          )}
          <span className="text-right text-xs text-[var(--text-secondary)]">{luxInfo.hint}</span>
        </div>

        {/* 4-Zone Logarithmic Spectrum Ruler */}
        {!luxOk && latest ? (
          <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
              No response at I2C 0x23
            </span>
            <button
              type="button"
              onClick={onOpenSystem}
              className="shrink-0 font-semibold text-[var(--danger)] underline-offset-2 hover:underline"
            >
              Diagnose
            </button>
          </div>
        ) : (
          <div className="mt-3.5 space-y-1.5">
            <div className="relative grid h-3 grid-cols-4 gap-0.5 rounded-full bg-[var(--border-hairline)] p-0.5">
              <div className="rounded-l-full bg-slate-500/45" />
              <div className="bg-sky-500/45" />
              <div className="bg-amber-400/60" />
              <div className="rounded-r-full bg-amber-400/95" />
              {luxOk && latest && (
                <div
                  className="absolute -top-1 bottom-[-4px] w-2 -translate-x-1/2 rounded-full border-2 border-[var(--bg-elevated-solid)] bg-[var(--lux)] shadow"
                  style={{
                    left: `${clamp(luxInfo.positionPct, 2, 98)}%`,
                    transition: 'left 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              )}
            </div>
            <div className="grid grid-cols-4 text-[10px] font-medium text-[var(--text-muted)]">
              <span className={luxInfo.zoneIndex === 0 ? 'font-semibold text-[var(--text-primary)]' : ''}>
                Dark <span className="hidden font-mono sm:inline">&lt;50</span>
              </span>
              <span className={luxInfo.zoneIndex === 1 ? 'font-semibold text-[var(--text-primary)]' : ''}>
                Shade <span className="hidden font-mono sm:inline">500</span>
              </span>
              <span className={luxInfo.zoneIndex === 2 ? 'font-semibold text-[var(--lux)]' : ''}>
                Indirect <span className="hidden font-mono sm:inline">5k</span>
              </span>
              <span className={`text-right ${luxInfo.zoneIndex === 3 ? 'font-semibold text-[var(--lux)]' : ''}`}>
                Bright Sun
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 3. At-a-Glance ESP32 & Sensor Health Strip */}
      <section className="hud-panel rounded-2xl p-4" aria-labelledby="miniHealthTitle">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--v12)]" />
            <h2 id="miniHealthTitle" className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Hardware Health
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenSystem}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v20)] transition hover:underline"
          >
            System
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSystem}
          className="group w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-left transition hover:border-[var(--border-strong)]"
        >
          <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] sm:grid-cols-4 sm:divide-y-0 lg:grid-cols-2 lg:divide-y xl:grid-cols-4 xl:divide-y-0">
            {[
              { label: 'ESP32', status: health.esp32.statusLabel, sev: health.esp32.severity },
              { label: 'v1.2', status: health.v12.statusLabel, sev: health.v12.severity },
              { label: 'v2.0', status: health.v20.statusLabel, sev: health.v20.severity },
              { label: 'BH1750', status: health.bh1750.statusLabel, sev: health.bh1750.severity },
            ].map((item) => (
              <div key={item.label} className="px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(item.sev)}`} />
                  <span>{item.label}</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-secondary)]">
                  {item.status}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
              <WifiSignalBars bars={health.esp32.wifi.bars} severity={health.esp32.wifi.severity} />
              <span>
                Wi-Fi <strong className="font-medium text-[var(--text-primary)]">{health.esp32.wifi.label}</strong>
              </span>
            </span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)] tnum">
              {linkDiagnostics.latencyMs !== null ? `${linkDiagnostics.latencyMs} ms ping` : 'Waiting'}
            </span>
          </div>
        </button>
      </section>

      {/* 4. Mini Live Telemetry Spark-Chart */}
      <section className="hud-panel rounded-2xl p-4" aria-labelledby="trendTitle">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 id="trendTitle" className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Live Trend
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-muted)] tnum">
              {history.length} pts
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v20)] transition hover:underline"
          >
            Analytics
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-[112px] w-full">
          {recentHistory.length < 2 ? (
            <div className="hud-inset grid h-full place-items-center rounded-xl text-xs text-[var(--text-muted)]">
              Collecting live telemetry samples...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={recentHistory} margin={{ top: 6, right: 6, left: -26, bottom: 0 }}>
                <defs>
                  <linearGradient id="sparkV12" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--v12)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--v12)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="sparkV20" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--v20)" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="var(--v20)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 50, 100]}
                  tick={{ fontSize: 10, fill: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine y={thr} stroke="var(--danger)" strokeDasharray="3 3" strokeOpacity={0.72} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0].payload as HistoryPoint;
                    return (
                      <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-2.5 py-2 font-mono text-[11px] text-[var(--text-primary)] shadow-xl">
                        <div className="mb-1 text-[10px] text-[var(--text-muted)]">{pt.timeLabel}</div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[var(--v12)]">v1.2</span>
                          <span className="tnum">{pt.v12Pct.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[var(--v20)]">v2.0</span>
                          <span className="tnum">{pt.v20Pct.toFixed(1)}%</span>
                        </div>
                        <div className="mt-0.5 flex justify-between gap-4 border-t border-[var(--border-hairline)] pt-0.5 text-[var(--text-secondary)]">
                          <span>Δ Drift</span>
                          <span className="tnum">{pt.driftPct.toFixed(1)}%</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="v12Pct"
                  stroke="var(--v12)"
                  strokeWidth={2}
                  fill="url(#sparkV12)"
                  activeDot={{ r: 3.5, fill: 'var(--v12)', stroke: 'var(--bg-elevated-solid)', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="v20Pct"
                  stroke="var(--v20)"
                  strokeWidth={2}
                  fill="url(#sparkV20)"
                  activeDot={{ r: 3.5, fill: 'var(--v20)', stroke: 'var(--bg-elevated-solid)', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
}
