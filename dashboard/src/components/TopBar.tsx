import { useRef } from 'react';
import { Activity, Clock, Cpu, Moon, Sliders, Sprout, Sun, Wifi } from 'lucide-react';
import { motion } from 'framer-motion';
import type { ActiveTab, ConnectionMode, ConnectionStatus, HealthSeverity, ThemeMode } from '../types';
import { formatUptime } from '../utils/sensorFormat';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  connectionMode: ConnectionMode;
  connectionStatus: ConnectionStatus;
  healthSeverity: HealthSeverity;
  rssi?: number;
  latencyMs?: number | null;
  uptimeS?: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenConnection: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof Sprout }[] = [
  { id: 'habitat', label: 'Habitat', icon: Sprout },
  { id: 'analytics', label: 'Analytics', icon: Activity },
  { id: 'system', label: 'System', icon: Cpu },
  { id: 'calibrate', label: 'Calibrate', icon: Sliders },
];

/** Authored geometric Orbital Bio-Dome emblem */
function BioDomeMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 14.5a7.5 7.5 0 0 1 15 0"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.55"
      />
      <ellipse
        cx="12"
        cy="17"
        rx="8.5"
        ry="2.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeOpacity="0.45"
      />
      <path
        d="M12 16.5V9.5M12 13c-3 0-4.8-2.1-4.8-4.8 3 0 4.8 1.8 4.8 4.8Zm0-1.6c0-2.8 1.9-4.7 4.8-4.7 0 2.9-1.9 4.7-4.8 4.7Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TopBar({
  activeTab,
  onSelectTab,
  connectionMode,
  connectionStatus,
  healthSeverity,
  rssi,
  latencyMs,
  uptimeS,
  theme,
  onToggleTheme,
  onOpenConnection,
}: TopBarProps) {
  const statusMeta = {
    live: {
      label: connectionMode === 'direct' ? 'Live · Direct' : 'Live · ESP32',
      dot: 'bg-emerald-400',
      pulse: true,
    },
    'cloud-live': {
      label: 'Live · Cloud',
      dot: 'bg-emerald-400',
      pulse: true,
    },
    'cloud-stale': {
      label: 'Sync Delayed',
      dot: 'bg-amber-400',
      pulse: true,
    },
    'cloud-offline': {
      label: 'ESP32 Offline',
      dot: 'bg-rose-400',
      pulse: false,
    },
    sandbox: {
      label: 'Sandbox',
      dot: 'bg-sky-400',
      pulse: true,
    },
    paused: {
      label: 'Paused',
      dot: 'bg-amber-400',
      pulse: false,
    },
    reconnecting: {
      label: 'Reconnecting',
      dot: 'bg-rose-400',
      pulse: true,
    },
    connecting: {
      label: 'Connecting',
      dot: 'bg-slate-400',
      pulse: true,
    },
  }[connectionStatus];

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % NAV_ITEMS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = NAV_ITEMS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      onSelectTab(NAV_ITEMS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-x-2 gap-y-2.5 px-3 py-2.5 sm:gap-3 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('habitat')}
          className="group flex min-w-0 items-center gap-2 rounded-xl text-left sm:gap-2.5"
        >
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--v12-border)] bg-[var(--v12-soft)] text-[var(--v12)] transition-transform duration-200 group-hover:scale-[1.03] sm:h-9 sm:w-9">
            <BioDomeMark />
          </div>
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate font-display text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base">
              Smart Plant
            </h1>
            <span className="hidden shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-[var(--text-muted)] sm:inline">
              BIO-DOME
            </span>
          </div>
        </button>

        {/* Center Segmented Navigation (4-col stacked on phones, horizontal pill row on sm+) */}
        <nav
          role="tablist"
          aria-label="Dashboard views"
          className="order-3 grid w-full grid-cols-4 gap-1 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1 md:order-2 md:flex md:w-auto"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }, idx) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${id}`}
                tabIndex={active ? 0 : -1}
                aria-selected={active}
                aria-controls={`panel-${id}`}
                onClick={() => onSelectTab(id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium leading-tight transition-colors sm:flex-row sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-sm md:flex-none ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="activeNavPill"
                    transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                    className="absolute inset-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated-solid)] shadow-sm"
                    style={{ boxShadow: 'inset 0 1px 0 var(--specular-top), 0 2px 8px -2px rgba(0, 0, 0, 0.25)' }}
                  />
                )}
                <Icon className="relative z-10 h-4 w-4 shrink-0" strokeWidth={1.85} />
                <span className="relative z-10 max-w-full truncate">{label}</span>
                {id === 'system' && (healthSeverity === 'warning' || healthSeverity === 'error') && (
                  <span
                    className={`absolute right-1.5 top-1.5 z-10 h-1.5 w-1.5 rounded-full sm:static sm:h-2 sm:w-2 sm:shrink-0 ${
                      healthSeverity === 'error' ? 'bg-rose-400' : 'bg-amber-400'
                    }`}
                    aria-label={healthSeverity === 'error' ? 'Hardware issue detected' : 'Item needs attention'}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Telemetry + Connection + Theme */}
        <div className="order-2 flex shrink-0 items-center gap-1.5 sm:gap-2 md:order-3">
          <div className="hidden items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)] xl:flex">
            <span className="inline-flex items-center gap-1.5 tnum" title="ESP32 Wi-Fi Signal Strength">
              <Wifi className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {rssi !== undefined ? `${rssi} dBm` : '-- dBm'}
            </span>
            <span className="h-3 w-px bg-[var(--border-hairline)]" />
            <span className="inline-flex items-center gap-1.5 tnum" title="ESP32 Uptime">
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {formatUptime(uptimeS)}
            </span>
            {latencyMs !== null && latencyMs !== undefined && (
              <>
                <span className="h-3 w-px bg-[var(--border-hairline)]" />
                <span className="tnum text-[var(--text-muted)]" title="Latest REST API round-trip ping">
                  {latencyMs} ms
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenConnection}
            className="inline-flex h-8 max-w-[148px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] sm:h-9 sm:max-w-none sm:gap-2 sm:px-3.5 sm:text-xs"
            title="Configure data source or Sandbox mode"
          >
            <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
              {statusMeta.pulse && (
                <span className={`pulse-ring absolute inline-flex h-full w-full rounded-full ${statusMeta.dot}`} />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${statusMeta.dot}`} />
            </span>
            <span className="truncate whitespace-nowrap">{statusMeta.label}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Daylight mode' : 'Switch to Dark Bio-Dome mode'}
            title={theme === 'dark' ? 'Switch to Daylight mode (T)' : 'Switch to Dark Bio-Dome mode (T)'}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] sm:h-9 sm:w-9"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
