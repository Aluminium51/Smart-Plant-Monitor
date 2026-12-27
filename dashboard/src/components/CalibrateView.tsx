import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Droplets, Lock, RotateCcw, Save, Sliders, TriangleAlert } from 'lucide-react';
import { CalibrationPinError } from '../services/supabaseApi';
import type { CalibrateRequest, CalibrateResponse, ConnectionMode, TelemetrySnapshot } from '../types';
import { clamp } from '../utils/sensorFormat';

interface CalibrateViewProps {
  latest: TelemetrySnapshot | null;
  connectionMode: ConnectionMode;
  paused: boolean;
  configVersion?: number | null;
  onCalibrate: (payload: CalibrateRequest, pin?: string) => Promise<CalibrateResponse>;
}

const THRESHOLD_PRESETS = [20, 30, 40, 50];
const STORAGE_CAL_PIN_KEY = 'biodome-cal-pin';

function loadSavedPin(): string {
  try {
    return localStorage.getItem(STORAGE_CAL_PIN_KEY) || '';
  } catch {
    return '';
  }
}

/** Live interactive 0–4095 ADC ruler showing Wet/Dry span and current Raw ADC position */
function CalibrationSpanRuler({
  dryStr,
  wetStr,
  liveRaw,
  color,
}: {
  dryStr: string;
  wetStr: string;
  liveRaw?: number;
  color: string;
}) {
  const dry = Number(dryStr);
  const wet = Number(wetStr);
  const validBounds =
    dryStr.trim() !== '' &&
    wetStr.trim() !== '' &&
    Number.isFinite(dry) &&
    Number.isFinite(wet) &&
    dry >= 0 &&
    dry <= 4095 &&
    wet >= 0 &&
    wet <= 4095 &&
    dry !== wet;

  const low = validBounds ? Math.min(dry, wet) : 0;
  const high = validBounds ? Math.max(dry, wet) : 0;
  const leftPct = (low / 4095) * 100;
  const widthPct = Math.max(1.5, ((high - low) / 4095) * 100);
  const livePct = liveRaw !== undefined ? clamp((liveRaw / 4095) * 100, 0, 100) : null;
  const wetPct = validBounds ? clamp((wet / 4095) * 100, 0, 100) : null;
  const dryPct = validBounds ? clamp((dry / 4095) * 100, 0, 100) : null;
  const outOfSpan = Boolean(
    validBounds && liveRaw !== undefined && (liveRaw > high + 150 || liveRaw < low - 150),
  );
  const markerColor = outOfSpan ? 'var(--lux)' : color;

  return (
    <div className="hud-inset space-y-1.5 rounded-xl px-3 py-2.5">
      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)] tnum">
        <span>0 ADC</span>
        <span className={outOfSpan ? 'font-semibold text-[var(--lux)]' : ''}>
          {outOfSpan
            ? 'Live ADC outside span — recapture'
            : validBounds
              ? `Span ${Math.abs(Math.round(dry - wet))} counts`
              : 'Enter distinct Dry / Wet (0–4095)'}
        </span>
        <span>4095</span>
      </div>
      <div className="relative h-2.5 rounded-full bg-[var(--border-hairline)]">
        {validBounds && (
          <div
            className="absolute inset-y-0 rounded-full opacity-55"
            style={{
              left: `${leftPct}%`,
              width: `${widthPct}%`,
              backgroundColor: color,
              transition: 'left 200ms ease, width 200ms ease',
            }}
          />
        )}
        {wetPct !== null && (
          <div
            title={`Wet (100%): ${wet}`}
            className="absolute -top-0.5 bottom-[-2px] w-0.5 -translate-x-1/2 rounded-full bg-[var(--text-primary)] opacity-75"
            style={{ left: `${wetPct}%` }}
          />
        )}
        {dryPct !== null && (
          <div
            title={`Dry (0%): ${dry}`}
            className="absolute -top-0.5 bottom-[-2px] w-0.5 -translate-x-1/2 rounded-full bg-[var(--text-primary)] opacity-75"
            style={{ left: `${dryPct}%` }}
          />
        )}
        {livePct !== null && (
          <div
            title={`Live Raw ADC: ${liveRaw}`}
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 border-[var(--bg-elevated-solid)] shadow"
            style={{
              left: `${clamp(livePct, 2, 98)}%`,
              backgroundColor: markerColor,
              transition: 'left 240ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        )}
      </div>
      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-secondary)] tnum">
        <span>Wet {wetStr || '--'}</span>
        <span className={outOfSpan ? 'font-semibold text-[var(--lux)]' : 'text-[var(--text-primary)]'}>
          Live {liveRaw !== undefined ? liveRaw : '----'}
        </span>
        <span>Dry {dryStr || '--'}</span>
      </div>
    </div>
  );
}

