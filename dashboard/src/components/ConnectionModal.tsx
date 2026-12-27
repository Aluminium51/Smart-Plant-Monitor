import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Globe,
  Laptop,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { fetchEsp32Telemetry, isMixedContentRisk, normalizeBaseUrl } from '../services/esp32Api';
import { SANDBOX_PRESETS } from '../hooks/usePlantTelemetry';
import type { CloudDiagnostics, ConnectionMode, SandboxPresetId } from '../types';

interface ConnectionModalProps {
  open: boolean;
  onClose: () => void;
  connectionMode: ConnectionMode;
  onSelectMode: (mode: ConnectionMode) => void;
  directUrl: string;
  onSaveDirectUrl: (url: string) => void;
  onApplyPreset: (id: SandboxPresetId) => void;
  cloudConfigured: boolean;
  cloudDiagnostics: CloudDiagnostics;
}

const TUNNEL_CMD = 'cloudflared tunnel --url http://192.168.1.175';
const QUICK_ENDPOINTS = ['http://192.168.1.175', 'http://smartplant.local'];

const HARDWARE_SOURCES: {
  id: Exclude<ConnectionMode, 'sandbox'>;
  label: string;
  caption: string;
  icon: typeof Globe;
}[] = [
  { id: 'direct', label: 'Direct URL', caption: 'ESP32 IP / tunnel', icon: Globe },
  { id: 'proxy', label: 'Local Proxy', caption: 'Wi-Fi Vite /api', icon: Laptop },
  { id: 'cloud', label: 'Supabase Cloud', caption: 'Remote & 7D', icon: Cloud },
];

const PRESET_SHORT_META: Record<SandboxPresetId, string> = {
  lush: '68% · 2.1k lx',
  bench: 'Dry · 0.8 lx',
  directSun: '54% · 14.5k lx',
  rain: '84% · Rain',
  offline: 'BH1750 Fault',
};

