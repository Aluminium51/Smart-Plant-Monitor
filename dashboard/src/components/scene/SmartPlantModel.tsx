import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { CameraPreset, ProbeFocus } from '../../types';
import { clamp, classifyLux } from '../../utils/sensorFormat';
import { createBotanicalTextureSet } from './plantTextures';

interface SmartPlantModelProps {
  v12Pct: number;
  v20Pct: number;
  v12Raw?: number;
  v20Raw?: number;
  lux: number | null;
  bh1750Ok: boolean;
  alertThreshold: number;
  rainActive: boolean;
  cameraPreset: CameraPreset;
  focusedProbe: ProbeFocus;
  onSelectProbe: (probe: ProbeFocus) => void;
  theme: 'dark' | 'light';
  reducedMotion?: boolean;
}

interface LeafSpec {
  azimuth: number;
  stemHeight: number;
  stemLean: number;
  lateralBend: number;
  leafScale: number;
  basePitch: number;
  rollBias: number;
  yawBias: number;
  tier: 'outer' | 'mid' | 'inner';
  variant: 'broad' | 'slender';
  phase: number;
  dew?: { u: number; v: number };
}

/** Exact soil dome surface height so pebbles, aerial roots, beacons & probes sit flush */
function soilSurfaceY(x: number, z: number): number {
  const r = Math.hypot(x, z) / 0.86;
  const dome = Math.max(0, 1 - r * r) * 0.12;
  const grain =
    Math.sin(x * 13.7 + z * 9.3) * 0.01 + Math.cos(x * 21.1 - z * 17.5) * 0.006;
  return dome + grain * (1 - Math.min(1, r) * 0.5);
}

/**
 * Analytic cordate botanical leaf surface evaluator shared by both BufferGeometry creation
 * and dewdrop surface placement — guarantees zero pinched base folds, distortion-free
 * physical UVs, and 100% flush crystal dewdrops.
 */
function evaluateLeafSurface(u: number, v: number, variant: 'broad' | 'slender') {
  const widthMul = variant === 'broad' ? 0.51 : 0.38;
  const lengthMul = variant === 'broad' ? 1.18 : 1.22;
  const lobeDepth = variant === 'broad' ? 0.175 : 0.125;
  const waveAmp = variant === 'broad' ? 0.012 : 0.009;

  const absV = Math.abs(v);
  // Smooth non-degenerate width: basal heart-lobes flare cleanly from u=0 and taper to a graceful drip-tip
  const basalWidth = 0.46 * Math.pow(1 - u, 2.35);
  const bladeEnvelope = 0.9 * Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - 0.14 * Math.pow(u, 3));
  const halfWidth = widthMul * (basalWidth + bladeEnvelope);
  const x = v * halfWidth;

  // Smooth rounded cordate heart-lobes sweeping behind petiole insertion (0,0) with zero pinch
  const lobeBack = Math.pow(1 - u, 2.15) * Math.sin(absV * Math.PI) * lobeDepth;
  const z = u * lengthMul - lobeBack;

  // Natural botanical longitudinal arch + soft open V-cup + subtle margin wave + basal lobe lift
  const archY = Math.sin(u * Math.PI * 0.82) * 0.115 - Math.pow(u, 2.35) * 0.275;
  const vCup = Math.pow(absV, 1.32) * 0.085 * Math.sin(u * Math.PI * 0.92);
  const marginCurl = -Math.pow(absV, 3.6) * 0.026 * Math.sin(u * Math.PI);
  const marginWave =
    Math.sin(u * Math.PI * 3.4 + (v > 0 ? 0.55 : 0)) *
    waveAmp *
    Math.pow(absV, 1.7) *
    Math.sin(u * Math.PI);
  const basalLift = Math.pow(1 - u, 2.3) * Math.sin(absV * Math.PI) * 0.034;
  const midribSpine = Math.exp(-absV * 14) * 0.011 * (1 - u * 0.72);
  const y = archY + vCup + marginCurl + marginWave + basalLift + midribSpine;

  // Distortion-free physical UV mapping aligned 1:1 with plantTextures.ts (sinus at uvY = 0.135, tip at 0.97)
  const uvX = clamp(0.5 + x / (widthMul * 2.16), 0.01, 0.99);
  const uvY = clamp(0.135 + (z / lengthMul) * 0.835, 0.01, 0.99);

  return { x, y, z, uvX, uvY };
}