export function CalibrateView({
  latest,
  connectionMode,
  paused,
  configVersion,
  onCalibrate,
}: CalibrateViewProps) {
  const [v12Dry, setV12Dry] = useState('2850');
  const [v12Wet, setV12Wet] = useState('1250');
  const [v20Dry, setV20Dry] = useState('2750');
  const [v20Wet, setV20Wet] = useState('1150');
  const [threshold, setThreshold] = useState('30');
  const [calPin, setCalPin] = useState<string>(loadSavedPin);
  const [pinOpen, setPinOpen] = useState<boolean>(() => loadSavedPin().length > 0);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'idle' | 'ok' | 'err'; text: string }>({
    kind: 'idle',
    text: '',
  });
  const [resetArmed, setResetArmed] = useState(false);

  const hydratedModeRef = useRef<ConnectionMode | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!latest) return;
    if (hydratedModeRef.current !== connectionMode) {
      setV12Dry(String(latest.v1_2.dry));
      setV12Wet(String(latest.v1_2.wet));
      setV20Dry(String(latest.v2_0.dry));
      setV20Wet(String(latest.v2_0.wet));
      setThreshold(String(latest.alert_threshold));
      hydratedModeRef.current = connectionMode;
    }
  }, [latest, connectionMode]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const syncFromResponse = (res: CalibrateResponse) => {
    setV12Dry(String(res.v1_2.dry));
    setV12Wet(String(res.v1_2.wet));
    setV20Dry(String(res.v2_0.dry));
    setV20Wet(String(res.v2_0.wet));
    setThreshold(String(res.alert_threshold));
  };

  const handlePinChange = (next: string) => {
    setCalPin(next);
    try {
      if (next.trim()) {
        localStorage.setItem(STORAGE_CAL_PIN_KEY, next);
      } else {
        localStorage.removeItem(STORAGE_CAL_PIN_KEY);
      }
    } catch {
      // ignore
    }
  };

  const runSave = async (payload: CalibrateRequest, okMessage: string) => {
    if (saving) return;
    setSaving(true);
    setFeedback({
      kind: 'idle',
      text:
        connectionMode === 'sandbox'
          ? 'Updating sandbox calibration...'
          : connectionMode === 'cloud'
            ? 'Saving to Supabase Cloud...'
            : 'Saving to ESP32 NVS flash...',
    });
    try {
      const res = await onCalibrate(payload, connectionMode === 'cloud' ? calPin : undefined);
      syncFromResponse(res);
      setFeedback({ kind: 'ok', text: okMessage });
    } catch (err) {
      if (err instanceof CalibrationPinError) {
        setPinOpen(true);
        window.setTimeout(() => pinInputRef.current?.focus(), 40);
      }
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save calibration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCapture = (probe: 'v1_2' | 'v2_0', end: 'dry' | 'wet') => {
    if (!latest) {
      setFeedback({ kind: 'err', text: 'Wait for a live sensor reading before capturing calibration.' });
      return;
    }
    const raw = probe === 'v1_2' ? latest.v1_2.raw : latest.v2_0.raw;
    const label = `${probe === 'v1_2' ? 'v1.2' : 'v2.0'} ${end === 'dry' ? 'Dry (0%)' : 'Wet (100%)'}`;
    const payload: CalibrateRequest =
      probe === 'v1_2' ? { v1_2: { [end]: raw } } : { v2_0: { [end]: raw } };
    const suffix =
      connectionMode === 'cloud' ? ' — ESP32 applies within ~5s.' : ' and saved.';
    void runSave(payload, `Captured ${label} = ${raw}${suffix}`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const rawValues = [v12Dry, v12Wet, v20Dry, v20Wet, threshold];
    if (rawValues.some((s) => s.trim() === '')) {
      setFeedback({ kind: 'err', text: 'Fill in all Dry, Wet, and Alert fields before saving.' });
      return;
    }
    const nums = rawValues.map(Number);
    if (nums.some((n) => !Number.isFinite(n))) {
      setFeedback({ kind: 'err', text: 'Enter valid numbers for all calibration fields.' });
      return;
    }
    const [d12, w12, d20, w20, thr] = nums;
    if (
      d12 < 0 || d12 > 4095 || w12 < 0 || w12 > 4095 ||
      d20 < 0 || d20 > 4095 || w20 < 0 || w20 > 4095
    ) {
      setFeedback({ kind: 'err', text: 'Raw ADC values must be between 0 and 4095.' });
      return;
    }
    if (d12 === w12 || d20 === w20) {
      setFeedback({ kind: 'err', text: 'Dry and Wet raw values cannot be equal for the same sensor.' });
      return;
    }
    if (thr < 0 || thr > 100) {
      setFeedback({ kind: 'err', text: 'Alert threshold must be between 0 and 100%.' });
      return;
    }

    void runSave(
      {
        v1_2: { dry: Math.round(d12), wet: Math.round(w12) },
        v2_0: { dry: Math.round(d20), wet: Math.round(w20) },
        alert_threshold: Math.round(thr),
      },
      connectionMode === 'sandbox'
        ? 'Updated sandbox calibration and alert threshold.'
        : connectionMode === 'cloud'
          ? 'Saved to Supabase — ESP32 applies to NVS within ~5s.'
          : 'Saved calibration and alert threshold to ESP32 NVS.',
    );
  };

  const handleReset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      setFeedback({
        kind: 'idle',
        text: 'Click "Confirm Reset?" again within 4 seconds to restore factory defaults.',
      });
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => {
        setResetArmed(false);
      }, 4000);
      return;
    }
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    setResetArmed(false);
    void runSave(
      { reset: true },
      connectionMode === 'cloud'
        ? 'Restored factory defaults in Supabase — ESP32 syncs within ~5s.'
        : 'Restored factory calibration defaults.',
    );
  };

  const v12Invalid = v12Dry.trim() !== '' && v12Wet.trim() !== '' && Number(v12Dry) === Number(v12Wet);
  const v20Invalid = v20Dry.trim() !== '' && v20Wet.trim() !== '' && Number(v20Dry) === Number(v20Wet);
  const sliderThr = threshold.trim() === '' ? 0 : clamp(Number(threshold) || 0, 0, 100);

  const hasUnsavedChanges = Boolean(
    latest &&
      (Number(v12Dry) !== latest.v1_2.dry ||
        Number(v12Wet) !== latest.v1_2.wet ||
        Number(v20Dry) !== latest.v2_0.dry ||
        Number(v20Wet) !== latest.v2_0.wet ||
        Number(threshold) !== latest.alert_threshold),
  );

  const handleDiscardEdits = () => {
    if (!latest) return;
    setV12Dry(String(latest.v1_2.dry));
    setV12Wet(String(latest.v1_2.wet));
    setV20Dry(String(latest.v2_0.dry));
    setV20Wet(String(latest.v2_0.wet));
    setThreshold(String(latest.alert_threshold));
    setFeedback({ kind: 'idle', text: '' });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Live Bench Raw ADC Strip */}
      <section className="hud-panel rounded-2xl p-4 sm:p-5" aria-labelledby="benchAdcHeading">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[var(--v20)]" />
            <h2 id="benchAdcHeading" className="font-display text-base font-semibold text-[var(--text-primary)]">
              Live Raw ADC Bench Readout
            </h2>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
              paused
                ? 'border-[var(--lux-border)] bg-[var(--lux-soft)] text-[var(--lux)]'
                : 'border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]'
            }`}
          >
            {paused ? 'Sync Paused' : connectionMode === 'cloud' ? '5s Cloud Realtime' : '2s Live Refresh'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--v12)]" />
                Probe v1.2
              </div>
              <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)] tnum">
                GPIO 34 · {latest ? `${latest.v1_2.percent.toFixed(1)}%` : '--%'}
              </div>
            </div>
            <div className="font-mono text-2xl font-semibold text-[var(--text-primary)] tnum">
              {latest ? latest.v1_2.raw : '----'}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--v20)]" />
                Probe v2.0
              </div>
              <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)] tnum">
                GPIO 35 · {latest ? `${latest.v2_0.percent.toFixed(1)}%` : '--%'}
              </div>
            </div>
            <div className="font-mono text-2xl font-semibold text-[var(--text-primary)] tnum">
              {latest ? latest.v2_0.raw : '----'}
            </div>
          </div>
        </div>
      </section>

      {/* Calibration Form */}
      <section className="hud-panel overflow-hidden rounded-2xl" aria-labelledby="calPanelHeading">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[var(--v12)]" />
            <h2 id="calPanelHeading" className="font-display text-base font-semibold text-[var(--text-primary)]">
              Dry / Wet Endpoints &amp; Alert Threshold
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {hasUnsavedChanges && (
              <>
                <span className="rounded-full border border-[var(--lux-border)] bg-[var(--lux-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--lux)]">
                  Unsaved edits
                </span>
                <button
                  type="button"
                  onClick={handleDiscardEdits}
                  className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Discard
                </button>
              </>
            )}
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {connectionMode === 'sandbox'
                ? 'Sandbox Storage'
                : connectionMode === 'cloud'
                  ? `Supabase Cloud${configVersion ? ` · v${configVersion}` : ''}`
                  : 'ESP32 NVS Flash'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] md:grid-cols-2 md:divide-x md:divide-y-0">
            {/* Probe v1.2 Calibration */}
            <div className="space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--v12)]" />
                  Probe v1.2
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">GPIO 34</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saving || !latest}
                  onClick={() => handleCapture('v1_2', 'dry')}
                  className="min-h-10 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--v12-border)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:px-3"
                >
                  Capture Dry (0%)
                </button>
                <button
                  type="button"
                  disabled={saving || !latest}
                  onClick={() => handleCapture('v1_2', 'wet')}
                  className="min-h-10 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--v12-border)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:px-3"
                >
                  Capture Wet (100%)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <span>Dry Raw (0%)</span>
                  <input
                    type="number"
                    min={0}
                    max={4095}
                    inputMode="numeric"
                    value={v12Dry}
                    onChange={(e) => setV12Dry(e.target.value)}
                    className={`h-10 w-full min-w-0 rounded-xl border bg-[var(--bg-elevated-solid)] px-3 font-mono text-sm text-[var(--text-primary)] tnum ${
                      v12Invalid ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
                    }`}
                  />
                </label>
                <label className="min-w-0 space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <span>Wet Raw (100%)</span>
                  <input
                    type="number"
                    min={0}
                    max={4095}
                    inputMode="numeric"
                    value={v12Wet}
                    onChange={(e) => setV12Wet(e.target.value)}
                    className={`h-10 w-full min-w-0 rounded-xl border bg-[var(--bg-elevated-solid)] px-3 font-mono text-sm text-[var(--text-primary)] tnum ${
                      v12Invalid ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
                    }`}
                  />
                </label>
              </div>

              <CalibrationSpanRuler
                dryStr={v12Dry}
                wetStr={v12Wet}
                liveRaw={latest?.v1_2.raw}
                color="var(--v12)"
              />

              {v12Invalid && (
                <p className="text-xs font-medium text-[var(--danger)]">
                  Dry and Wet raw values must differ for v1.2.
                </p>
              )}
            </div>

            {/* Probe v2.0 Calibration */}
            <div className="space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--v20)]" />
                  Probe v2.0
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">GPIO 35</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saving || !latest}
                  onClick={() => handleCapture('v2_0', 'dry')}
                  className="min-h-10 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--v20-border)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:px-3"
                >
                  Capture Dry (0%)
                </button>
                <button
                  type="button"
                  disabled={saving || !latest}
                  onClick={() => handleCapture('v2_0', 'wet')}
                  className="min-h-10 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--v20-border)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:px-3"
                >
                  Capture Wet (100%)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <span>Dry Raw (0%)</span>
                  <input
                    type="number"
                    min={0}
                    max={4095}
                    inputMode="numeric"
                    value={v20Dry}
                    onChange={(e) => setV20Dry(e.target.value)}
                    className={`h-10 w-full min-w-0 rounded-xl border bg-[var(--bg-elevated-solid)] px-3 font-mono text-sm text-[var(--text-primary)] tnum ${
                      v20Invalid ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
                    }`}
                  />
                </label>
                <label className="min-w-0 space-y-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <span>Wet Raw (100%)</span>
                  <input
                    type="number"
                    min={0}
                    max={4095}
                    inputMode="numeric"
                    value={v20Wet}
                    onChange={(e) => setV20Wet(e.target.value)}
                    className={`h-10 w-full min-w-0 rounded-xl border bg-[var(--bg-elevated-solid)] px-3 font-mono text-sm text-[var(--text-primary)] tnum ${
                      v20Invalid ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
                    }`}
                  />
                </label>
              </div>

              <CalibrationSpanRuler
                dryStr={v20Dry}
                wetStr={v20Wet}
                liveRaw={latest?.v2_0.raw}
                color="var(--v20)"
              />

              {v20Invalid && (
                <p className="text-xs font-medium text-[var(--danger)]">
                  Dry and Wet raw values must differ for v2.0.
                </p>
              )}
            </div>
          </div>

          {/* Alert Threshold Row */}
          <div className="space-y-3 border-t border-[var(--border-hairline)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="alertThresholdInput" className="text-sm font-semibold text-[var(--text-primary)]">
                Low-Moisture Alert Threshold
              </label>
              <div className="flex items-center gap-1.5">
                {THRESHOLD_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setThreshold(String(preset))}
                    className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-medium transition tnum ${
                      sliderThr === preset
                        ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
                <span className="ml-1 font-mono text-sm font-semibold text-[var(--danger)] tnum">
                  {threshold.trim() === '' ? '--%' : `${sliderThr}%`}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_84px] items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                value={sliderThr}
                onChange={(e) => setThreshold(e.target.value)}
                aria-label="Low-moisture alert slider"
                className="bio-range"
                style={
                  {
                    '--range-accent': 'var(--danger)',
                    '--range-pct': `${sliderThr}%`,
                  } as CSSProperties
                }
              />
              <input
                id="alertThresholdInput"
                type="number"
                min={0}
                max={100}
                inputMode="numeric"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 font-mono text-sm text-[var(--text-primary)] tnum"
              />
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Turns the 3D planter status collar coral, marks the gauge alert notch, triggers hydration alerts, and shades the threshold band on history charts.
            </p>
          </div>

          {/* Optional Cloud Calibration PIN Row */}
          {connectionMode === 'cloud' && (
            <div className="border-t border-[var(--border-hairline)] px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPinOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                >
                  <Lock className="h-3.5 w-3.5 text-[var(--v20)]" />
                  <span>
                    {pinOpen
                      ? 'Hide Remote Calibration PIN'
                      : calPin
                        ? 'Remote Calibration PIN set (click to edit)'
                        : 'Optional Remote Calibration PIN'}
                  </span>
                </button>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  Saved to Supabase → ESP32 NVS (~5s)
                </span>
              </div>

              {pinOpen && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                  <input
                    ref={pinInputRef}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={calPin}
                    onChange={(e) => handlePinChange(e.target.value)}
                    placeholder="Enter PIN (only needed if cal_pin is set in Supabase)"
                    aria-label="Remote calibration PIN"
                    className="h-9 w-full max-w-xs rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 font-mono text-xs text-[var(--text-primary)]"
                  />
                  {calPin && (
                    <button
                      type="button"
                      onClick={() => handlePinChange('')}
                      className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      Clear PIN
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Footer Actions & Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--primary-bg)] px-4 text-sm font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {connectionMode === 'sandbox'
                  ? 'Save Calibration'
                  : connectionMode === 'cloud'
                    ? 'Save to Cloud & Sync'
                    : 'Save to ESP32 NVS'}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleReset}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  resetArmed
                    ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {resetArmed ? 'Confirm Reset?' : 'Reset Defaults'}
              </button>
            </div>

            {feedback.text && (
              <p
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  feedback.kind === 'ok'
                    ? 'text-[var(--v12)]'
                    : feedback.kind === 'err'
                      ? 'text-[var(--danger)]'
                      : 'text-[var(--text-secondary)]'
                }`}
              >
                {feedback.kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                {feedback.kind === 'err' && <TriangleAlert className="h-4 w-4 shrink-0" />}
                <span>{feedback.text}</span>
              </p>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
