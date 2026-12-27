import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Globe, Laptop, Sparkles, TriangleAlert, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { fetchEsp32Telemetry, isMixedContentRisk, normalizeBaseUrl } from '../services/esp32Api';
import { SANDBOX_PRESETS } from '../hooks/usePlantTelemetry';
import type { ConnectionMode, SandboxPresetId } from '../types';

interface ConnectionModalProps {
  open: boolean;
  onClose: () => void;
  connectionMode: ConnectionMode;
  onSelectMode: (mode: ConnectionMode) => void;
  directUrl: string;
  onSaveDirectUrl: (url: string) => void;
  onApplyPreset: (id: SandboxPresetId) => void;
}

const TUNNEL_CMD = 'cloudflared tunnel --url http://192.168.1.175';
const QUICK_ENDPOINTS = ['http://192.168.1.175', 'http://smartplant.local'];

export function ConnectionModal({
  open,
  onClose,
  connectionMode,
  onSelectMode,
  directUrl,
  onSaveDirectUrl,
  onApplyPreset,
}: ConnectionModalProps) {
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
        msg: `Connected in ${ms} ms · v1.2 ${snap.v1_2.percent.toFixed(1)}% · RSSI ${snap.rssi} dBm`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: mixedContent
          ? 'Blocked by HTTPS Mixed Content. Use an HTTPS tunnel URL or run locally via Vite.'
          : err instanceof Error
            ? `Failed: ${err.message}`
            : 'Unable to reach ESP32 endpoint.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="connDialogTitle"
            onClick={(e) => e.stopPropagation()}
            className="hud-float max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="connDialogTitle" className="font-display text-base font-semibold text-[var(--text-primary)]">
                Data Source &amp; ESP32 Connection
              </h2>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close connection settings"
                className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Mode 1: Local Vite Proxy */}
              <button
                type="button"
                onClick={() => {
                  onSelectMode('proxy');
                  setTestResult(null);
                }}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  connectionMode === 'proxy'
                    ? 'border-[var(--v12-border)] bg-[var(--v12-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Laptop className="mt-0.5 h-5 w-5 shrink-0 text-[var(--v12)]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      Local PC Proxy (Recommended on LAN)
                    </span>
                    {connectionMode === 'proxy' && (
                      <span className="font-mono text-[11px] font-semibold text-[var(--v12)]">Active</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Forwards <span className="font-mono">/api/*</span> via Vite dev/preview server straight to your
                    ESP32 (<span className="font-mono">VITE_ESP32_URL</span>, default{' '}
                    <span className="font-mono">192.168.1.175</span>) with zero CORS issues.
                  </p>
                </div>
              </button>

              {/* Mode 2: Direct ESP32 IP or HTTPS Tunnel */}
              <div
                className={`space-y-3 rounded-xl border p-3.5 transition ${
                  connectionMode === 'direct'
                    ? 'border-[var(--v20-border)] bg-[var(--v20-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Globe className="mt-0.5 h-5 w-5 shrink-0 text-[var(--v20)]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        Direct ESP32 IP or HTTPS Tunnel
                      </span>
                      {connectionMode === 'direct' && (
                        <span className="font-mono text-[11px] font-semibold text-[var(--v20)]">Active</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Connect directly to <span className="font-mono">http://192.168.1.175</span> (requires updated
                      CORS firmware) or paste a Cloudflare Tunnel URL for remote Vercel viewing.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && normalized && !testing) {
                        e.preventDefault();
                        void handleTestDirect();
                      }
                    }}
                    placeholder="http://192.168.1.175 or https://...trycloudflare.com"
                    aria-label="Direct ESP32 or HTTPS tunnel URL"
                    className="h-10 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 font-mono text-xs text-[var(--text-primary)]"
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

                {/* Quick LAN endpoint chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)]">Quick fill:</span>
                  {QUICK_ENDPOINTS.map((ep) => (
                    <button
                      key={ep}
                      type="button"
                      onClick={() => setUrlInput(ep)}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated-solid)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      {ep.replace(/^https?:\/\//, '')}
                    </button>
                  ))}
                </div>

                {mixedContent && (
                  <div className="space-y-2 rounded-lg border border-[var(--lux-border)] bg-[var(--lux-soft)] p-2.5 text-xs text-[var(--text-primary)]">
                    <div className="flex items-start gap-2">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lux)]" />
                      <div>
                        Browsers block <span className="font-mono">http://</span> LAN requests from{' '}
                        <span className="font-mono">https://</span> pages. Expose your ESP32 over HTTPS with:
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated-solid)] px-2.5 py-1.5 font-mono text-[11px]">
                      <code className="truncate text-[var(--text-primary)]">{TUNNEL_CMD}</code>
                      <button
                        type="button"
                        onClick={handleCopyTunnel}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                      >
                        {copiedCmd ? <Check className="h-3 w-3 text-[var(--v12)]" /> : <Copy className="h-3 w-3" />}
                        {copiedCmd ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}

                {testResult && (
                  <p
                    className={`flex items-center gap-1.5 text-xs font-medium ${
                      testResult.ok ? 'text-[var(--v12)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <TriangleAlert className="h-4 w-4 shrink-0" />
                    )}
                    <span>{testResult.msg}</span>
                  </p>
                )}
              </div>

              {/* Mode 3: Interactive Sandbox */}
              <div
                className={`space-y-2.5 rounded-xl border p-3.5 transition ${
                  connectionMode === 'sandbox'
                    ? 'border-[var(--v20-border)] bg-[var(--v20-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[var(--lux)]" />
                    <div>
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        Interactive Sandbox (Vercel / Demo)
                      </span>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Drive the 3D plant, sun lighting, and rain particles interactively with presets or live sliders.
                      </p>
                    </div>
                  </div>
                  {connectionMode === 'sandbox' ? (
                    <span className="shrink-0 rounded-lg border border-[var(--v20-border)] bg-[var(--bg-elevated-solid)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--v20)]">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMode('sandbox');
                        onClose();
                      }}
                      className="shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      Use Sandbox
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(Object.keys(SANDBOX_PRESETS) as SandboxPresetId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onApplyPreset(id);
                        onClose();
                      }}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      {SANDBOX_PRESETS[id].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
