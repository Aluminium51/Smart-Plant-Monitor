-- ============================================================================
-- Smart Plant Monitor (ESP32 + Orbital Bio-Dome) — Supabase Schema & RPCs
-- Run this entire script once in Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent).
--
-- Before clicking Run, scroll to the bottom and replace:
--   'CHANGE_ME_DEVICE_SECRET' -> any random secret string (match include/secrets.h)
--   NULL (cal_pin)            -> optional 4-6 digit PIN string (e.g. '1234') or leave NULL
-- ============================================================================

-- 1. Private schema for device credentials (NEVER exposed via PostgREST / anon)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS private.device_auth (
  device_id      TEXT PRIMARY KEY,
  ingest_secret  TEXT NOT NULL,
  cal_pin        TEXT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Live single-row state per ESP32 (drives Realtime push to all phones & Vercel)
CREATE TABLE IF NOT EXISTS public.device_state (
  device_id    TEXT PRIMARY KEY,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  lux          REAL NULL,
  bh1750_ok    BOOLEAN NOT NULL DEFAULT false,
  v12_raw      SMALLINT NOT NULL,
  v12_pct      REAL NOT NULL,
  v20_raw      SMALLINT NOT NULL,
  v20_pct      REAL NOT NULL,
  rssi         SMALLINT NOT NULL DEFAULT 0,
  uptime_s     INTEGER NOT NULL DEFAULT 0,
  system_info  JSONB NULL
);

-- 3. Calibration & alert configuration (synced bidirectionally with ESP32 NVS)
CREATE TABLE IF NOT EXISTS public.device_config (
  device_id        TEXT PRIMARY KEY,
  v12_dry          SMALLINT NOT NULL DEFAULT 2850 CHECK (v12_dry BETWEEN 0 AND 4095),
  v12_wet          SMALLINT NOT NULL DEFAULT 1250 CHECK (v12_wet BETWEEN 0 AND 4095),
  v20_dry          SMALLINT NOT NULL DEFAULT 2750 CHECK (v20_dry BETWEEN 0 AND 4095),
  v20_wet          SMALLINT NOT NULL DEFAULT 1150 CHECK (v20_wet BETWEEN 0 AND 4095),
  alert_threshold  SMALLINT NOT NULL DEFAULT 30   CHECK (alert_threshold BETWEEN 0 AND 100),
  config_version   INTEGER  NOT NULL DEFAULT 1,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_v12_span CHECK (v12_dry <> v12_wet),
  CONSTRAINT chk_v20_span CHECK (v20_dry <> v20_wet)
);

-- 4. Smart-downsampled time-series history (powers 1H / 24H / 7D Analytics & CSV)
CREATE TABLE IF NOT EXISTS public.telemetry_history (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id    TEXT NOT NULL REFERENCES public.device_state(device_id) ON DELETE CASCADE,
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  lux          REAL NULL,
  bh1750_ok    BOOLEAN NOT NULL DEFAULT false,
  v12_raw      SMALLINT NOT NULL,
  v12_pct      REAL NOT NULL,
  v20_raw      SMALLINT NOT NULL,
  v20_pct      REAL NOT NULL,
  drift_pct    REAL NOT NULL,
  rssi         SMALLINT NULL
);

CREATE INDEX IF NOT EXISTS idx_telemetry_device_time
  ON public.telemetry_history (device_id, recorded_at DESC);

-- 5. Enable Row-Level Security (public read-only; all writes go through RPCs)
ALTER TABLE public.device_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read device_state" ON public.device_state;
CREATE POLICY "Public read device_state"
  ON public.device_state FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read device_config" ON public.device_config;
CREATE POLICY "Public read device_config"
  ON public.device_config FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read telemetry_history" ON public.telemetry_history;
CREATE POLICY "Public read telemetry_history"
  ON public.telemetry_history FOR SELECT
  TO anon, authenticated
  USING (true);

-- 6. Enable Supabase Realtime on device_state & device_config (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'device_state'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.device_state;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'device_config'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.device_config;
  END IF;
END
$$;

-- 7. Atomic ESP32 Sync RPC:
--    1 HTTPS POST from ESP32 every 5s -> authenticates device, updates live state,
--    smart-downsamples history, opportunistically prunes >90d rows, and returns config.
CREATE OR REPLACE FUNCTION public.esp32_sync(
  p_device_id       TEXT,
  p_ingest_secret   TEXT,
  p_lux             REAL,
  p_bh1750_ok       BOOLEAN,
  p_v12_raw         INTEGER,
  p_v12_pct         REAL,
  p_v20_raw         INTEGER,
  p_v20_pct         REAL,
  p_rssi            INTEGER,
  p_uptime_s        INTEGER,
  p_system_info     JSONB DEFAULT NULL,
  p_push_config     BOOLEAN DEFAULT FALSE,
  p_v12_dry         INTEGER DEFAULT NULL,
  p_v12_wet         INTEGER DEFAULT NULL,
  p_v20_dry         INTEGER DEFAULT NULL,
  p_v20_wet         INTEGER DEFAULT NULL,
  p_alert_threshold INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_valid         BOOLEAN;
  v_last_rec      RECORD;
  v_should_insert BOOLEAN := FALSE;
  v_cfg           public.device_config%ROWTYPE;
  v_drift         REAL;
BEGIN
  -- Authenticate ESP32 secret
  SELECT EXISTS (
    SELECT 1 FROM private.device_auth
    WHERE device_id = p_device_id AND ingest_secret = p_ingest_secret
  ) INTO v_valid;

  IF NOT v_valid THEN
    RAISE EXCEPTION 'Unauthorized device credentials' USING ERRCODE = '28000';
  END IF;

  -- Upsert live snapshot (triggers Realtime WebSocket broadcast to connected browsers)
  INSERT INTO public.device_state (
    device_id, updated_at, lux, bh1750_ok,
    v12_raw, v12_pct, v20_raw, v20_pct,
    rssi, uptime_s, system_info
  ) VALUES (
    p_device_id, now(),
    CASE WHEN p_bh1750_ok THEN p_lux ELSE NULL END,
    p_bh1750_ok,
    LEAST(4095, GREATEST(0, p_v12_raw)),
    LEAST(100, GREATEST(0, p_v12_pct)),
    LEAST(4095, GREATEST(0, p_v20_raw)),
    LEAST(100, GREATEST(0, p_v20_pct)),
    p_rssi,
    GREATEST(0, p_uptime_s),
    p_system_info
  )
  ON CONFLICT (device_id) DO UPDATE SET
    updated_at  = now(),
    lux         = EXCLUDED.lux,
    bh1750_ok   = EXCLUDED.bh1750_ok,
    v12_raw     = EXCLUDED.v12_raw,
    v12_pct     = EXCLUDED.v12_pct,
    v20_raw     = EXCLUDED.v20_raw,
    v20_pct     = EXCLUDED.v20_pct,
    rssi        = EXCLUDED.rssi,
    uptime_s    = EXCLUDED.uptime_s,
    system_info = EXCLUDED.system_info;

  -- Smart downsampling into telemetry_history:
  -- Insert if >= 60s elapsed OR moisture moved >= 3% OR lux shifted significantly OR BH1750 status flipped
  SELECT recorded_at, lux, bh1750_ok, v12_pct, v20_pct
    INTO v_last_rec
  FROM public.telemetry_history
  WHERE device_id = p_device_id
  ORDER BY recorded_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    v_should_insert := TRUE;
  ELSIF now() - v_last_rec.recorded_at >= INTERVAL '60 seconds' THEN
    v_should_insert := TRUE;
  ELSIF abs(p_v12_pct - v_last_rec.v12_pct) >= 3.0
     OR abs(p_v20_pct - v_last_rec.v20_pct) >= 3.0 THEN
    v_should_insert := TRUE;
  ELSIF p_bh1750_ok IS DISTINCT FROM v_last_rec.bh1750_ok THEN
    v_should_insert := TRUE;
  ELSIF p_bh1750_ok AND v_last_rec.lux IS NOT NULL AND p_lux IS NOT NULL
    AND abs(p_lux - v_last_rec.lux) >= GREATEST(50.0, v_last_rec.lux * 0.25) THEN
    v_should_insert := TRUE;
  END IF;

  IF v_should_insert THEN
    v_drift := round(abs(p_v12_pct - p_v20_pct)::numeric, 1)::real;
    INSERT INTO public.telemetry_history (
      device_id, recorded_at, lux, bh1750_ok,
      v12_raw, v12_pct, v20_raw, v20_pct, drift_pct, rssi
    ) VALUES (
      p_device_id, now(),
      CASE WHEN p_bh1750_ok THEN p_lux ELSE NULL END,
      p_bh1750_ok,
      LEAST(4095, GREATEST(0, p_v12_raw)),
      LEAST(100, GREATEST(0, p_v12_pct)),
      LEAST(4095, GREATEST(0, p_v20_raw)),
      LEAST(100, GREATEST(0, p_v20_pct)),
      v_drift,
      p_rssi
    );

    -- Opportunistic 90-day retention cleanup (~2% of history inserts)
    IF random() < 0.02 THEN
      DELETE FROM public.telemetry_history
      WHERE device_id = p_device_id AND recorded_at < now() - INTERVAL '90 days';
    END IF;
  END IF;

  -- Ensure config row exists
  INSERT INTO public.device_config (device_id)
  VALUES (p_device_id)
  ON CONFLICT (device_id) DO NOTHING;

  -- If ESP32 was calibrated locally on LAN, sync local NVS calibration up to cloud
  IF p_push_config
     AND p_v12_dry BETWEEN 0 AND 4095 AND p_v12_wet BETWEEN 0 AND 4095 AND p_v12_dry <> p_v12_wet
     AND p_v20_dry BETWEEN 0 AND 4095 AND p_v20_wet BETWEEN 0 AND 4095 AND p_v20_dry <> p_v20_wet
     AND p_alert_threshold BETWEEN 0 AND 100
  THEN
    UPDATE public.device_config
    SET v12_dry = p_v12_dry,
        v12_wet = p_v12_wet,
        v20_dry = p_v20_dry,
        v20_wet = p_v20_wet,
        alert_threshold = p_alert_threshold,
        config_version = config_version + 1,
        updated_at = now()
    WHERE device_id = p_device_id;
  END IF;

  SELECT * INTO v_cfg FROM public.device_config WHERE device_id = p_device_id;

  RETURN jsonb_build_object(
    'ok', true,
    'history_recorded', v_should_insert,
    'config_version', v_cfg.config_version,
    'v1_2', jsonb_build_object('dry', v_cfg.v12_dry, 'wet', v_cfg.v12_wet),
    'v2_0', jsonb_build_object('dry', v_cfg.v20_dry, 'wet', v_cfg.v20_wet),
    'alert_threshold', v_cfg.alert_threshold
  );
END;
$$;

-- 8. Remote Web Calibration RPC (supports optional PIN, partial updates, and factory reset)
CREATE OR REPLACE FUNCTION public.update_device_calibration(
  p_device_id       TEXT,
  p_v12_dry         INTEGER DEFAULT NULL,
  p_v12_wet         INTEGER DEFAULT NULL,
  p_v20_dry         INTEGER DEFAULT NULL,
  p_v20_wet         INTEGER DEFAULT NULL,
  p_alert_threshold INTEGER DEFAULT NULL,
  p_reset           BOOLEAN DEFAULT FALSE,
  p_pin             TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
DECLARE
  v_expected_pin TEXT;
  v_exists       BOOLEAN;
  v_cur          public.device_config%ROWTYPE;
  v_v12_dry      INTEGER;
  v_v12_wet      INTEGER;
  v_v20_dry      INTEGER;
  v_v20_wet      INTEGER;
  v_thr          INTEGER;
BEGIN
  SELECT TRUE, cal_pin INTO v_exists, v_expected_pin
  FROM private.device_auth
  WHERE device_id = p_device_id;

  IF NOT COALESCE(v_exists, FALSE) THEN
    RAISE EXCEPTION 'Unknown device_id: %', p_device_id;
  END IF;

  IF v_expected_pin IS NOT NULL AND btrim(v_expected_pin) <> '' THEN
    IF p_pin IS NULL OR btrim(p_pin) <> btrim(v_expected_pin) THEN
      RAISE EXCEPTION 'PIN_REQUIRED: Enter a valid calibration PIN to save changes.' USING ERRCODE = '28000';
    END IF;
  END IF;

  INSERT INTO public.device_config (device_id)
  VALUES (p_device_id)
  ON CONFLICT (device_id) DO NOTHING;

  SELECT * INTO v_cur FROM public.device_config WHERE device_id = p_device_id;

  IF COALESCE(p_reset, FALSE) THEN
    v_v12_dry := 2850;
    v_v12_wet := 1250;
    v_v20_dry := 2750;
    v_v20_wet := 1150;
    v_thr     := 30;
  ELSE
    v_v12_dry := COALESCE(p_v12_dry, v_cur.v12_dry);
    v_v12_wet := COALESCE(p_v12_wet, v_cur.v12_wet);
    v_v20_dry := COALESCE(p_v20_dry, v_cur.v20_dry);
    v_v20_wet := COALESCE(p_v20_wet, v_cur.v20_wet);
    v_thr     := COALESCE(p_alert_threshold, v_cur.alert_threshold);
  END IF;

  IF v_v12_dry < 0 OR v_v12_dry > 4095 OR v_v12_wet < 0 OR v_v12_wet > 4095
     OR v_v20_dry < 0 OR v_v20_dry > 4095 OR v_v20_wet < 0 OR v_v20_wet > 4095 THEN
    RAISE EXCEPTION 'Dry and Wet raw ADC values must be between 0 and 4095.';
  END IF;

  IF v_v12_dry = v_v12_wet OR v_v20_dry = v_v20_wet THEN
    RAISE EXCEPTION 'Dry and Wet raw ADC values cannot be equal for the same sensor.';
  END IF;

  IF v_thr < 0 OR v_thr > 100 THEN
    RAISE EXCEPTION 'Alert threshold must be between 0 and 100%%.';
  END IF;

  UPDATE public.device_config
  SET v12_dry         = v_v12_dry,
      v12_wet         = v_v12_wet,
      v20_dry         = v_v20_dry,
      v20_wet         = v_v20_wet,
      alert_threshold = v_thr,
      config_version  = config_version + 1,
      updated_at      = now()
  WHERE device_id = p_device_id
  RETURNING * INTO v_cur;

  RETURN jsonb_build_object(
    'ok', true,
    'config_version', v_cur.config_version,
    'v1_2', jsonb_build_object('dry', v_cur.v12_dry, 'wet', v_cur.v12_wet),
    'v2_0', jsonb_build_object('dry', v_cur.v20_dry, 'wet', v_cur.v20_wet),
    'alert_threshold', v_cur.alert_threshold
  );
END;
$$;

-- 9. Downsampled Time-Series Query RPC (powers fast 1H / 24H / 7D charts on mobile)
CREATE OR REPLACE FUNCTION public.get_telemetry_history(
  p_device_id  TEXT,
  p_hours      INTEGER DEFAULT 24,
  p_max_points INTEGER DEFAULT 240
)
RETURNS TABLE (
  recorded_at TIMESTAMPTZ,
  lux         REAL,
  bh1750_ok   BOOLEAN,
  v12_raw     SMALLINT,
  v12_pct     REAL,
  v20_raw     SMALLINT,
  v20_pct     REAL,
  drift_pct   REAL,
  rssi        SMALLINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH windowed AS (
    SELECT
      t.recorded_at, t.lux, t.bh1750_ok,
      t.v12_raw, t.v12_pct, t.v20_raw, t.v20_pct, t.drift_pct, t.rssi,
      row_number() OVER (ORDER BY t.recorded_at ASC) AS rn,
      count(*)     OVER () AS total_rows
    FROM public.telemetry_history t
    WHERE t.device_id = p_device_id
      AND t.recorded_at >= now() - make_interval(hours => LEAST(720, GREATEST(1, COALESCE(p_hours, 24))))
  ),
  strided AS (
    SELECT *, GREATEST(1, ceil(total_rows::numeric / LEAST(360, GREATEST(20, COALESCE(p_max_points, 240))))::int) AS step
    FROM windowed
  )
  SELECT
    recorded_at, lux, bh1750_ok,
    v12_raw, v12_pct, v20_raw, v20_pct, drift_pct, rssi
  FROM strided
  WHERE ((rn - 1) % step = 0) OR (rn = total_rows)
  ORDER BY recorded_at ASC;
$$;

-- Expose only the 3 safe RPCs to PostgREST anon/authenticated roles
REVOKE ALL ON FUNCTION public.esp32_sync(TEXT, TEXT, REAL, BOOLEAN, INTEGER, REAL, INTEGER, REAL, INTEGER, INTEGER, JSONB, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.esp32_sync(TEXT, TEXT, REAL, BOOLEAN, INTEGER, REAL, INTEGER, REAL, INTEGER, INTEGER, JSONB, BOOLEAN, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.update_device_calibration(TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_device_calibration(TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, BOOLEAN, TEXT) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_telemetry_history(TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_telemetry_history(TEXT, INTEGER, INTEGER) TO anon, authenticated;

-- 10. Seed default device row (EDIT 'CHANGE_ME_DEVICE_SECRET' BEFORE RUNNING!)
INSERT INTO private.device_auth (device_id, ingest_secret, cal_pin)
VALUES ('plant-01', 'CHANGE_ME_DEVICE_SECRET', NULL)
ON CONFLICT (device_id) DO NOTHING;

INSERT INTO public.device_config (device_id)
VALUES ('plant-01')
ON CONFLICT (device_id) DO NOTHING;
