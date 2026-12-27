import type { HistoryPoint, HistoryRange, LuxClassification } from '../types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mapRawToPercent(raw: number, dry: number, wet: number): number {
  if (dry === wet) return 0;
  const pct = ((dry - raw) / (dry - wet)) * 100;
  return Math.round(clamp(pct, 0, 100) * 10) / 10;
}

export function mapPercentToRaw(pct: number, dry: number, wet: number): number {
  const ratio = clamp(pct, 0, 100) / 100;
  return Math.round(clamp(dry - ratio * (dry - wet), 0, 4095));
}

export function formatUptime(seconds: number | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '--:--';
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${pad(m)}m`;
  return `${pad(m)}m ${pad(r)}s`;
}

export function formatTimeLabel(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatHistoryLabel(ts: number, range: HistoryRange): string {
  if (range === 'live') return formatTimeLabel(ts);
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (range === '7d') {
    return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()} ${hm}`;
  }
  return hm;
}

export function formatLuxValue(lux: number | null | undefined): string {
  if (lux === null || lux === undefined || !Number.isFinite(lux)) return 'Offline';
  if (lux >= 10000) return Math.round(lux).toLocaleString();
  if (lux >= 100) return lux.toFixed(0);
  return lux.toFixed(1);
}

export function classifyLux(lux: number | null, bh1750Ok: boolean): LuxClassification {
  if (!bh1750Ok || lux === null || !Number.isFinite(lux)) {
    return {
      label: 'Offline',
      zoneIndex: -1,
      hint: 'Check 3.3V power, GND, SDA (21) & SCL (22)',
      positionPct: 0,
      sunFactor: 0.15,
    };
  }

  const safeLux = Math.max(0, lux);
  if (safeLux < 50) {
    const pos = (Math.log10(1 + safeLux) / Math.log10(51)) * 25;
    return {
      label: 'Dark',
      zoneIndex: 0,
      hint: 'Low ambient / nocturnal light (< 50 lx)',
      positionPct: clamp(pos, 0, 25),
      sunFactor: clamp((pos / 25) * 0.22, 0.04, 0.22),
    };
  }

  if (safeLux < 500) {
    const pos = 25 + ((Math.log10(safeLux) - Math.log10(50)) / (Math.log10(500) - Math.log10(50))) * 25;
    return {
      label: 'Shade',
      zoneIndex: 1,
      hint: 'Soft indoor shade (50–500 lx)',
      positionPct: clamp(pos, 25, 50),
      sunFactor: clamp(0.22 + ((pos - 25) / 25) * 0.28, 0.22, 0.5),
    };
  }

  if (safeLux < 5000) {
    const pos = 50 + ((Math.log10(safeLux) - Math.log10(500)) / (Math.log10(5000) - Math.log10(500))) * 25;
    return {
      label: 'Indirect',
      zoneIndex: 2,
      hint: 'Bright indirect daylight (500–5,000 lx)',
      positionPct: clamp(pos, 50, 75),
      sunFactor: clamp(0.5 + ((pos - 50) / 25) * 0.28, 0.5, 0.78),
    };
  }

  const pos = 75 + Math.min(1, Math.log10(safeLux / 5000)) * 25;
  return {
    label: 'Bright Sun',
    zoneIndex: 3,
    hint: 'Direct radiant sunlight (5,000+ lx)',
    positionPct: clamp(pos, 75, 100),
    sunFactor: clamp(0.78 + ((pos - 75) / 25) * 0.22, 0.78, 1),
  };
}

export function exportHistoryCsv(history: HistoryPoint[]): void {
  if (history.length === 0) return;
  const header = 'iso_time,local_time,v1_2_percent,v1_2_raw,v2_0_percent,v2_0_raw,drift_percent,lux';
  const rows = history.map((pt) => [
    new Date(pt.timestamp).toISOString(),
    pt.timeLabel,
    pt.v12Pct.toFixed(1),
    pt.v12Raw,
    pt.v20Pct.toFixed(1),
    pt.v20Raw,
    pt.driftPct.toFixed(1),
    pt.lux === null ? '' : pt.lux.toFixed(1),
  ].join(','));

  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `smart-plant-telemetry-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
