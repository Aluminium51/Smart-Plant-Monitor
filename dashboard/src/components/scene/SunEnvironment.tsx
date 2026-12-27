import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer, Line } from '@react-three/drei';
import * as THREE from 'three';
import { classifyLux } from '../../utils/sensorFormat';

interface SunEnvironmentProps {
  lux: number | null;
  bh1750Ok: boolean;
  theme: 'dark' | 'light';
  reducedMotion?: boolean;
}

export function SunEnvironment({ lux, bh1750Ok, theme, reducedMotion = false }: SunEnvironmentProps) {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const sunGroupRef = useRef<THREE.Group>(null);
  const glowPlaneRef = useRef<THREE.Mesh>(null);
  const reticleRef = useRef<THREE.Mesh>(null);
  const sunCoreMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const beamRef = useRef<THREE.Mesh>(null);

  const smoothSun = useRef(0.65);

  const luxInfo = classifyLux(lux, bh1750Ok);
  const targetSun = luxInfo.sunFactor;

  const palette = useMemo(
    () => ({
      nightOrb: new THREE.Color('#93c5fd'),
      shadeOrb: new THREE.Color('#fde68a'),
      brightOrb: new THREE.Color('#fbbf24'),
      nightLight: new THREE.Color('#8ab4f8'),
      dayLight: new THREE.Color('#fff7e4'),
      hotLight: new THREE.Color('#ffe094'),
      scratchOrb: new THREE.Color(),
      scratchLight: new THREE.Color(),
      targetPos: new THREE.Vector3(0, 0.3, 0),
      upAxis: new THREE.Vector3(0, 1, 0),
      sunVec: new THREE.Vector3(),
      midVec: new THREE.Vector3(),
      beamDir: new THREE.Vector3(),
      beamQuat: new THREE.Quaternion(),
    }),
    [],
  );

  // Smooth radial exponential-falloff atmospheric corona shader (zero hard-edged bullseye rings!)
  const coronaShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color('#fbbf24') },
          uIntensity: { value: 0.72 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uIntensity;
          varying vec2 vUv;
          void main() {
            float d = length(vUv - vec2(0.5)) * 2.0;
            float inner = exp(-d * d * 7.5);
            float outer = exp(-d * d * 2.15) * 0.42;
            float edgeFade = smoothstep(1.0, 0.62, d);
            float alpha = (inner + outer) * edgeFade * uIntensity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      }),
    [],
  );

  // Smooth feathered volumetric god-ray cone (Fresnel edge fade + smooth top/bottom falloff, zero sharp tube walls!)
  const beamShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color('#fde68a') },
          uAlpha: { value: 0.14 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uAlpha;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vec3 n = normalize(vNormalView);
            vec3 v = normalize(vViewPos);
            // Soft radial feathering toward silhouette edges
            float radial = pow(clamp(abs(dot(n, v)), 0.0, 1.0), 2.1);
            // Smooth longitudinal falloff from sun orb (vUv.y = 1) down toward canopy (vUv.y = 0)
            float longitudinal = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
            float alpha = radial * longitudinal * uAlpha;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      coronaShaderMat.dispose();
      beamShaderMat.dispose();
    };
  }, [coronaShaderMat, beamShaderMat]);

  // Orbital trajectory arc framed cleanly below top HUD pills on both desktop and mobile
  const arcPoints = useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 56; i += 1) {
      const f = i / 56;
      const angle = THREE.MathUtils.lerp(Math.PI * 0.86, Math.PI * 0.16, f);
      pts.push([Math.cos(angle) * 2.25, Math.sin(angle) * 1.48 + 0.12, -1.75]);
    }
    return pts;
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    smoothSun.current = THREE.MathUtils.lerp(smoothSun.current, targetSun, dt * 2.5);
    const s = smoothSun.current;

    // Position along orbital arc (Low left = Nocturnal -> High right = Bright Sun)
    const arcAngle = THREE.MathUtils.lerp(Math.PI * 0.86, Math.PI * 0.16, s);
    const sx = Math.cos(arcAngle) * 2.25;
    const sy = Math.sin(arcAngle) * 1.48 + 0.12;
    const sz = -1.75;

    if (sunGroupRef.current) {
      sunGroupRef.current.position.set(sx, sy, sz);
      const orbScale = THREE.MathUtils.lerp(0.66, 1.04, s);
      sunGroupRef.current.scale.setScalar(orbScale);
    }

    if (glowPlaneRef.current) {
      glowPlaneRef.current.quaternion.copy(state.camera.quaternion);
    }

    if (reticleRef.current && !reducedMotion) {
      reticleRef.current.rotation.z = t * 0.28;
      reticleRef.current.rotation.x = Math.PI * 0.16 + Math.sin(t * 0.5) * 0.08;
    }

    if (dirLightRef.current) {
      dirLightRef.current.position.set(sx * 1.25, sy * 1.28 + 0.6, sz + 3.0);
      const baseIntensity = theme === 'light' ? 1.35 : 0.92;
      dirLightRef.current.intensity = THREE.MathUtils.lerp(baseIntensity, 3.45, s);
      if (s < 0.45) {
        palette.scratchLight.lerpColors(palette.nightLight, palette.dayLight, s / 0.45);
      } else {
        palette.scratchLight.lerpColors(palette.dayLight, palette.hotLight, (s - 0.45) / 0.55);
      }
      dirLightRef.current.color.copy(palette.scratchLight);
    }

    if (ambientRef.current) {
      const minAmb = theme === 'light' ? 0.65 : 0.34;
      const maxAmb = theme === 'light' ? 0.95 : 0.68;
      ambientRef.current.intensity = THREE.MathUtils.lerp(minAmb, maxAmb, s);
    }

    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(theme === 'light' ? 0.6 : 0.4, 0.96, s);
    }

    if (rimLightRef.current) {
      rimLightRef.current.intensity = THREE.MathUtils.lerp(
        theme === 'dark' ? 1.35 : 0.55,
        theme === 'dark' ? 0.85 : 0.35,
        s,
      );
    }

    if (s < 0.28) {
      palette.scratchOrb.lerpColors(palette.nightOrb, palette.shadeOrb, s / 0.28);
    } else {
      palette.scratchOrb.lerpColors(palette.shadeOrb, palette.brightOrb, (s - 0.28) / 0.72);
    }

    if (sunCoreMatRef.current) {
      sunCoreMatRef.current.color.copy(palette.scratchOrb);
    }

    // Update smooth GLSL corona halo
    coronaShaderMat.uniforms.uColor.value.copy(palette.scratchOrb);
    coronaShaderMat.uniforms.uIntensity.value = bh1750Ok
      ? THREE.MathUtils.lerp(theme === 'dark' ? 0.45 : 0.32, theme === 'dark' ? 0.92 : 0.6, s)
      : 0.16;

    // Update soft feathered volumetric sunbeam cone aimed from sun orb toward canopy
    if (beamRef.current) {
      palette.sunVec.set(sx, sy, sz);
      palette.midVec.copy(palette.sunVec).add(palette.targetPos).multiplyScalar(0.5);
      const dist = palette.sunVec.distanceTo(palette.targetPos);
      beamRef.current.position.copy(palette.midVec);
      beamRef.current.scale.set(1, dist, 1);
      palette.beamDir.subVectors(palette.sunVec, palette.targetPos).normalize();
      palette.beamQuat.setFromUnitVectors(palette.upAxis, palette.beamDir);
      beamRef.current.quaternion.copy(palette.beamQuat);

      const beamAlpha = bh1750Ok
        ? Math.max(0, (s - 0.28) / 0.72) * (theme === 'dark' ? 0.26 : 0.16)
        : 0;
      beamShaderMat.uniforms.uAlpha.value = beamAlpha;
      beamShaderMat.uniforms.uColor.value.copy(palette.scratchOrb);
      beamRef.current.visible = beamAlpha > 0.005;
    }
  });

  return (
    <group>
      {/* Procedural offline IBL Studio Environment keyed by theme so Dark/Light reflections stay crisp */}
      <Environment key={theme} resolution={128} frames={1}>
        <Lightformer
          form="circle"
          intensity={theme === 'dark' ? 1.05 : 1.55}
          position={[2.5, 6.2, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={9}
          color={theme === 'dark' ? '#fff3d6' : '#ffffff'}
        />
        <Lightformer
          form="rect"
          intensity={theme === 'dark' ? 1.15 : 0.85}
          position={[-4, 2, -3]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[7, 4, 1]}
          color="#7dd3fc"
        />
        <Lightformer
          form="rect"
          intensity={theme === 'dark' ? 0.9 : 0.72}
          position={[3.2, 0.6, 4.2]}
          rotation={[0, -Math.PI * 0.78, 0]}
          scale={[6, 3, 1]}
          color="#e2e8f0"
        />
        <Lightformer
          form="circle"
          intensity={0.55}
          position={[0, -3.5, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={8}
          color={theme === 'dark' ? '#123027' : '#cbd5e1'}
        />
      </Environment>

      <ambientLight ref={ambientRef} intensity={0.52} />
      <hemisphereLight
        ref={hemiRef}
        args={[
          theme === 'dark' ? '#93c5fd' : '#e0f2fe',
          theme === 'dark' ? '#0b2219' : '#94a3b8',
          0.56,
        ]}
      />
      <directionalLight
        ref={dirLightRef}
        position={[2.4, 4.2, 2.4]}
        intensity={2.2}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.5}
        shadow-camera-far={14}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-bias={-0.0004}
      />

      {/* Cool cyan bio-rim fill + warm chlorophyll bounce + sculptural front key fill */}
      <pointLight
        ref={rimLightRef}
        position={[-2.7, 1.5, -2.1]}
        intensity={theme === 'dark' ? 1.1 : 0.48}
        color="#38bdf8"
        distance={10}
      />
      <pointLight
        position={[2.4, 0.85, 2.2]}
        intensity={theme === 'dark' ? 0.48 : 0.28}
        color="#6ee7b7"
        distance={8}
      />
      <pointLight
        position={[0.5, -0.2, 3.2]}
        intensity={theme === 'dark' ? 0.72 : 0.24}
        color="#93c5fd"
        distance={7}
      />

      {/* Orbital Sun Trajectory Arc */}
      <Line
        points={arcPoints}
        color={theme === 'dark' ? '#94a3b8' : '#64748b'}
        lineWidth={1}
        transparent
        opacity={theme === 'dark' ? 0.2 : 0.26}
      />

      {/* Sculpted 3D Sun / Moon Orb with Silky Exponential GLSL Corona & Reticle */}
      <group ref={sunGroupRef} position={[1.7, 1.55, -1.75]}>
        <mesh>
          <sphereGeometry args={[0.19, 28, 28]} />
          <meshBasicMaterial ref={sunCoreMatRef} color="#fde68a" />
        </mesh>
        <mesh ref={glowPlaneRef} material={coronaShaderMat} raycast={() => null}>
          <planeGeometry args={[1.65, 1.65]} />
        </mesh>
        <mesh ref={reticleRef} raycast={() => null}>
          <ringGeometry args={[0.285, 0.298, 48]} />
          <meshBasicMaterial
            color={bh1750Ok ? '#fde68a' : '#f43f5e'}
            transparent
            opacity={theme === 'dark' ? 0.45 : 0.55}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Soft Feathered Volumetric Sunbeam Cone (zero sharp cylinder wall lines) */}
      <mesh ref={beamRef} material={beamShaderMat} raycast={() => null}>
        <cylinderGeometry args={[0.22, 1.55, 1, 32, 1, true]} />
      </mesh>
    </group>
  );
}
