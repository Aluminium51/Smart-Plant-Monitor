import { useEffect, useMemo, useState } from 'react';
import { TriangleAlert, WifiOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { usePlantTelemetry } from './hooks/usePlantTelemetry';
import { TopBar } from './components/TopBar';
import { BioDomeScene } from './components/scene/BioDomeScene';
import { HabitatStageHud } from './components/HabitatStageHud';
import { TelemetryRail } from './components/TelemetryRail';
import { AnalyticsView } from './components/AnalyticsView';
import { SystemHealthView } from './components/SystemHealthView';
import { CalibrateView } from './components/CalibrateView';
import { ConnectionModal } from './components/ConnectionModal';
import type { ActiveTab, CameraPreset, ProbeFocus, ThemeMode } from './types';
import { classifyLux, formatUptime } from './utils/sensorFormat';
import { evaluateOverallHealth } from './utils/sensorHealth';

function readInitialTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>('habitat');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [focusedProbe, setFocusedProbe] = useState<ProbeFocus>('none');
  const [connModalOpen, setConnModalOpen] = useState(false);

  const telemetry = usePlantTelemetry();
  const { latest, connectionMode, connectionStatus, failCount, lastError, linkDiagnostics } = telemetry;

  const overallHealth = useMemo(
    () => evaluateOverallHealth(latest, connectionMode, connectionStatus, linkDiagnostics),
    [latest, connectionMode, connectionStatus, linkDiagnostics],
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('plant-biodome-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Subtle power-user keyboard shortcuts (ignored while typing or inside connection modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (connModalOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '1') setActiveTab('habitat');
      else if (e.key === '2') setActiveTab('analytics');
      else if (e.key === '3') setActiveTab('system');
      else if (e.key === '4') setActiveTab('calibrate');
      else if (e.key === 'r' || e.key === 'R') {
        if (activeTab === 'habitat') telemetry.setManualRain((r) => !r);
      } else if (e.key === 't' || e.key === 'T') {
        setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connModalOpen, activeTab, telemetry]);

  const luxOk = latest ? latest.bh1750_ok && latest.lux !== null : true;
  const luxInfo = classifyLux(latest?.lux ?? null, luxOk);
  const thr = latest?.alert_threshold ?? 30;
  const dryProbes: string[] = [];
  if (latest && latest.v1_2.percent < thr) dryProbes.push(`v1.2 (${latest.v1_2.percent.toFixed(1)}%)`);
  if (latest && latest.v2_0.percent < thr) dryProbes.push(`v2.0 (${latest.v2_0.percent.toFixed(1)}%)`);

  // Subtle dynamic atmospheric backdrop reacting to live daylight Lux
  const atmoGradient =
    theme === 'dark'
      ? luxInfo.zoneIndex >= 3
        ? 'radial-gradient(ellipse 75% 55% at 62% 0%, rgba(251, 191, 36, 0.14), transparent 68%), radial-gradient(ellipse 60% 50% at 15% 15%, rgba(52, 211, 153, 0.08), transparent 65%)'
        : luxInfo.zoneIndex === 2
          ? 'radial-gradient(ellipse 75% 55% at 55% 0%, rgba(251, 191, 36, 0.09), transparent 68%), radial-gradient(ellipse 60% 50% at 20% 20%, rgba(56, 189, 248, 0.09), transparent 65%)'
          : 'radial-gradient(ellipse 75% 55% at 45% 0%, rgba(56, 189, 248, 0.11), transparent 68%), radial-gradient(ellipse 60% 50% at 85% 20%, rgba(52, 211, 153, 0.06), transparent 65%)'
      : luxInfo.zoneIndex >= 2
        ? 'radial-gradient(ellipse 80% 55% at 65% 0%, rgba(251, 191, 36, 0.16), transparent 65%), radial-gradient(ellipse 55% 45% at 15% 15%, rgba(14, 165, 233, 0.1), transparent 65%)'
        : 'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(56, 189, 248, 0.12), transparent 65%)';

  const handleSelectProbe = (probe: ProbeFocus) => {
    setFocusedProbe(probe);
    if (probe !== 'none') {
      setCameraPreset('probes');
      setCameraResetNonce((n) => n + 1);
    }
  };

  const handleSelectCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraResetNonce((n) => n + 1);
    if (preset !== 'probes') {
      setFocusedProbe('none');
    }
  };

  return (
    <div
      className="relative flex min-h-screen flex-col"
      style={{ backgroundImage: atmoGradient, transition: 'background-image 600ms ease' }}
    >
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        connectionMode={connectionMode}
        connectionStatus={connectionStatus}
        healthSeverity={overallHealth.severity}
        rssi={latest?.rssi}
        latencyMs={linkDiagnostics.latencyMs}
        uptimeS={latest?.uptime_s}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenConnection={() => setConnModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-4 sm:px-6 sm:py-5">
        {/* Contextual Alerts (full 1px semantic borders, never one-sided accent stripes) */}
        <div className="mb-4 space-y-2 empty:mb-0" aria-live="polite">
          {connectionMode !== 'sandbox' && failCount >= 2 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-xs sm:text-sm">
              <div className="flex items-start gap-2.5 text-[var(--text-primary)]">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                <span>
                  Cannot reach ESP32 ({lastError || 'timeout'}). Make sure the ESP32 is powered on the same Wi-Fi, or
                  explore in Sandbox Mode.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConnModalOpen(true)}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  Connection
                </button>
                <button
                  type="button"
                  onClick={() => telemetry.setConnectionMode('sandbox')}
                  className="rounded-lg bg-[var(--primary-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)]"
                >
                  Try Sandbox
                </button>
              </div>
            </div>
          )}

          {dryProbes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-2.5 text-xs sm:text-sm">
              <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
                <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                <span>
                  <strong>Hydration alert:</strong> {dryProbes.join(' and ')} below {thr}% threshold.
                </span>
              </div>
              {activeTab !== 'calibrate' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('calibrate')}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  Calibrate
                </button>
              )}
            </div>
          )}

          {latest && !luxOk && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--lux-border)] bg-[var(--lux-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)] sm:text-sm">
              <div className="flex items-center gap-2.5">
                <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--lux)]" />
                <span>
                  <strong>BH1750 offline</strong> at I2C 0x23 — verify 3.3V power, GND, SDA (GPIO 21), and SCL (GPIO 22).
                </span>
              </div>
              {activeTab !== 'system' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('system')}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  Inspect System
                </button>
              )}
            </div>
          )}
        </div>

        {/* Habitat View kept mounted with paused WebGL frameloop when inactive for instant zero-reinit tab switching */}
        <div
          id="panel-habitat"
          role="tabpanel"
          aria-labelledby="tab-habitat"
          hidden={activeTab !== 'habitat'}
          className={
            activeTab === 'habitat'
              ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(360px,1fr)] lg:items-stretch'
              : 'hidden'
          }
        >
          {/* Hero Interactive 3D Bio-Dome Stage aligned flush with the full height of TelemetryRail */}
          <section
            aria-label="Interactive 3D Smart Plant Bio-Dome"
            className="hud-panel bio-stage relative h-[480px] overflow-hidden rounded-2xl sm:h-[560px] lg:h-full lg:min-h-[652px]"
          >
            <BioDomeScene
              v12Pct={latest?.v1_2.percent ?? 65}
              v20Pct={latest?.v2_0.percent ?? 62}
              v12Raw={latest?.v1_2.raw}
              v20Raw={latest?.v2_0.raw}
              lux={latest?.lux ?? 1800}
              bh1750Ok={luxOk}
              alertThreshold={thr}
              rainActive={telemetry.rainActive}
              cameraPreset={cameraPreset}
              cameraResetNonce={cameraResetNonce}
              autoRotate={autoRotate}
              focusedProbe={focusedProbe}
              onSelectProbe={handleSelectProbe}
              theme={theme}
              isActive={activeTab === 'habitat'}
            />

            <HabitatStageHud
              latest={latest}
              connectionMode={connectionMode}
              rainActive={telemetry.rainActive}
              autoRainActive={telemetry.autoRainActive}
              onToggleRain={() => telemetry.setManualRain((r) => !r)}
              cameraPreset={cameraPreset}
              onSelectCamera={handleSelectCamera}
              autoRotate={autoRotate}
              onToggleAutoRotate={() => setAutoRotate((r) => !r)}
              focusedProbe={focusedProbe}
              onClearProbeFocus={() => {
                setFocusedProbe('none');
                setCameraPreset('overview');
                setCameraResetNonce((n) => n + 1);
              }}
              sandbox={telemetry.sandbox}
              activePreset={telemetry.activePreset}
              onUpdateSandbox={telemetry.updateSandboxValues}
              onApplyPreset={telemetry.applySandboxPreset}
              onSwitchToSandbox={() => telemetry.setConnectionMode('sandbox')}
            />
          </section>

          {/* Precision Telemetry Rail */}
          <TelemetryRail
            latest={latest}
            history={telemetry.history}
            health={overallHealth}
            linkDiagnostics={linkDiagnostics}
            focusedProbe={focusedProbe}
            onSelectProbe={handleSelectProbe}
            onOpenAnalytics={() => setActiveTab('analytics')}
            onOpenSystem={() => setActiveTab('system')}
          />
        </div>

        {activeTab === 'analytics' && (
          <motion.div
            key="analytics"
            id="panel-analytics"
            role="tabpanel"
            aria-labelledby="tab-analytics"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <AnalyticsView
              latest={latest}
              history={telemetry.history}
              paused={telemetry.paused}
              onTogglePause={() => telemetry.setPaused((p) => !p)}
              onClearHistory={telemetry.clearHistory}
            />
          </motion.div>
        )}

        {activeTab === 'system' && (
          <motion.div
            key="system"
            id="panel-system"
            role="tabpanel"
            aria-labelledby="tab-system"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <SystemHealthView
              latest={latest}
              connectionMode={connectionMode}
              directUrl={telemetry.directUrl}
              linkDiagnostics={linkDiagnostics}
              health={overallHealth}
              onRefresh={() => {
                void telemetry.pollOnce(true);
              }}
              onOpenConnection={() => setConnModalOpen(true)}
              onOpenCalibrate={() => setActiveTab('calibrate')}
            />
          </motion.div>
        )}

        {activeTab === 'calibrate' && (
          <motion.div
            key="calibrate"
            id="panel-calibrate"
            role="tabpanel"
            aria-labelledby="tab-calibrate"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <CalibrateView
              latest={latest}
              connectionMode={connectionMode}
              paused={telemetry.paused}
              onCalibrate={telemetry.calibrate}
            />
          </motion.div>
        )}
      </main>

      <footer className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-2 px-4 py-4 font-mono text-[11px] text-[var(--text-muted)] sm:px-6">
        <span>ESP32 DevKit V1 · Orbital Bio-Dome Console</span>
        <span className="tnum">
          {latest
            ? `RSSI ${latest.rssi} dBm · Up ${formatUptime(latest.uptime_s)} · GPIO 34/35 · I2C 0x23`
            : 'GPIO 34 (v1.2) · GPIO 35 (v2.0) · I2C 0x23 (BH1750)'}
        </span>
      </footer>

      <ConnectionModal
        open={connModalOpen}
        onClose={() => setConnModalOpen(false)}
        connectionMode={connectionMode}
        onSelectMode={telemetry.setConnectionMode}
        directUrl={telemetry.directUrl}
        onSaveDirectUrl={telemetry.setDirectUrl}
        onApplyPreset={telemetry.applySandboxPreset}
      />
    </div>
  );
}
