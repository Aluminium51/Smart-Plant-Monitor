import { type CSSProperties, useEffect, useState } from 'react';
import {
  Camera,
  CloudRain,
  Moon,
  Orbit,
  SlidersHorizontal,
  Sparkles,
  Sun,
  SunDim,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { SANDBOX_PRESETS } from '../hooks/usePlantTelemetry';
import type {
  CameraPreset,
  ConnectionMode,
  ProbeFocus,
  SandboxPresetId,
  SandboxState,
  TelemetrySnapshot,
} from '../types';
import { classifyLux, clamp, formatLuxValue } from '../utils/sensorFormat';

interface HabitatStageHudProps {
  latest: TelemetrySnapshot | null;
  connectionMode: ConnectionMode;
  rainActive: boolean;
  autoRainActive: boolean;
  onToggleRain: () => void;
  cameraPreset: CameraPreset;
  onSelectCamera: (preset: CameraPreset) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  focusedProbe: ProbeFocus;
  onClearProbeFocus: () => void;
  sandbox: SandboxState;
  activePreset: SandboxPresetId | null;
  onUpdateSandbox: (patch: Partial<Pick<SandboxState, 'v12Pct' | 'v20Pct' | 'lux' | 'bh1750Ok'>>) => void;
  onApplyPreset: (id: SandboxPresetId) => void;
  onSwitchToSandbox: () => void;
}

const CAMERA_OPTIONS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'probes', label: 'Probes' },
  { id: 'canopy', label: 'Canopy' },
];

