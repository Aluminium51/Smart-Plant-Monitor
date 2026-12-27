import type { CalibrateRequest, CalibrateResponse, ConnectionMode, TelemetrySnapshot } from '../types';

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function isMixedContentRisk(baseUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'https:' && /^http:\/\//i.test(baseUrl);
}

export function buildApiUrl(mode: ConnectionMode, directUrl: string, path: string): string {
  if (mode === 'direct') {
    const base = normalizeBaseUrl(directUrl);
    return `${base}${path}`;
  }
  return path;
}

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseJsonSafely<T>(res: Response, endpointLabel: string): Promise<T | null> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (/text\/html/i.test(contentType) || trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
    throw new Error(
      `${endpointLabel} returned HTML instead of ESP32 JSON. Check VITE_ESP32_URL or switch to Sandbox / Direct URL.`,
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export function formatEsp32FetchError(
  err: unknown,
  mode: ConnectionMode,
  directUrl: string,
): string {
  const base = normalizeBaseUrl(directUrl) || 'http://192.168.1.175';

  if (mode === 'direct' && isMixedContentRisk(base)) {
    return `Browser blocked connecting to local ${base} from this HTTPS page (Mixed Content).`;
  }

  if (err instanceof Error && err.name === 'AbortError') {
    return mode === 'direct'
      ? `Connection timed out — ESP32 did not respond at ${base}.`
      : 'Connection timed out — local proxy could not reach the ESP32.';
  }

  if (err instanceof TypeError) {
    return mode === 'direct'
      ? `Could not reach ESP32 at ${base} — check USB power, 2.4 GHz Wi-Fi, or IP address.`
      : 'Could not reach local /api proxy — make sure the ESP32 is powered on the same Wi-Fi.';
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return mode === 'direct'
    ? `Unable to connect to ESP32 at ${base}.`
    : 'Unable to connect to ESP32.';
}

export async function fetchEsp32Telemetry(
  mode: ConnectionMode,
  directUrl: string,
): Promise<TelemetrySnapshot> {
  const url = buildApiUrl(mode, directUrl, '/api/data');
  let res: Response;
  try {
    res = await fetchWithTimeout(url, { cache: 'no-store' }, 3500);
  } catch (err) {
    throw new Error(formatEsp32FetchError(err, mode, directUrl));
  }
  if (!res.ok) {
    throw new Error(`ESP32 returned HTTP ${res.status} at ${mode === 'direct' ? normalizeBaseUrl(directUrl) || url : '/api/data'}.`);
  }
  const data = await parseJsonSafely<TelemetrySnapshot>(res, '/api/data');
  if (!data || typeof data !== 'object' || !data.v1_2 || !data.v2_0) {
    throw new Error('Unexpected response from /api/data — expected ESP32 JSON telemetry.');
  }
  return data;
}

export async function postEsp32Calibration(
  mode: ConnectionMode,
  directUrl: string,
  payload: CalibrateRequest,
): Promise<CalibrateResponse> {
  const url = buildApiUrl(mode, directUrl, '/api/calibrate');
  let res: Response;
  try {
    res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      5000,
    );
  } catch (err) {
    throw new Error(formatEsp32FetchError(err, mode, directUrl));
  }
  const body = await parseJsonSafely<CalibrateResponse>(res, '/api/calibrate');
  if (!res.ok) {
    throw new Error(body?.error || `ESP32 unreachable or rejected update (HTTP ${res.status}).`);
  }
  if (!body || body.ok === false) {
    throw new Error(body?.error || 'Calibration request returned an invalid response.');
  }
  return body;
}
