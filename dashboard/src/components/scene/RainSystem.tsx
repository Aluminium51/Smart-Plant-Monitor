import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface RainSystemProps {
  active: boolean;
  theme: 'dark' | 'light';
  reducedMotion?: boolean;
}

const DROP_COUNT = 220;
const RIPPLE_COUNT = 20;
const MIST_COUNT = 34;

export function RainSystem({ active, theme, reducedMotion = false }: RainSystemProps) {
  const dropMeshRef = useRef<THREE.InstancedMesh>(null);
  const rippleMeshRef = useRef<THREE.InstancedMesh>(null);
  const mistMeshRef = useRef<THREE.InstancedMesh>(null);
  const dropMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rippleMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const mistMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const rainBlend = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const drops = useMemo(
    () =>
      Array.from({ length: DROP_COUNT }, (_, i) => {
        const angle = (i * 2.39996) % (Math.PI * 2);
        const radius = Math.sqrt((i + 0.5) / DROP_COUNT) * 1.28;
        return {
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          y: 0.25 + ((i * 0.713) % 1) * 4.2,
          speed: 4.8 + ((i * 0.371) % 1) * 2.4,
          len: 0.68 + ((i * 0.529) % 1) * 0.58,
        };
      }),
    [],
  );

  const ripples = useMemo(
    () =>
      Array.from({ length: RIPPLE_COUNT }, (_, i) => {
        const angle = (i / RIPPLE_COUNT) * Math.PI * 2 + 0.4;
        const radius = 0.14 + (i % 5) * 0.14;
        return {
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          age: (i * 0.173) % 1,
          speed: 0.85 + ((i * 0.29) % 1) * 0.5,
        };
      }),
    [],
  );

  const mists = useMemo(
    () =>
      Array.from({ length: MIST_COUNT }, (_, i) => {
        const angle = (i / MIST_COUNT) * Math.PI * 2;
        const radius = 0.22 + (i % 5) * 0.2;
        return {
          x: Math.cos(angle) * radius,
          z: Math.sin(angle) * radius,
          y: 0.18 + ((i * 0.618) % 1) * 1.5,
          speed: 0.25 + ((i * 0.41) % 1) * 0.24,
          phase: (i * 1.31) % (Math.PI * 2),
        };
      }),
    [],
  );

  // Sleek slender raindrop filaments & razor-delicate concentric splash rings
  const dropGeo = useMemo(() => new THREE.CylinderGeometry(0.0018, 0.0055, 0.25, 5), []);
  const rippleGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.036, 0.044, 28);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const mistGeo = useMemo(() => new THREE.SphereGeometry(0.018, 8, 8), []);

  useEffect(() => {
    return () => {
      dropGeo.dispose();
      rippleGeo.dispose();
      mistGeo.dispose();
    };
  }, [dropGeo, rippleGeo, mistGeo]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05) * (reducedMotion ? 0.35 : 1);
    const target = active ? 1 : 0;
    rainBlend.current = THREE.MathUtils.lerp(rainBlend.current, target, Math.min(delta, 0.05) * 3.8);
    const blend = rainBlend.current;

    if (dropMatRef.current) {
      dropMatRef.current.opacity = blend * (theme === 'dark' ? 0.62 : 0.46);
    }
    if (rippleMatRef.current) {
      rippleMatRef.current.opacity = blend * (theme === 'dark' ? 0.48 : 0.38);
    }
    if (mistMatRef.current) {
      mistMatRef.current.opacity = blend * (theme === 'dark' ? 0.28 : 0.2);
    }

    if (blend < 0.01) {
      if (dropMeshRef.current) dropMeshRef.current.visible = false;
      if (rippleMeshRef.current) rippleMeshRef.current.visible = false;
      if (mistMeshRef.current) mistMeshRef.current.visible = false;
      return;
    }

    if (dropMeshRef.current) {
      dropMeshRef.current.visible = true;
      for (let i = 0; i < DROP_COUNT; i += 1) {
        const d = drops[i];
        d.y -= d.speed * dt;
        if (d.y < 0.14) {
          d.y = 4.15 + Math.random() * 0.65;
        }
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, 0, 0.055);
        dummy.scale.set(1, d.len * blend, 1);
        dummy.updateMatrix();
        dropMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      dropMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rippleMeshRef.current) {
      rippleMeshRef.current.visible = true;
      for (let i = 0; i < RIPPLE_COUNT; i += 1) {
        const r = ripples[i];
        r.age += r.speed * dt;
        if (r.age > 1) {
          r.age = 0;
          const a = Math.random() * Math.PI * 2;
          const rad = Math.sqrt(Math.random()) * 0.68;
          r.x = Math.cos(a) * rad;
          r.z = Math.sin(a) * rad;
        }
        // Smooth expand-and-dissolve bell curve so splash ripples never look like thick static O-rings
        const fade = Math.sin(r.age * Math.PI);
        const scale = (0.35 + r.age * 2.4) * blend * (0.35 + 0.65 * fade);
        const rNorm = Math.hypot(r.x, r.z) / 0.86;
        const soilY = 0.07 + Math.max(0, 1 - rNorm * rNorm) * 0.12 + 0.018;
        dummy.position.set(r.x, soilY, r.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(scale, 1, scale);
        dummy.updateMatrix();
        rippleMeshRef.current.setMatrixAt(i, dummy.matrix);
        tmpColor.set(theme === 'dark' ? '#7dd3fc' : '#0284c7').multiplyScalar(0.3 + 0.7 * fade);
        rippleMeshRef.current.setColorAt(i, tmpColor);
      }
      rippleMeshRef.current.instanceMatrix.needsUpdate = true;
      if (rippleMeshRef.current.instanceColor) {
        rippleMeshRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (mistMeshRef.current) {
      mistMeshRef.current.visible = true;
      const t = state.clock.elapsedTime;
      for (let i = 0; i < MIST_COUNT; i += 1) {
        const m = mists[i];
        m.y += m.speed * dt;
        if (m.y > 1.85) m.y = 0.2;
        const driftX = Math.sin(t * 0.9 + m.phase) * 0.085;
        const s = Math.sin(((m.y - 0.2) / 1.65) * Math.PI) * blend;
        dummy.position.set(m.x + driftX, m.y, m.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(0.01, s));
        dummy.updateMatrix();
        mistMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      mistMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const rainColor = theme === 'dark' ? '#7dd3fc' : '#0284c7';

  return (
    <group>
      <instancedMesh ref={dropMeshRef} args={[dropGeo, undefined, DROP_COUNT]} visible={false} raycast={() => null}>
        <meshBasicMaterial ref={dropMatRef} color={rainColor} transparent opacity={0} depthWrite={false} />
      </instancedMesh>

      <instancedMesh ref={rippleMeshRef} args={[rippleGeo, undefined, RIPPLE_COUNT]} visible={false} raycast={() => null}>
        <meshBasicMaterial
          ref={rippleMatRef}
          color="#ffffff"
          transparent
          opacity={0}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      <instancedMesh ref={mistMeshRef} args={[mistGeo, undefined, MIST_COUNT]} visible={false} raycast={() => null}>
        <meshBasicMaterial ref={mistMatRef} color="#bae6fd" transparent opacity={0} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}