export function ConnectionModal({
  open,
  onClose,
  connectionMode,
  onSelectMode,
  directUrl,
  onSaveDirectUrl,
  onApplyPreset,
  cloudConfigured,
  cloudDiagnostics,
}: ConnectionModalProps) {
  const [selectedSource, setSelectedSource] = useState<ConnectionMode>(connectionMode);
  const [urlInput, setUrlInput] = useState(directUrl);
  const [testing, setTesting] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setUrlInput(directUrl);
  }, [directUrl]);

  useEffect(() => {
    if (open) {
      setSelectedSource(connectionMode);
      setTestResult(null);
    }
  }, [open, connectionMode]);

  useEffect(() => {
    if (!open) return;
    prevFocusedRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocusedRef.current?.focus();
    };
  }, [open, onClose]);

  const normalized = normalizeBaseUrl(urlInput);
  const mixedContent = isMixedContentRisk(normalized);

  const handleCopyTunnel = async () => {
    try {
      await navigator.clipboard.writeText(TUNNEL_CMD);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleTestDirect = async () => {
    if (!normalized) return;
    setTesting(true);
    setTestResult(null);
    const start = performance.now();
    try {
      const snap = await fetchEsp32Telemetry('direct', normalized);
      const ms = Math.round(performance.now() - start);
      onSaveDirectUrl(normalized);
      onSelectMode('direct');
      setTestResult({
        ok: true,
        msg: `Connected in ${ms} ms · RSSI ${snap.rssi} dBm`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to reach ESP32.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveWithoutTest = () => {
    if (!normalized) return;
    onSaveDirectUrl(normalized);
    onSelectMode('direct');
    onClose();
  };

  const activeSummary =
    connectionMode === 'direct'
      ? `Direct · ${directUrl.replace(/^https?:\/\//, '')}`
      : connectionMode === 'proxy'
        ? 'Local Proxy · /api'
        : connectionMode === 'cloud'
          ? `Cloud · ${cloudDiagnostics.deviceId}`
          : 'Sandbox';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="connDialogTitle"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] shadow-2xl"
            style={{ boxShadow: 'inset 0 1px 0 var(--specular-top), var(--float-shadow)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
              <h2 id="connDialogTitle" className="font-display text-base font-semibold text-[var(--text-primary)]">
                Data Source
              </h2>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close connection settings"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 overflow-y-auto px-5 py-4">
              {/* Section 1: Source Picker */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--text-muted)]">Live Hardware</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Live hardware sources">
                    {HARDWARE_SOURCES.map(({ id, label, caption, icon: Icon }) => {
                      const isSelected = selectedSource === id;
                      const isActive = connectionMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => {
                            setSelectedSource(id);
                            setTestResult(null);
                          }}
                          className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition ${
                            isSelected
                              ? 'border-[var(--focus-ring)] bg-[var(--bg-subtle)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isSelected ? 'text-[var(--v12)]' : 'text-[var(--text-secondary)]'
                              }`}
                            />
                            {isActive ? (
                              <span className="h-2 w-2 rounded-full bg-[var(--v12)]" title="Active source" />
                            ) : id === 'cloud' && !cloudConfigured ? (
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">Setup</span>
                            ) : null}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-[var(--text-primary)]">{label}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{caption}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--text-muted)]">Simulation</div>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedSource === 'sandbox'}
                    onClick={() => {
                      setSelectedSource('sandbox');
                      setTestResult(null);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      selectedSource === 'sandbox'
                        ? 'border-[var(--focus-ring)] bg-[var(--bg-subtle)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Sparkles
                        className={`h-4 w-4 shrink-0 ${
                          selectedSource === 'sandbox' ? 'text-[var(--lux)]' : 'text-[var(--text-secondary)]'
                        }`}
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">Sandbox Mode</span>
                        <span className="ml-2 text-[11px] text-[var(--text-muted)]">No ESP32 required</span>
                      </div>
                    </div>
                    {connectionMode === 'sandbox' && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--v20)]" title="Active source" />
                    )}
                  </button>
                </div>
              </div>

              {/* Divider */}
              <div className="border-t border-[var(--border-hairline)]" />

              {/* Section 2: Focused Settings Panel */}
              <section aria-live="polite" className="space-y-3">
                {selectedSource === 'direct' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="directUrlInput" className="text-xs font-semibold text-[var(--text-primary)]">
                        ESP32 Address
                      </label>
                      {!cloudConfigured && (
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">Default</span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="directUrlInput"
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && normalized && !testing) {
                            e.preventDefault();
                            void handleTestDirect();
                          }
                        }}
                        placeholder="http://192.168.1.175"
                        className="h-10 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-recessed)] px-3 font-mono text-xs text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        disabled={testing || !normalized}
                        onClick={handleTestDirect}
                        className="h-10 shrink-0 rounded-xl bg-[var(--primary-bg)] px-4 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)] disabled:opacity-50"
                      >
                        {testing ? 'Testing...' : 'Connect'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {QUICK_ENDPOINTS.map((ep) => (
                          <button
                            key={ep}
                            type="button"
                            onClick={() => setUrlInput(ep)}
                            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          >
                            {ep.replace(/^https?:\/\//, '')}
                          </button>
                        ))}
                      </div>
                      {connectionMode !== 'direct' && normalized && (
                        <button
                          type="button"
                          onClick={handleSaveWithoutTest}
                          className="text-xs font-medium text-[var(--v20)] transition hover:underline"
                        >
                          Use anyway
                        </button>
                      )}
                    </div>

                    {testResult && (
                      <p
                        className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                          testResult.ok
                            ? 'border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)]'
                            : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        {testResult.ok ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        ) : (
                          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        )}
                        <span>{testResult.msg}</span>
                      </p>
                    )}

                    {mixedContent && (
                      <div className="space-y-2 rounded-xl border border-[var(--lux-border)] bg-[var(--lux-soft)] p-2.5 text-xs text-[var(--text-primary)]">
                        <div className="flex items-center gap-2">
                          <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--lux)]" />
                          <span>HTTPS blocks local HTTP IPs. Use Cloud, Sandbox, or an HTTPS tunnel:</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated-solid)] px-2.5 py-1.5 font-mono text-[11px]">
                          <code className="truncate text-[var(--text-primary)]">{TUNNEL_CMD}</code>
                          <button
                            type="button"
                            onClick={handleCopyTunnel}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                          >
                            {copiedCmd ? (
                              <Check className="h-3 w-3 text-[var(--v12)]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedCmd ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {selectedSource === 'proxy' && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">Local Vite Proxy</div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Forwards <span className="font-mono text-[var(--text-primary)]">/api/*</span> via{' '}
                        <span className="font-mono text-[var(--text-primary)]">VITE_ESP32_URL</span> on home Wi-Fi.
                      </p>
                    </div>
                    {connectionMode === 'proxy' ? (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--v12)]">
                        <CheckCircle2 className="h-4 w-4" />
                        Active
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMode('proxy');
                          onClose();
                        }}
                        className="h-9 shrink-0 rounded-xl bg-[var(--primary-bg)] px-4 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)]"
                      >
                        Use Proxy
                      </button>
                    )}
                  </div>
                )}

                {selectedSource === 'cloud' && (
                  <div className="space-y-2.5">
                    {cloudConfigured ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                            <span>Supabase Cloud</span>
                            <span className="font-mono text-[11px] font-normal text-[var(--text-muted)]">
                              {cloudDiagnostics.deviceId} · Default
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Live 5s Realtime sync, 7D history &amp; remote calibration.
                          </p>
                        </div>
                        {connectionMode === 'cloud' ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--v12)]">
                            <CheckCircle2 className="h-4 w-4" />
                            Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectMode('cloud');
                              onClose();
                            }}
                            className="h-9 shrink-0 rounded-xl bg-[var(--primary-bg)] px-4 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)]"
                          >
                            Use Cloud
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs text-[var(--text-secondary)]">
                        <div className="font-semibold text-[var(--text-primary)]">Supabase Setup</div>
                        <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
                          <li>
                            Run <span className="font-mono text-[var(--text-primary)]">supabase/schema.sql</span>.
                          </li>
                          <li>
                            Set <span className="font-mono text-[var(--text-primary)]">VITE_SUPABASE_URL</span> &amp;{' '}
                            <span className="font-mono text-[var(--text-primary)]">VITE_SUPABASE_ANON_KEY</span>.
                          </li>
                          <li>
                            Flash <span className="font-mono text-[var(--text-primary)]">include/secrets.h</span> to
                            ESP32.
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>
                )}

                {selectedSource === 'sandbox' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">Presets</span>
                      {connectionMode !== 'sandbox' && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMode('sandbox');
                            onClose();
                          }}
                          className="h-8 rounded-lg bg-[var(--primary-bg)] px-3 text-xs font-semibold text-[var(--primary-text)] transition hover:bg-[var(--primary-hover)]"
                        >
                          Use Sandbox
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(Object.keys(SANDBOX_PRESETS) as SandboxPresetId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onApplyPreset(id);
                            onClose();
                          }}
                          className="flex flex-col items-start rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                        >
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {SANDBOX_PRESETS[id].label}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            {PRESET_SHORT_META[id]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-5 py-3">
              <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    connectionMode === 'sandbox' ? 'bg-[var(--v20)]' : 'bg-[var(--v12)]'
                  }`}
                />
                <span className="truncate font-mono text-[11px]" title={activeSummary}>
                  {activeSummary}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