function createBotanicalLeafGeometry(variant: 'broad' | 'slender'): THREE.BufferGeometry {
  const segU = 22;
  const segV = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu += 1) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv += 1) {
      const v = (iv / segV) * 2 - 1;
      const p = evaluateLeafSurface(u, v, variant);
      positions.push(p.x, p.y, p.z);
      uvs.push(p.uvX, p.uvY);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu += 1) {
    for (let iv = 0; iv < segV; iv += 1) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = (iu + 1) * stride + iv;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gracefully arched tapered petiole stem whose upper curve bends organically
 * into a subtle geniculum collar right at the cordate blade sinus.
 */
function createTaperedStemGeometry(
  height: number,
  lean: number,
  lateralBend: number,
  baseRadius: number,
  tipRadius: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(lateralBend * 0.25, height * 0.4, lean * 0.2),
    new THREE.Vector3(lateralBend * 0.78, height * 0.84, lean * 0.65),
    new THREE.Vector3(lateralBend, height, lean),
  ]);

  const tubularSegments = 18;
  const radialSegments = 9;
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    // Natural basal swell + delicate geniculum knuckle right before blade insertion
    const basalSwell = Math.exp(-t * 9) * baseRadius * 0.28;
    const knuckle = Math.exp(-Math.pow((t - 0.94) / 0.055, 2)) * 0.0045;
    const r = THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(t, 0.72)) + basalSwell + knuckle;

    normal.copy(frames.normals[i]);
    binormal.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegments; j += 1) {
      const v = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(v);
      const sin = Math.sin(v);
      vertex
        .copy(pt)
        .addScaledVector(normal, cos * r)
        .addScaledVector(binormal, sin * r);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(j / radialSegments, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Coiled emerging tropical new-growth unfurling cigar-leaf shoot */
function createUnfurlingShootGeometry(): THREE.BufferGeometry {
  const segU = 20;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu += 1) {
    const u = iu / segU;
    const y = u * 0.62;
    const radius = Math.sin(Math.pow(u, 0.62) * Math.PI) * 0.054 + 0.005 * (1 - u);
    const leanZ = Math.pow(u, 1.85) * 0.1;
    const twist = u * 2.5;

    for (let iv = 0; iv <= segV; iv += 1) {
      const v = iv / segV;
      const theta = v * Math.PI * 2.65 + twist;
      const spiralR = radius * (0.42 + 0.58 * v);
      const x = Math.cos(theta) * spiralR;
      const z = Math.sin(theta) * spiralR + leanZ;
      positions.push(x, y, z);
      uvs.push(v, u);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu += 1) {
    for (let iv = 0; iv < segV; iv += 1) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = (iu + 1) * stride + iv;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Organic papery basal cataphyll bract hugging the emerging petiole crown */
function createBasalSheathGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.042, 0.115, 0.22, 12, 5, true, -0.7, 1.4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const t = (y + 0.11) / 0.22;
    const flare = Math.pow(t, 2.2) * 0.042;
    pos.setZ(i, pos.getZ(i) + flare);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Curved botanical aerial root dipping organically from crown into potting mix */
function createAerialRootGeometry(reach: number, drop: number, bend: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.12, 0.02),
    new THREE.Vector3(bend * 0.4, 0.11, reach * 0.48),
    new THREE.Vector3(bend, 0.04, reach * 0.85),
    new THREE.Vector3(bend * 0.85, -drop, reach),
  ]);
  return new THREE.TubeGeometry(curve, 12, 0.011, 6, false);
}

/** Precision chamfered multi-step matte-ceramic & brushed-metal smart hydro-planter */
function createPlanterGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.71, -0.58),
    new THREE.Vector2(0.78, -0.52),
    new THREE.Vector2(0.84, -0.4),
    new THREE.Vector2(0.96, 0.24),
    new THREE.Vector2(1.01, 0.35),
    new THREE.Vector2(0.985, 0.38),
    new THREE.Vector2(0.985, 0.43),
    new THREE.Vector2(1.03, 0.47),
    new THREE.Vector2(0.98, 0.545),
    new THREE.Vector2(0.9, 0.545),
    new THREE.Vector2(0.865, 0.49),
    new THREE.Vector2(0.855, 0.37),
  ];
  return new THREE.LatheGeometry(pts, 72);
}

/** Tapered matte-black PCB blade matching authentic capacitive soil moisture sensors */
function createProbeBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.056, 0.16);
  shape.lineTo(0.056, 0.16);
  shape.lineTo(0.056, -0.11);
  shape.lineTo(0.0, -0.185);
  shape.lineTo(-0.056, -0.11);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.003,
    bevelThickness: 0.003,
  });
  geo.translate(0, 0, -0.009);
  return geo;
}

function createSoilGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(0.86, 56, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, soilSurfaceY(x, z));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 15 sculpted layered phyllotaxis leaves across outer, mid, and inner tiers.
 * Every blade pitches organically along its arching petiole (zero flat horizontal pancakes),
 * while cleanly framing both front v1.2 and v2.0 capacitive probes for unobstructed clicking.
 */
const LEAF_SPECS: LeafSpec[] = [
  // Outer broad mature velvet canopy (5 anchor heart-leaves framing the front probes)
  { azimuth: 0.96, stemHeight: 0.64, stemLean: 0.44, lateralBend: 0.03, leafScale: 0.98, basePitch: 0.52, rollBias: 0.07, yawBias: 0.04, tier: 'outer', variant: 'broad', phase: 0.1, dew: { u: 0.36, v: 0.34 } },
  { azimuth: 2.04, stemHeight: 0.71, stemLean: 0.45, lateralBend: -0.04, leafScale: 1.04, basePitch: 0.48, rollBias: -0.08, yawBias: -0.05, tier: 'outer', variant: 'broad', phase: 1.3, dew: { u: 0.44, v: -0.3 } },
  { azimuth: 3.16, stemHeight: 0.7, stemLean: 0.44, lateralBend: 0.03, leafScale: 1.0, basePitch: 0.5, rollBias: 0.06, yawBias: 0.04, tier: 'outer', variant: 'broad', phase: 2.5 },
  { azimuth: 4.3, stemHeight: 0.72, stemLean: 0.45, lateralBend: -0.03, leafScale: 1.02, basePitch: 0.48, rollBias: -0.06, yawBias: -0.04, tier: 'outer', variant: 'broad', phase: 3.7, dew: { u: 0.38, v: 0.28 } },
  { azimuth: 5.34, stemHeight: 0.65, stemLean: 0.44, lateralBend: 0.03, leafScale: 0.96, basePitch: 0.53, rollBias: 0.07, yawBias: 0.04, tier: 'outer', variant: 'broad', phase: 4.9, dew: { u: 0.42, v: -0.34 } },

  // Mid arching hero canopy (6 elevated sculptural blades framing — never blocking — the front v1.2/v2.0 probes)
  { azimuth: 0.46, stemHeight: 1.07, stemLean: 0.24, lateralBend: -0.02, leafScale: 0.82, basePitch: 0.26, rollBias: -0.05, yawBias: -0.05, tier: 'mid', variant: 'broad', phase: 0.7, dew: { u: 0.34, v: -0.26 } },
  { azimuth: 1.5, stemHeight: 1.03, stemLean: 0.33, lateralBend: 0.03, leafScale: 0.92, basePitch: 0.42, rollBias: 0.07, yawBias: 0.05, tier: 'mid', variant: 'broad', phase: 1.9 },
  { azimuth: 2.56, stemHeight: 0.98, stemLean: 0.34, lateralBend: -0.02, leafScale: 0.94, basePitch: 0.44, rollBias: -0.05, yawBias: -0.04, tier: 'mid', variant: 'broad', phase: 3.1, dew: { u: 0.48, v: 0.24 } },
  { azimuth: 3.68, stemHeight: 1.0, stemLean: 0.32, lateralBend: 0.04, leafScale: 0.9, basePitch: 0.42, rollBias: 0.06, yawBias: 0.04, tier: 'mid', variant: 'broad', phase: 4.3 },
  { azimuth: 4.82, stemHeight: 0.96, stemLean: 0.31, lateralBend: -0.03, leafScale: 0.87, basePitch: 0.44, rollBias: -0.06, yawBias: -0.04, tier: 'mid', variant: 'slender', phase: 5.0 },
  { azimuth: 5.8, stemHeight: 1.07, stemLean: 0.24, lateralBend: 0.02, leafScale: 0.82, basePitch: 0.26, rollBias: 0.05, yawBias: 0.05, tier: 'mid', variant: 'broad', phase: 5.6, dew: { u: 0.36, v: 0.28 } },

  // Inner young upright sunlit crown tier (4 vibrant tilted juvenile heart-leaves, NEVER flat horizontal)
  { azimuth: 0.88, stemHeight: 1.18, stemLean: 0.22, lateralBend: 0.02, leafScale: 0.68, basePitch: 0.34, rollBias: 0.08, yawBias: 0.06, tier: 'inner', variant: 'slender', phase: 1.1 },
  { azimuth: 2.38, stemHeight: 1.24, stemLean: 0.21, lateralBend: -0.02, leafScale: 0.66, basePitch: 0.3, rollBias: -0.07, yawBias: -0.05, tier: 'inner', variant: 'slender', phase: 2.8, dew: { u: 0.4, v: -0.22 } },
  { azimuth: 3.92, stemHeight: 1.2, stemLean: 0.22, lateralBend: 0.02, leafScale: 0.69, basePitch: 0.32, rollBias: 0.07, yawBias: 0.04, tier: 'inner', variant: 'slender', phase: 4.1 },
  { azimuth: 5.42, stemHeight: 1.22, stemLean: 0.21, lateralBend: -0.02, leafScale: 0.65, basePitch: 0.31, rollBias: -0.08, yawBias: -0.06, tier: 'inner', variant: 'slender', phase: 5.7 },
];

