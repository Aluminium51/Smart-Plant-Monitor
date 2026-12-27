import { Component, type ComponentRef, type ErrorInfo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { CameraPreset, ProbeFocus, ThemeMode } from '../../types';
import { classifyLux } from '../../utils/sensorFormat';
import { SmartPlantModel } from './SmartPlantModel';
import { SunEnvironment } from './SunEnvironment';
import { RainSystem } from './RainSystem';

interface BioDomeSceneProps {
  v12Pct: number;
  v20Pct: number;
  v12Raw?: number;
  v20Raw?: number;
  lux: number | null;
  bh1750Ok: boolean;
  alertThreshold: number;
  rainActive: boolean;
  cameraPreset: CameraPreset;
  cameraResetNonce: number;
  autoRotate: boolean;
  focusedProbe: ProbeFocus;
  onSelectProbe: (probe: ProbeFocus) => void;
  theme: ThemeMode;
  isActive?: boolean;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [0.16, 1.84, 5.1], target: [0, 0.46, 0] },
  probes: { pos: [0.0, 1.16, 2.55], target: [0, 0.2, 0.42] },
  canopy: { pos: [1.85, 2.8, 3.05], target: [0, 0.76, 0] },
};

const PROBE_CAMERA_TARGETS: Record<Exclude<ProbeFocus, 'none'>, { pos: [number, number, number]; target: [number, number, number] }> = {
  v1_2: { pos: [-0.88, 1.12, 2.38], target: [-0.42, 0.22, 0.42] },
  v2_0: { pos: [0.88, 1.12, 2.38], target: [0.42, 0.22, 0.42] },
};

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function CameraRig({
  preset,
  resetNonce,
  focusedProbe,
  autoRotate,
  reducedMotion,
}: {
  preset: CameraPreset;
  resetNonce: number;
  focusedProbe: ProbeFocus;
  autoRotate: boolean;
  reducedMotion: boolean;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);
  const transitioning = useRef(false);
  const isPortrait = size.height > 0 && size.width / size.height < 0.85;

  useEffect(() => {
    const cfg =
      focusedProbe !== 'none' && preset === 'probes'
        ? PROBE_CAMERA_TARGETS[focusedProbe]
        : CAMERA_PRESETS[preset];
    // Gently pull back camera on portrait phone viewports so full Bio-Dome + planter frame cleanly
    const distMul = isPortrait && preset === 'overview' ? 1.24 : isPortrait ? 1.12 : 1.0;
    const targetYOffset = isPortrait && preset === 'overview' ? -0.1 : 0;
    desiredPos.set(cfg.pos[0] * distMul, cfg.pos[1] * (isPortrait && preset === 'overview' ? 1.12 : 1), cfg.pos[2] * distMul);
    desiredTarget.set(cfg.target[0], cfg.target[1] + targetYOffset, cfg.target[2]);
    transitioning.current = true;
  }, [preset, resetNonce, focusedProbe, isPortrait, desiredPos, desiredTarget]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !transitioning.current) return;
    const step = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 6.5);
    camera.position.lerp(desiredPos, step);
    controls.target.lerp(desiredTarget, step);
    controls.update();
    if (
      camera.position.distanceTo(desiredPos) < 0.02 &&
      controls.target.distanceTo(desiredTarget) < 0.02
    ) {
      transitioning.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.07}
      autoRotate={autoRotate && !reducedMotion}
      autoRotateSpeed={0.58}
      minDistance={1.85}
      maxDistance={6.9}
      minPolarAngle={0.32}
      maxPolarAngle={Math.PI * 0.485}
      onStart={() => {
        transitioning.current = false;
      }}
    />
  );
}