export function HabitatStageHud({
  latest,
  connectionMode,
  rainActive,
  autoRainActive,
  onToggleRain,
  cameraPreset,
  onSelectCamera,
  autoRotate,
  onToggleAutoRotate,
  focusedProbe,
  onClearProbeFocus,
  sandbox,
  activePreset,
  onUpdateSandbox,
  onApplyPreset,
  onSwitchToSandbox,
}: HabitatStageHudProps) {
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    if (!controlsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setControlsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controlsOpen]);

  const v12 = latest?.v1_2.percent ?? 0;
  const v20 = latest?.v2_0.percent ?? 0;
  const avgPct = latest ? (v12 + v20) / 2 : null;
  const thr = latest?.alert_threshold ?? 30;
  const luxOk = latest ? latest.bh1750_ok && latest.lux !== null : true;
  const luxInfo = classifyLux(latest?.lux ?? null, luxOk);

  const isDry = latest ? v12 < thr || v20 < thr : false;
  const vitalityLabel = !latest
    ? 'Initializing Habitat'
    : isDry
      ? 'Hydration Low'
      : (v12 + v20) / 2 >= 55
        ? 'Canopy Thriving'
        : 'Moisture Moderate';

  const vitalityColor = !latest
    ? 'text-[var(--text-secondary)]'
    : isDry
      ? 'text-[var(--danger)]'
      : 'text-[var(--v12)]';

  const vitalityDot = !latest
    ? 'bg-slate-400'
    : isDry
      ? 'bg-[var(--danger)]'
      : 'bg-[var(--v12)]';

  // Logarithmic slider 0..100 <-> 0..25,000 lux
  const luxSliderVal =
    sandbox.lux <= 0 ? 0 : Math.round(clamp((Math.log10(1 + sandbox.lux) / Math.log10(25001)) * 100, 0, 100));

  const handleLuxSlider = (val: number) => {
    const computed = val <= 0 ? 0 : Math.round((Math.pow(25001, val / 100) - 1) * 10) / 10;
    onUpdateSandbox({ lux: computed, bh1750Ok: true });
  };

  const focusedData =
    focusedProbe === 'v1_2' && latest
      ? {
          name: 'Probe v1.2',
          gpio: 'GPIO 34',
          color: 'var(--v12)',
          border: 'var(--v12-border)',
          probe: latest.v1_2,
        }
      : focusedProbe === 'v2_0' && latest
        ? {
            name: 'Probe v2.0',
            gpio: 'GPIO 35',
            color: 'var(--v20)',
            border: 'var(--v20-border)',
            probe: latest.v2_0,
          }
        : null;

  return (
    <>
      {/* Top-Left Live Bio-Vitality & Atmosphere Spatial Pill */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex flex-wrap items-center gap-2">
        <div className="hud-pill pointer-events-auto flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-xs">
          <span className="inline-flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${vitalityDot}`} />
            <span className={`font-display font-semibold ${vitalityColor}`}>{vitalityLabel}</span>
            {avgPct !== null && (
              <span className="font-mono text-[11px] text-[var(--text-secondary)] tnum">
                {avgPct.toFixed(0)}%
              </span>
            )}
          </span>
          <span className="h-3.5 w-px bg-[var(--border-strong)]" />
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            {rainActive ? (
              <>
                <CloudRain className="h-3.5 w-3.5 text-[var(--v20)]" />
                <span className="font-medium text-[var(--v20)]">
                  {autoRainActive ? 'Watering Detected' : 'Rain Active'}
                </span>
              </>
            ) : !luxOk ? (
              <>
                <SunDim className="h-3.5 w-3.5 text-[var(--danger)]" />
                <span className="font-medium text-[var(--danger)]">BH1750 Offline</span>
              </>
            ) : luxInfo.label === 'Dark' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--v20)]" />
                <span>Nocturnal</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-[var(--lux)]" />
                <span>
                  {luxInfo.label}
                  {latest?.lux !== null && latest?.lux !== undefined && (
                    <span className="ml-1.5 hidden font-mono text-[11px] text-[var(--text-muted)] tnum sm:inline">
                      {formatLuxValue(latest.lux)} lx
                    </span>
                  )}
                </span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Top-Right Focused Probe Inspector OR Subtle Orbit Hint */}
      <div className="pointer-events-none absolute right-3.5 top-3.5 z-10">
        {focusedData ? (
          <motion.div
            key={focusedData.name}
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.16 }}
            className="hud-pill pointer-events-auto flex items-center gap-2.5 rounded-full py-1 pl-3 pr-1.5 text-xs"
            style={{ borderColor: focusedData.border }}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: focusedData.color }}
            />
            <span className="font-semibold text-[var(--text-primary)]">{focusedData.name}</span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)] tnum">
              {focusedData.probe.percent.toFixed(1)}% · Raw {focusedData.probe.raw}
            </span>
            <span className="hidden font-mono text-[10px] text-[var(--text-muted)] sm:inline">
              {focusedData.gpio}
            </span>
            <button
              type="button"
              onClick={onClearProbeFocus}
              aria-label={`Clear ${focusedData.name} focus`}
              className="grid h-6 w-6 place-items-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ) : (
          <span className="hud-pill hidden rounded-full px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] sm:inline-block">
            Drag to orbit · Click probes
          </span>
        )}
      </div>

      {/* Interactive Environment & Sandbox Popover */}
      <AnimatePresence>
        {controlsOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="hud-float absolute bottom-[68px] left-3 right-3 z-20 mx-auto max-w-md rounded-2xl p-4 sm:bottom-[72px] sm:left-auto sm:right-3.5 sm:mx-0 sm:w-[372px]"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--v20)]" />
                <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Environment &amp; Sandbox
                </span>
              </div>
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                aria-label="Close environment controls"
                className="grid h-7 w-7 place-items-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {connectionMode !== 'sandbox' ? (
              <div className="space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                <p>
                  The 3D plant, orbital sun, and soil are driven live by your ESP32. Switch to{' '}
                  <strong className="text-[var(--text-primary)]">Sandbox Mode</strong> to interactively sweep
                  Moisture, Sunlight Lux, and Rain without changing real hardware settings.
                </p>
                <button
                  type="button"
                  onClick={onSwitchToSandbox}
                  className="w-full rounded-xl bg-[var(--primary-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)]"
                >
                  Enable Interactive Sandbox Sliders
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {/* Instant Presets */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(SANDBOX_PRESETS) as SandboxPresetId[]).map((id) => {
                      const p = SANDBOX_PRESETS[id];
                      const selected = activePreset === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onApplyPreset(id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            selected
                              ? 'border-[var(--v20-border)] bg-[var(--v20-soft)] text-[var(--v20)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                  {activePreset && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {SANDBOX_PRESETS[activePreset].description}
                    </p>
                  )}
                </div>

                {/* Live Channel-Colored Moisture & Lux Sliders */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Probe v1.2 Moisture</span>
                      <span className="font-mono font-semibold text-[var(--v12)] tnum">
                        {sandbox.v12Pct.toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sandbox.v12Pct}
                      onChange={(e) => onUpdateSandbox({ v12Pct: Number(e.target.value) })}
                      className="bio-range"
                      style={
                        {
                          '--range-accent': 'var(--v12)',
                          '--range-pct': `${clamp(sandbox.v12Pct, 0, 100)}%`,
                        } as CSSProperties
                      }
                      aria-label="Simulated Probe v1.2 moisture"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Probe v2.0 Moisture</span>
                      <span className="font-mono font-semibold text-[var(--v20)] tnum">
                        {sandbox.v20Pct.toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sandbox.v20Pct}
                      onChange={(e) => onUpdateSandbox({ v20Pct: Number(e.target.value) })}
                      className="bio-range"
                      style={
                        {
                          '--range-accent': 'var(--v20)',
                          '--range-pct': `${clamp(sandbox.v20Pct, 0, 100)}%`,
                        } as CSSProperties
                      }
                      aria-label="Simulated Probe v2.0 moisture"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">BH1750 Sunlight (Log)</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[var(--lux)] tnum">
                          {sandbox.bh1750Ok ? `${Math.round(sandbox.lux).toLocaleString()} lx` : 'Offline'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateSandbox({ bh1750Ok: !sandbox.bh1750Ok })}
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium transition ${
                            sandbox.bh1750Ok
                              ? 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                          }`}
                        >
                          {sandbox.bh1750Ok ? 'Test Fault' : 'Restore'}
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={luxSliderVal}
                      onChange={(e) => handleLuxSlider(Number(e.target.value))}
                      className="bio-range"
                      style={
                        {
                          '--range-accent': 'var(--lux)',
                          '--range-pct': `${luxSliderVal}%`,
                        } as CSSProperties
                      }
                      aria-label="Simulated BH1750 Lux level"
                    />
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Floating Interactive Command Dock (fits comfortably down to 320-360px mobile) */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-1.5 sm:bottom-3.5 sm:left-3.5 sm:right-3.5 sm:gap-2">
        {/* Camera Presets with Spring Indicator */}
        <div className="hud-pill pointer-events-auto flex min-w-0 items-center gap-0.5 rounded-xl p-1">
          <Camera className="mx-1.5 hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] sm:block" />
          {CAMERA_OPTIONS.map((opt) => {
            const selected = cameraPreset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectCamera(opt.id)}
                title={`Frame ${opt.label.toLowerCase()} camera view (click again to re-center)`}
                className={`relative rounded-lg px-1.5 py-1 text-[11px] font-medium transition-colors sm:px-2.5 sm:py-1.5 sm:text-xs ${
                  selected
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="cameraPresetPill"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] shadow-sm"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Action Controls: Rain / Water, Orbit Spin, Sandbox Sliders */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onToggleRain}
            aria-pressed={rainActive}
            aria-label={rainActive ? 'Turn off 3D rain preview' : 'Turn on 3D rain preview'}
            title="Toggle 3D rain and mist preview (R)"
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-medium backdrop-blur-md transition sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs ${
              rainActive
                ? 'border-[var(--v20-border)] bg-[var(--bg-elevated-solid)] text-[var(--v20)] shadow-sm'
                : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden min-[420px]:inline">{rainActive ? 'Rain On' : 'Rain'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoRotate}
            aria-pressed={autoRotate}
            aria-label={autoRotate ? 'Stop orbital auto-rotation' : 'Start orbital auto-rotation'}
            title="Toggle slow orbital rotation"
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border backdrop-blur-md transition sm:h-9 sm:w-9 ${
              autoRotate
                ? 'border-[var(--v12-border)] bg-[var(--bg-elevated-solid)] text-[var(--v12)] shadow-sm'
                : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Orbit className={`h-4 w-4 ${autoRotate ? 'animate-spin' : ''}`} style={autoRotate ? { animationDuration: '9s' } : undefined} />
          </button>

          <button
            type="button"
            onClick={() => setControlsOpen((o) => !o)}
            aria-expanded={controlsOpen}
            aria-label="Open Environment and Sandbox controls"
            title="Environment & Sandbox sliders"
            className={`inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-medium backdrop-blur-md transition sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs ${
              controlsOpen
                ? 'border-[var(--v20-border)] bg-[var(--bg-elevated-solid)] text-[var(--v20)] shadow-sm'
                : connectionMode === 'sandbox'
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Simulate</span>
            {connectionMode === 'sandbox' && !controlsOpen && (
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--v20)]" />
            )}
          </button>
        </div>
      </div>
    </>
  );
}