const PEBBLE_COUNT = 34;
const TICK_COUNT = 36;

export function SmartPlantModel({
  v12Pct,
  v20Pct,
  v12Raw,
  v20Raw,
  lux,
  bh1750Ok,
  alertThreshold,
  rainActive,
  cameraPreset,
  focusedProbe,
  onSelectProbe,
  theme,
  reducedMotion = false,
}: SmartPlantModelProps) {
  const [hoveredProbe, setHoveredProbe] = useState<ProbeFocus>('none');

  const orbitalRingRef = useRef<THREE.Group>(null);
  const sunMarkerRef = useRef<THREE.Mesh>(null);
  const statusRingMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const soilMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const shootGroupRef = useRef<THREE.Group>(null);
  const leafGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const dewMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const v12BeaconRef = useRef<THREE.Mesh>(null);
  const v20BeaconRef = useRef<THREE.Mesh>(null);
  const pebbleMeshRef = useRef<THREE.InstancedMesh>(null);
  const tickMeshRef = useRef<THREE.InstancedMesh>(null);

  const smoothHydration = useRef(0.65);
  const smoothSun = useRef(0.65);
  const smoothDew = useRef(0.4);

  const textures = useMemo(() => createBotanicalTextureSet(), []);
  const broadLeafGeo = useMemo(() => createBotanicalLeafGeometry('broad'), []);
  const slenderLeafGeo = useMemo(() => createBotanicalLeafGeometry('slender'), []);
  const unfurlingShootGeo = useMemo(() => createUnfurlingShootGeometry(), []);
  const sheathGeo = useMemo(() => createBasalSheathGeometry(), []);
  const planterGeo = useMemo(() => createPlanterGeometry(), []);
  const soilGeo = useMemo(() => createSoilGeometry(), []);
  const probeBladeGeo = useMemo(() => createProbeBladeGeometry(), []);
  const pebbleGeo = useMemo(() => new THREE.DodecahedronGeometry(0.026, 0), []);
  const dewGeo = useMemo(() => new THREE.SphereGeometry(0.015, 12, 12), []);
  const tickGeo = useMemo(() => new THREE.PlaneGeometry(0.042, 0.007), []);

  const aerialRootGeos = useMemo(
    () => [
      createAerialRootGeometry(0.24, 0.08, 0.03),
      createAerialRootGeometry(0.21, 0.08, -0.04),
      createAerialRootGeometry(0.26, 0.09, 0.05),
      createAerialRootGeometry(0.19, 0.07, -0.02),
      createAerialRootGeometry(0.23, 0.08, 0.03),
    ],
    [],
  );

  const stemGeos = useMemo(
    () =>
      LEAF_SPECS.map((spec) =>
        createTaperedStemGeometry(
          spec.stemHeight,
          spec.stemLean,
          spec.lateralBend,
          spec.tier === 'outer' ? 0.034 : spec.tier === 'mid' ? 0.028 : 0.022,
          spec.tier === 'outer' ? 0.015 : spec.tier === 'mid' ? 0.013 : 0.011,
        ),
      ),
    [],
  );

  const centralShootStemGeo = useMemo(
    () => createTaperedStemGeometry(0.72, 0.06, 0.015, 0.024, 0.014),
    [],
  );

  // Subtle architectural Fresnel optical bio-dome glass shell with soft lower edge feathering
  const bioDomeGlassMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        uniforms: {
          uColor: { value: new THREE.Color('#7dd3fc') },
          uOpacity: { value: 0.16 },
        },
        vertexShader: `
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          varying float vElev;
          void main() {
            vElev = position.y;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          varying float vElev;
          void main() {
            vec3 n = normalize(vNormalView);
            vec3 v = normalize(vViewPos);
            float fresnel = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 3.4);
            float baseFade = smoothstep(0.0, 0.38, vElev);
            float alpha = fresnel * baseFade * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      }),
    [],
  );

  useEffect(() => {
    bioDomeGlassMat.uniforms.uColor.value.set(theme === 'dark' ? '#93c5fd' : '#38bdf8');
    bioDomeGlassMat.uniforms.uOpacity.value = theme === 'dark' ? 0.19 : 0.14;
  }, [theme, bioDomeGlassMat]);

  // Tactile PBR velvet botanical materials with distortion-free venation, bump relief, sheen & clearcoat
  const outerLeafMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#1b8f5c',
        map: textures.leafMap,
        bumpMap: textures.leafBumpMap,
        bumpScale: 0.026,
        roughnessMap: textures.leafRoughnessMap,
        roughness: 0.5,
        metalness: 0.01,
        clearcoat: 0.24,
        clearcoatRoughness: 0.42,
        sheen: 0.48,
        sheenRoughness: 0.56,
        sheenColor: new THREE.Color('#86efac'),
        emissive: new THREE.Color('#0f4a29'),
        emissiveIntensity: 0.07,
        side: THREE.DoubleSide,
      }),
    [textures],
  );

  const innerLeafMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#2eb872',
        map: textures.leafMap,
        bumpMap: textures.leafBumpMap,
        bumpScale: 0.022,
        roughnessMap: textures.leafRoughnessMap,
        roughness: 0.44,
        metalness: 0.01,
        clearcoat: 0.3,
        clearcoatRoughness: 0.36,
        sheen: 0.52,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color('#bbf7d0'),
        emissive: new THREE.Color('#1c6a3a'),
        emissiveIntensity: 0.09,
        side: THREE.DoubleSide,
      }),
    [textures],
  );

  const shootMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#5ce085',
        map: textures.leafMap,
        bumpMap: textures.leafBumpMap,
        bumpScale: 0.012,
        roughness: 0.26,
        metalness: 0.01,
        clearcoat: 0.55,
        clearcoatRoughness: 0.2,
        sheen: 0.35,
        sheenColor: new THREE.Color('#dcfce7'),
        emissive: new THREE.Color('#237a3f'),
        emissiveIntensity: 0.12,
        side: THREE.DoubleSide,
      }),
    [textures],
  );

  const stemMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#196541',
        roughness: 0.54,
        metalness: 0.03,
      }),
    [],
  );

  const sheathMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#3c5238',
        roughness: 0.84,
        metalness: 0.01,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const aerialRootMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#8f7d65',
        roughness: 0.82,
        metalness: 0.02,
      }),
    [],
  );

  const dewMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#f0f9ff',
        roughness: 0.03,
        metalness: 0.04,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        transparent: true,
        opacity: 0.86,
      }),
    [],
  );

  // Clean GPU resource disposal on unmount
  useEffect(() => {
    return () => {
      textures.dispose();
      broadLeafGeo.dispose();
      slenderLeafGeo.dispose();
      unfurlingShootGeo.dispose();
      sheathGeo.dispose();
      planterGeo.dispose();
      soilGeo.dispose();
      probeBladeGeo.dispose();
      pebbleGeo.dispose();
      dewGeo.dispose();
      tickGeo.dispose();
      aerialRootGeos.forEach((g) => g.dispose());
      stemGeos.forEach((g) => g.dispose());
      centralShootStemGeo.dispose();
      bioDomeGlassMat.dispose();
      outerLeafMaterial.dispose();
      innerLeafMaterial.dispose();
      shootMaterial.dispose();
      stemMaterial.dispose();
      sheathMaterial.dispose();
      aerialRootMaterial.dispose();
      dewMaterial.dispose();
    };
  }, [
    textures,
    broadLeafGeo,
    slenderLeafGeo,
    unfurlingShootGeo,
    sheathGeo,
    planterGeo,
    soilGeo,
    probeBladeGeo,
    pebbleGeo,
    dewGeo,
    tickGeo,
    aerialRootGeos,
    stemGeos,
    centralShootStemGeo,
    bioDomeGlassMat,
    outerLeafMaterial,
    innerLeafMaterial,
    shootMaterial,
    stemMaterial,
    sheathMaterial,
    aerialRootMaterial,
    dewMaterial,
  ]);

  // Populate instanced mineral perlite, volcanic lava & orchid bark chips on soil dome once
  useEffect(() => {
    const mesh = pebbleMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < PEBBLE_COUNT; i += 1) {
      const golden = i * 2.39996 + 0.55;
      const rad = 0.2 + Math.sqrt((i + 0.5) / PEBBLE_COUNT) * 0.57;
      const px = Math.cos(golden) * rad;
      const pz = Math.sin(golden) * rad;
      const py = soilSurfaceY(px, pz) + 0.006;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      const isBark = i % 4 === 2;
      const sx = isBark ? 1.25 : 0.62 + ((i * 19) % 10) * 0.065;
      const sy = isBark ? 0.24 : 0.38 + ((i * 7) % 10) * 0.035;
      const sz = isBark ? 0.55 : 0.6 + ((i * 13) % 10) * 0.06;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // Natural perlite grains, volcanic pumice, and warm bark flakes
      color.set(
        i % 4 === 0 ? '#cfc9be' : i % 4 === 1 ? '#44403c' : i % 4 === 2 ? '#6b4f3a' : '#8c7d6b',
      );
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  // Populate instanced degree graduation ticks around the orbital telemetry gimbal ring
  useEffect(() => {
    const mesh = tickMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < TICK_COUNT; i += 1) {
      const rad = (i / TICK_COUNT) * Math.PI * 2;
      const isMajor = i % 9 === 0;
      const radius = isMajor ? 1.36 : 1.345;
      dummy.position.set(Math.cos(rad) * radius, 0, Math.sin(rad) * radius);
      dummy.rotation.set(-Math.PI / 2, 0, -rad);
      dummy.scale.set(isMajor ? 2.1 : 0.9, isMajor ? 1.5 : 0.9, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useEffect(() => {
    document.body.style.cursor = hoveredProbe !== 'none' ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredProbe]);

  // Pre-compute exact mathematical surface coordinates for every crystal leaf dewdrop
  const dewPositions = useMemo(
    () =>
      LEAF_SPECS.map((spec) => {
        if (!spec.dew) return null;
        const p = evaluateLeafSurface(spec.dew.u, spec.dew.v, spec.variant);
        return [p.x, p.y + 0.0085, p.z] as [number, number, number];
      }),
    [],
  );

  // Pre-allocated colors for zero GC churn in useFrame (ACES-calibrated hues)
  const colors = useMemo(
    () => ({
      dryLeaf: new THREE.Color('#8e8c40'),
      midLeaf: new THREE.Color('#167a4e'),
      lushLeaf: new THREE.Color('#1c9961'),
      dryInner: new THREE.Color('#a09f4c'),
      lushInner: new THREE.Color('#30be74'),
      dryShoot: new THREE.Color('#b0ae58'),
      lushShoot: new THREE.Color('#64e490'),
      dryStem: new THREE.Color('#646d3a'),
      lushStem: new THREE.Color('#17623e'),
      drySoil: new THREE.Color('#8b745d'),
      wetSoil: new THREE.Color('#251a12'),
      ringHealthy: new THREE.Color('#10b981'),
      ringWarn: new THREE.Color('#f59e0b'),
      ringDry: new THREE.Color('#f43f5e'),
      scratch: new THREE.Color(),
    }),
    [],
  );

  const avgMoisture = (clamp(v12Pct, 0, 100) + clamp(v20Pct, 0, 100)) / 2;
  const isDryAlert = v12Pct < alertThreshold || v20Pct < alertThreshold;
  const isBorderline = !isDryAlert && avgMoisture < alertThreshold + 12;
  const targetSun = classifyLux(lux, bh1750Ok).sunFactor;

  // Exact soil elevation beneath each probe so pulsing beacon rings sit cleanly ABOVE soil
  const v12SoilLocalY = useMemo(() => soilSurfaceY(-0.44, 0.44) + 0.43 + 0.016, []);
  const v20SoilLocalY = useMemo(() => soilSurfaceY(0.44, 0.44) + 0.43 + 0.016, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const targetHydration = clamp(avgMoisture / 100, 0, 1);
    smoothHydration.current = THREE.MathUtils.lerp(smoothHydration.current, targetHydration, dt * 2.8);
    smoothSun.current = THREE.MathUtils.lerp(smoothSun.current, targetSun, dt * 2.2);

    const h = smoothHydration.current;
    const s = smoothSun.current;

    const dewTarget = rainActive ? 1 : clamp((h - 0.58) / 0.36, 0, 0.78);
    smoothDew.current = THREE.MathUtils.lerp(smoothDew.current, dewTarget, dt * 2.4);

    // Slowly rotate the graduated orbital gimbal ring independently of the sun-tracking azimuth pip
    if (orbitalRingRef.current && !reducedMotion) {
      orbitalRingRef.current.rotation.y = t * 0.08;
    }
    if (sunMarkerRef.current) {
      // Stationary world-space solar azimuth pip matching SunEnvironment arc (left -> right across back arc)
      const markerAngle = THREE.MathUtils.lerp(Math.PI * 0.84, Math.PI * 0.16, s);
      sunMarkerRef.current.position.set(
        Math.cos(markerAngle) * 1.33,
        0.014,
        -Math.sin(markerAngle) * 1.33,
      );
    }

    // Soil wetness darkening & specular sheen
    if (soilMatRef.current) {
      soilMatRef.current.color.lerpColors(colors.drySoil, colors.wetSoil, h);
      soilMatRef.current.roughness = THREE.MathUtils.lerp(0.96, 0.34, h);
      soilMatRef.current.metalness = THREE.MathUtils.lerp(0.02, 0.14, h);
    }

    // Foliage vitality color, waxy cuticle clearcoat, and sunlit subsurface glow
    if (h < 0.5) {
      colors.scratch.lerpColors(colors.dryLeaf, colors.midLeaf, h * 2);
    } else {
      colors.scratch.lerpColors(colors.midLeaf, colors.lushLeaf, (h - 0.5) * 2);
    }
    outerLeafMaterial.color.copy(colors.scratch);
    outerLeafMaterial.roughness = THREE.MathUtils.lerp(0.8, 0.44, h);
    outerLeafMaterial.clearcoat = THREE.MathUtils.lerp(0.06, rainActive ? 0.58 : 0.26, h);
    outerLeafMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.02, 0.14, s * (0.4 + 0.6 * h));

    innerLeafMaterial.color.lerpColors(colors.dryInner, colors.lushInner, h);
    innerLeafMaterial.roughness = THREE.MathUtils.lerp(0.72, 0.38, h);
    innerLeafMaterial.clearcoat = THREE.MathUtils.lerp(0.08, rainActive ? 0.64 : 0.32, h);
    innerLeafMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.03, 0.18, s * (0.45 + 0.55 * h));

    shootMaterial.color.lerpColors(colors.dryShoot, colors.lushShoot, h);
    shootMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.05, 0.22, s);
    stemMaterial.color.lerpColors(colors.dryStem, colors.lushStem, h);

    // Emissive planter health collar (ACES-calibrated intensity so Coral/Emerald stay rich & saturated)
    if (statusRingMatRef.current) {
      const targetRingColor = isDryAlert
        ? colors.ringDry
        : isBorderline
          ? colors.ringWarn
          : colors.ringHealthy;
      statusRingMatRef.current.color.lerp(targetRingColor, dt * 4);
      statusRingMatRef.current.emissive.lerp(targetRingColor, dt * 4);
      const pulse = reducedMotion
        ? 0.92
        : isDryAlert
          ? 0.92 + Math.sin(t * 4.0) * 0.32
          : 0.85 + Math.sin(t * 1.4) * 0.12;
      statusRingMatRef.current.emissiveIntensity = pulse;
    }

    // Phototropism (sunlight perk) + turgor droop + natural breeze / rain tap
    const droop = (1 - h) * 0.5;
    const sunPerk = -s * 0.06 * h;
    const swayAmp = reducedMotion ? 0 : (rainActive ? 0.044 : 0.018) * (0.45 + 0.55 * h);
    const swayFreq = rainActive ? 3.2 : 1.05;

    for (let i = 0; i < LEAF_SPECS.length; i += 1) {
      const grp = leafGroupRefs.current[i];
      if (!grp) continue;
      const spec = LEAF_SPECS[i];
      const tierMul = spec.tier === 'outer' ? 1.0 : spec.tier === 'mid' ? 0.78 : 0.52;
      const swayX = Math.sin(t * swayFreq + spec.phase) * swayAmp;
      const swayZ = Math.cos(t * swayFreq * 0.82 + spec.phase) * swayAmp * 0.7;
      const dryTwist = (1 - h) * (1 - h) * spec.rollBias * 2.1;
      grp.rotation.x = droop * tierMul * 0.75 + sunPerk + swayX;
      grp.rotation.z = spec.rollBias + dryTwist + swayZ;
    }

    // Central emerging shoot breathes and opens subtly with hydration
    if (shootGroupRef.current) {
      const breathe = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.022;
      shootGroupRef.current.rotation.x = -0.05 + droop * 0.32 + breathe;
      shootGroupRef.current.scale.setScalar(THREE.MathUtils.lerp(0.88, 1.08, h));
    }

    // Update glistening flush leaf dewdrops
    for (let i = 0; i < dewMeshRefs.current.length; i += 1) {
      const dew = dewMeshRefs.current[i];
      if (!dew) continue;
      const visible = smoothDew.current > 0.05;
      dew.visible = visible;
      if (visible) {
        const sc = smoothDew.current * (0.85 + Math.sin(t * 1.7 + i) * 0.07);
        dew.scale.set(sc, sc * 0.58, sc);
      }
    }

    // Subtle pulsing soil beacon rings beneath active/hovered probes
    const pulseBeacon = reducedMotion ? 1.0 : 1 + Math.sin(t * 3.6) * 0.09;
    if (v12BeaconRef.current) v12BeaconRef.current.scale.setScalar(pulseBeacon);
    if (v20BeaconRef.current) v20BeaconRef.current.scale.setScalar(pulseBeacon);
  });

  const potColor = theme === 'dark' ? '#1c2838' : '#cdd8e6';
  const accentMetal = theme === 'dark' ? '#48607b' : '#7c92aa';
  const archColor = theme === 'dark' ? '#7dd3fc' : '#64748b';
  const showProbeLabels = cameraPreset === 'probes' || hoveredProbe !== 'none' || focusedProbe !== 'none';
  const v12Active = hoveredProbe === 'v1_2' || focusedProbe === 'v1_2';
  const v20Active = hoveredProbe === 'v2_0' || focusedProbe === 'v2_0';
  const v12Dry = v12Pct < alertThreshold;
  const v20Dry = v20Pct < alertThreshold;

  const htmlTagBase =
    theme === 'dark'
      ? 'bg-slate-950/92 shadow-xl backdrop-blur-md'
      : 'bg-white/95 shadow-lg backdrop-blur-md';

  return (
    <group position={[0, -0.36, 0]}>
      {/* 1. Precision Chamfered Matte-Ceramic & Brushed-Titanium Smart Hydro-Planter */}
      <mesh geometry={planterGeo} castShadow receiveShadow>
        <meshStandardMaterial color={potColor} roughness={0.36} metalness={0.38} />
      </mesh>

      {/* Brushed Metallic Top Rim Accent */}
      <mesh position={[0, 0.545, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.94, 0.012, 12, 72]} />
        <meshStandardMaterial color={accentMetal} roughness={0.26} metalness={0.76} />
      </mesh>

      {/* Recessed Machined Pedestal Foot */}
      <mesh position={[0, -0.62, 0]} receiveShadow>
        <cylinderGeometry args={[0.74, 0.84, 0.09, 64]} />
        <meshStandardMaterial color={accentMetal} roughness={0.28} metalness={0.72} />
      </mesh>

      {/* Lower Equatorial Seam Trim */}
      <mesh position={[0, -0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.855, 0.008, 10, 72]} />
        <meshStandardMaterial color={accentMetal} roughness={0.25} metalness={0.78} />
      </mesh>

      {/* Live Emissive Health Collar Ring */}
      <mesh position={[0, 0.405, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.992, 0.021, 18, 72]} />
        <meshStandardMaterial
          ref={statusRingMatRef}
          color="#10b981"
          emissive="#10b981"
          emissiveIntensity={0.85}
          roughness={0.22}
          metalness={0.18}
        />
      </mesh>

      {/* 2. Floating Precision Orbital Telemetry Gimbal Ring + Stationary Solar Azimuth Pip */}
      <group position={[0, -0.14, 0]}>
        <group ref={orbitalRingRef}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.315, 1.33, 96]} />
            <meshBasicMaterial
              color={theme === 'dark' ? '#38bdf8' : '#0284c7'}
              transparent
              opacity={theme === 'dark' ? 0.28 : 0.26}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.41, 1.416, 96]} />
            <meshBasicMaterial
              color={theme === 'dark' ? '#34d399' : '#059669'}
              transparent
              opacity={theme === 'dark' ? 0.14 : 0.14}
              side={THREE.DoubleSide}
            />
          </mesh>
          <instancedMesh ref={tickMeshRef} args={[tickGeo, undefined, TICK_COUNT]}>
            <meshBasicMaterial
              color={theme === 'dark' ? '#7dd3fc' : '#0284c7'}
              transparent
              opacity={theme === 'dark' ? 0.48 : 0.42}
              side={THREE.DoubleSide}
            />
          </instancedMesh>
        </group>

        {/* Stationary Solar Azimuth Pip genuinely tracking live Sun position */}
        <mesh ref={sunMarkerRef} position={[1.33, 0.014, 0]}>
          <sphereGeometry args={[0.028, 14, 14]} />
          <meshBasicMaterial color={bh1750Ok ? '#fbbf24' : '#f43f5e'} />
        </mesh>
      </group>

      {/* 3. Architectural Orbital Bio-Dome Fresnel Glass Shell + Twin Meridian Ribs */}
      <group position={[0, 0.46, 0]}>
        {/* Whisper-thin Fresnel glass hemisphere rim (invisible at center, crisp silhouette edge) */}
        <mesh material={bioDomeGlassMat} raycast={() => null}>
          <sphereGeometry args={[1.555, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
        <mesh rotation={[0, Math.PI * 0.2, 0]} raycast={() => null}>
          <torusGeometry args={[1.56, 0.0085, 10, 72, Math.PI]} />
          <meshStandardMaterial
            color={archColor}
            roughness={0.32}
            metalness={0.7}
            transparent
            opacity={theme === 'dark' ? 0.26 : 0.28}
          />
        </mesh>
        <mesh rotation={[0, -Math.PI * 0.3, 0]} raycast={() => null}>
          <torusGeometry args={[1.56, 0.0085, 10, 72, Math.PI]} />
          <meshStandardMaterial
            color={archColor}
            roughness={0.32}
            metalness={0.7}
            transparent
            opacity={theme === 'dark' ? 0.2 : 0.22}
          />
        </mesh>
        {/* Zenith structural telemetry node */}
        <mesh position={[0, 1.56, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[0.095, 0.0075, 10, 32]} />
          <meshStandardMaterial
            color={archColor}
            roughness={0.28}
            metalness={0.74}
            transparent
            opacity={theme === 'dark' ? 0.34 : 0.34}
          />
        </mesh>
      </group>

      {/* 4. Living Hydrated / Dry Organic Potting Substrate + Mineral Perlite & Bark Chips */}
      <group position={[0, 0.43, 0]}>
        <mesh geometry={soilGeo} receiveShadow>
          <meshStandardMaterial
            ref={soilMatRef}
            color="#3d2c20"
            map={textures.soilMap}
            bumpMap={textures.soilBumpMap}
            bumpScale={0.03}
            roughness={0.62}
            metalness={0.08}
          />
        </mesh>

        {/* Scattered Perlite, Volcanic Pumice & Bark Flakes */}
        <instancedMesh ref={pebbleMeshRef} args={[pebbleGeo, undefined, PEBBLE_COUNT]} castShadow receiveShadow>
          <meshStandardMaterial roughness={0.88} metalness={0.03} />
        </instancedMesh>
      </group>

      {/* 5. Authentic Double-Sided 3D Capacitive Soil Probe v1.2 (GPIO 34 - Emerald) */}
      <group position={[-0.44, 0.56, 0.44]}>
        {v12Active && (
          <mesh
            ref={v12BeaconRef}
            position={[0, v12SoilLocalY - 0.56, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.105, 0.148, 36]} />
            <meshBasicMaterial
              color={v12Dry ? '#fb7185' : '#34d399'}
              transparent
              opacity={0.82}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        <group
          rotation={[0.08, 0.46, 0.11]}
          scale={v12Active ? 1.14 : 1}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHoveredProbe('v1_2');
          }}
          onPointerOut={() => setHoveredProbe('none')}
          onClick={(e) => {
            e.stopPropagation();
            onSelectProbe(focusedProbe === 'v1_2' ? 'none' : 'v1_2');
          }}
        >
          <mesh geometry={probeBladeGeo} castShadow>
            <meshStandardMaterial color="#0e1720" roughness={0.42} metalness={0.35} />
          </mesh>
          {/* Front & back twin capacitive sensing copper traces */}
          {[0.013, -0.013].map((zOff, sideIdx) => (
            <group key={sideIdx} position={[0, 0, zOff]} rotation={[0, sideIdx === 1 ? Math.PI : 0, 0]}>
              <mesh position={[-0.021, -0.025, 0]}>
                <planeGeometry args={[0.022, 0.19]} />
                <meshStandardMaterial color="#34d399" roughness={0.28} metalness={0.72} />
              </mesh>
              <mesh position={[0.021, -0.025, 0]}>
                <planeGeometry args={[0.022, 0.19]} />
                <meshStandardMaterial color="#34d399" roughness={0.28} metalness={0.72} />
              </mesh>
              <mesh position={[0, 0.078, 0.0005]}>
                <planeGeometry args={[0.095, 0.008]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.112, 0.015]}>
            <boxGeometry args={[0.034, 0.026, 0.012]} />
            <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.175, 0]}>
            <boxGeometry args={[0.122, 0.05, 0.044]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.12} />
          </mesh>
          <mesh position={[0.032, 0.132, 0.016]}>
            <sphereGeometry args={[0.014, 12, 12]} />
            <meshStandardMaterial
              color={v12Dry ? '#f43f5e' : '#34d399'}
              emissive={v12Dry ? '#f43f5e' : '#34d399'}
              emissiveIntensity={v12Active ? 2.2 : 1.3}
            />
          </mesh>

          {showProbeLabels && (v12Active || cameraPreset === 'probes') && (
            <Html position={[0, 0.3, 0]} center zIndexRange={[5, 0]}>
              <div
                className={`pointer-events-none whitespace-nowrap rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold tnum ${htmlTagBase} ${
                  v12Dry
                    ? 'border-[var(--danger-border)] text-[var(--danger)]'
                    : 'border-[var(--v12-border)] text-[var(--v12)]'
                }`}
              >
                v1.2 · {v12Pct.toFixed(1)}%
                {focusedProbe === 'v1_2' && v12Raw !== undefined ? ` (${v12Raw})` : ''}
              </div>
            </Html>
          )}
        </group>
      </group>

      {/* 6. Authentic Double-Sided 3D Capacitive Soil Probe v2.0 (GPIO 35 - Cyan) */}
      <group position={[0.44, 0.56, 0.44]}>
        {v20Active && (
          <mesh
            ref={v20BeaconRef}
            position={[0, v20SoilLocalY - 0.56, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.105, 0.148, 36]} />
            <meshBasicMaterial
              color={v20Dry ? '#fb7185' : '#38bdf8'}
              transparent
              opacity={0.82}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        <group
          rotation={[0.08, -0.44, -0.11]}
          scale={v20Active ? 1.14 : 1}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHoveredProbe('v2_0');
          }}
          onPointerOut={() => setHoveredProbe('none')}
          onClick={(e) => {
            e.stopPropagation();
            onSelectProbe(focusedProbe === 'v2_0' ? 'none' : 'v2_0');
          }}
        >
          <mesh geometry={probeBladeGeo} castShadow>
            <meshStandardMaterial color="#0e1720" roughness={0.42} metalness={0.35} />
          </mesh>
          {[0.013, -0.013].map((zOff, sideIdx) => (
            <group key={sideIdx} position={[0, 0, zOff]} rotation={[0, sideIdx === 1 ? Math.PI : 0, 0]}>
              <mesh position={[-0.021, -0.025, 0]}>
                <planeGeometry args={[0.022, 0.19]} />
                <meshStandardMaterial color="#38bdf8" roughness={0.28} metalness={0.72} />
              </mesh>
              <mesh position={[0.021, -0.025, 0]}>
                <planeGeometry args={[0.022, 0.19]} />
                <meshStandardMaterial color="#38bdf8" roughness={0.28} metalness={0.72} />
              </mesh>
              <mesh position={[0, 0.078, 0.0005]}>
                <planeGeometry args={[0.095, 0.008]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.112, 0.015]}>
            <boxGeometry args={[0.034, 0.026, 0.012]} />
            <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.175, 0]}>
            <boxGeometry args={[0.122, 0.05, 0.044]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.12} />
          </mesh>
          <mesh position={[-0.032, 0.132, 0.016]}>
            <sphereGeometry args={[0.014, 12, 12]} />
            <meshStandardMaterial
              color={v20Dry ? '#f43f5e' : '#38bdf8'}
              emissive={v20Dry ? '#f43f5e' : '#38bdf8'}
              emissiveIntensity={v20Active ? 2.2 : 1.3}
            />
          </mesh>

          {showProbeLabels && (v20Active || cameraPreset === 'probes') && (
            <Html position={[0, 0.3, 0]} center zIndexRange={[5, 0]}>
              <div
                className={`pointer-events-none whitespace-nowrap rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold tnum ${htmlTagBase} ${
                  v20Dry
                    ? 'border-[var(--danger-border)] text-[var(--danger)]'
                    : 'border-[var(--v20-border)] text-[var(--v20)]'
                }`}
              >
                v2.0 · {v20Pct.toFixed(1)}%
                {focusedProbe === 'v2_0' && v20Raw !== undefined ? ` (${v20Raw})` : ''}
              </div>
            </Html>
          )}
        </group>
      </group>

      {/* 7. Sculpted Living Botanical Specimen (Crown Bracts + Aerial Roots + 15 Veined Cordate Leaves + Emerging Shoot) */}
      <group position={[0, 0.51, 0]}>
        {/* Layered Papery Basal Cataphyll Sheaths cradling the stem cluster */}
        {[0.1, 1.35, 2.55, 3.82, 5.08].map((ang, i) => (
          <mesh
            key={i}
            geometry={sheathGeo}
            material={sheathMaterial}
            position={[0, 0.08, 0]}
            rotation={[0.09, ang, 0]}
            castShadow
          />
        ))}

        {/* Slender Organic Aerial Roots dipping naturally into the substrate */}
        {aerialRootGeos.map((geo, i) => (
          <mesh
            key={i}
            geometry={geo}
            material={aerialRootMaterial}
            rotation={[0, i * 1.26 + 0.4, 0]}
            castShadow
          />
        ))}

        {/* Coiled Emerging New-Growth Central Cigar-Roll Shoot */}
        <group ref={shootGroupRef} rotation={[-0.05, 0.72, 0]}>
          <mesh geometry={centralShootStemGeo} material={stemMaterial} castShadow />
          <mesh
            geometry={unfurlingShootGeo}
            material={shootMaterial}
            position={[0.015, 0.7, 0.06]}
            castShadow
            receiveShadow
          />
        </group>

        {/* 15 Layered Sculpted Botanical Petioles & Cordate Velvet Leaves */}
        {LEAF_SPECS.map((spec, idx) => {
          const dewPos = dewPositions[idx];
          return (
            <group key={idx} rotation={[0, spec.azimuth, 0]}>
              <group
                ref={(el) => {
                  leafGroupRefs.current[idx] = el;
                }}
                rotation={[0, 0, spec.rollBias]}
              >
                {/* Tapered Arching Petiole with Geniculum Collar */}
                <mesh geometry={stemGeos[idx]} material={stemMaterial} castShadow />

                {/* Veined Sculpted Cordate Blade pitched naturally from petiole geniculum */}
                <group
                  position={[spec.lateralBend, spec.stemHeight, spec.stemLean]}
                  rotation={[spec.basePitch, spec.yawBias, 0]}
                  scale={spec.leafScale}
                >
                  <mesh
                    geometry={spec.variant === 'broad' ? broadLeafGeo : slenderLeafGeo}
                    material={spec.tier === 'inner' ? innerLeafMaterial : outerLeafMaterial}
                    castShadow
                    receiveShadow
                  />
                  {/* Crystal Dewdrop anchored at exact mathematical leaf surface coordinates */}
                  {dewPos && (
                    <mesh
                      ref={(el) => {
                        dewMeshRefs.current[idx] = el;
                      }}
                      geometry={dewGeo}
                      material={dewMaterial}
                      position={dewPos}
                      visible={false}
                    />
                  )}
                </group>
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}