function FallbackBioDome({
  v12Pct,
  v20Pct,
  lux,
  rainActive,
}: {
  v12Pct: number;
  v20Pct: number;
  lux: number | null;
  rainActive: boolean;
}) {
  const avg = Math.round((v12Pct + v20Pct) / 2);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
      <svg width="204" height="204" viewBox="0 0 200 200" fill="none" aria-hidden="true">
        <path
          d="M28 134a72 72 0 0 1 144 0"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1.25"
        />
        <ellipse cx="100" cy="146" rx="64" ry="13" stroke="#38bdf8" strokeOpacity="0.38" strokeWidth="1.25" />
        <path d="M100 132V72" stroke="#196541" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M100 108C66 108 44 86 44 56c28 2 56 20 56 52Z" fill="#1b8f5c" fillOpacity="0.88" />
        <path d="M100 94c0-32 24-50 54-50 0 30-22 50-54 50Z" fill="#2eb872" fillOpacity="0.92" />
        <path d="M100 78C89 65 89 47 100 32c11 15 11 33 0 46Z" fill="#5ce085" fillOpacity="0.92" />
        <path d="M62 132h76l-9 34H71l-9-34Z" fill="#1c2838" stroke="#34d399" strokeOpacity="0.65" strokeWidth="1.5" />
        <line x1="68" y1="138" x2="132" y2="138" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
        {rainActive && (
          <g stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" opacity="0.85">
            <line x1="64" y1="24" x2="60" y2="38" />
            <line x1="100" y1="16" x2="96" y2="30" />
            <line x1="136" y1="24" x2="132" y2="38" />
          </g>
        )}
      </svg>
      <div className="space-y-1">
        <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
          2D Habitat Fallback Active
        </p>
        <p className="font-mono text-xs text-[var(--text-secondary)] tnum">
          Moisture avg {avg}% · Light {lux !== null ? `${lux.toFixed(0)} lx` : 'Offline'}
        </p>
      </div>
    </div>
  );
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Gracefully fall back to 2D habitat view
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function BioDomeScene(props: BioDomeSceneProps) {
  const [webglReady, setWebglReady] = useState(true);
  const reducedMotion = usePrefersReducedMotion();
  const isActive = props.isActive ?? true;

  useEffect(() => {
    setWebglReady(hasWebGL());
  }, []);

  const luxInfo = classifyLux(props.lux, props.bh1750Ok);
  const stageAtmosphere =
    props.theme === 'dark'
      ? props.rainActive
        ? 'radial-gradient(ellipse 85% 65% at 50% 8%, rgba(56, 189, 248, 0.2), transparent 68%), radial-gradient(ellipse 70% 50% at 50% 96%, rgba(52, 211, 153, 0.12), transparent 65%)'
        : luxInfo.zoneIndex >= 3
          ? 'radial-gradient(ellipse 80% 60% at 68% 8%, rgba(251, 191, 36, 0.2), transparent 68%), radial-gradient(ellipse 65% 50% at 50% 96%, rgba(52, 211, 153, 0.11), transparent 65%)'
          : luxInfo.zoneIndex === 2
            ? 'radial-gradient(ellipse 80% 60% at 64% 10%, rgba(251, 191, 36, 0.13), transparent 68%), radial-gradient(ellipse 65% 50% at 50% 96%, rgba(56, 189, 248, 0.1), transparent 65%)'
            : 'radial-gradient(ellipse 80% 60% at 34% 12%, rgba(56, 189, 248, 0.16), transparent 68%), radial-gradient(ellipse 65% 50% at 50% 96%, rgba(52, 211, 153, 0.08), transparent 65%)'
      : props.rainActive
        ? 'radial-gradient(ellipse 90% 65% at 50% 8%, rgba(14, 165, 233, 0.2), transparent 66%), linear-gradient(180deg, rgba(219, 234, 247, 0.92) 0%, rgba(236, 243, 250, 0.88) 58%, rgba(214, 226, 238, 0.94) 100%)'
        : luxInfo.zoneIndex >= 2
          ? 'radial-gradient(ellipse 85% 60% at 72% 8%, rgba(251, 191, 36, 0.2), transparent 66%), linear-gradient(180deg, rgba(226, 238, 248, 0.9) 0%, rgba(240, 245, 251, 0.88) 58%, rgba(216, 227, 238, 0.94) 100%)'
          : 'radial-gradient(ellipse 85% 60% at 36% 12%, rgba(14, 165, 233, 0.16), transparent 66%), linear-gradient(180deg, rgba(220, 232, 244, 0.92) 0%, rgba(235, 242, 249, 0.88) 58%, rgba(212, 224, 236, 0.94) 100%)';

  const fallback = (
    <FallbackBioDome
      v12Pct={props.v12Pct}
      v20Pct={props.v20Pct}
      lux={props.lux}
      rainActive={props.rainActive}
    />
  );

  if (!webglReady) return fallback;

  return (
    <div
      className="absolute inset-0"
      style={{ backgroundImage: stageAtmosphere, transition: 'background-image 650ms ease' }}
    >
      <WebGLErrorBoundary fallback={fallback}>
        <Canvas
          shadows
          dpr={[1, 2]}
          frameloop={isActive ? 'always' : 'never'}
          camera={{ position: CAMERA_PRESETS.overview.pos, fov: 37, near: 0.1, far: 40 }}
          gl={{
            antialias: true,
            alpha: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          style={{ width: '100%', height: '100%', display: 'block' }}
        >
          <SunEnvironment
            lux={props.lux}
            bh1750Ok={props.bh1750Ok}
            theme={props.theme}
            reducedMotion={reducedMotion}
          />

          <SmartPlantModel
            v12Pct={props.v12Pct}
            v20Pct={props.v20Pct}
            v12Raw={props.v12Raw}
            v20Raw={props.v20Raw}
            lux={props.lux}
            bh1750Ok={props.bh1750Ok}
            alertThreshold={props.alertThreshold}
            rainActive={props.rainActive}
            cameraPreset={props.cameraPreset}
            focusedProbe={props.focusedProbe}
            onSelectProbe={props.onSelectProbe}
            theme={props.theme}
            reducedMotion={reducedMotion}
          />

          <RainSystem active={props.rainActive} theme={props.theme} reducedMotion={reducedMotion} />

          {/* Ambient floating bio-motes inside the orbital dome */}
          <Sparkles
            count={reducedMotion ? 8 : 26}
            scale={[3.4, 2.5, 3.4]}
            position={[0, 0.88, 0]}
            size={1.55}
            speed={reducedMotion ? 0 : 0.2}
            opacity={props.theme === 'dark' ? 0.34 : 0.24}
            color={
              luxInfo.zoneIndex >= 3
                ? '#fde68a'
                : props.theme === 'dark'
                  ? '#7dd3fc'
                  : '#0284c7'
            }
          />

          <ContactShadows
            position={[0, -1.0, 0]}
            opacity={props.theme === 'dark' ? 0.56 : 0.36}
            scale={5.4}
            blur={2.2}
            far={2.8}
          />

          <CameraRig
            preset={props.cameraPreset}
            resetNonce={props.cameraResetNonce}
            focusedProbe={props.focusedProbe}
            autoRotate={props.autoRotate}
            reducedMotion={reducedMotion}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
