import * as THREE from 'three';

export interface BotanicalTextureSet {
  leafMap: THREE.CanvasTexture;
  leafBumpMap: THREE.CanvasTexture;
  leafRoughnessMap: THREE.CanvasTexture;
  soilMap: THREE.CanvasTexture;
  soilBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG for repeatable procedural botanical textures */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return [canvas, canvas.getContext('2d')];
}

/**
 * Generates distortion-free 512x512 velvet Anthurium / tropical aroid PBR leaf maps
 * (albedo, height bump, and velvety satin cuticle roughness) tailored to true physical
 * cordate-leaf UVs (uvX = 0.5 + x / spanX, uvY = (z + lobeDepth) / spanZ), plus
 * 256x256 organic potting substrate albedo & bump maps.
 */
export function createBotanicalTextureSet(): BotanicalTextureSet {
  const size = 512;
  const cx = size * 0.5;
  // In canvas coords (y=0 is leaf tip uvY=1, y=size is basal lobes uvY=0):
  // Petiole sinus insertion (z=0) sits around uvY = 0.13 -> canvasY = size * 0.87
  const sinusY = size * 0.865;
  const tipY = size * 0.03;

  const [albedoCanvas, aCtx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const [roughCanvas, rCtx] = makeCanvas(size);

  if (aCtx && bCtx && rCtx) {
    // 1. Deep velvety chlorophyll base (neutral-balanced so material.color shifts hydration cleanly)
    const baseGrad = aCtx.createLinearGradient(0, size, 0, 0);
    baseGrad.addColorStop(0.0, '#7ea888');
    baseGrad.addColorStop(0.28, '#95bf9f');
    baseGrad.addColorStop(0.68, '#b4d6ba');
    baseGrad.addColorStop(1.0, '#cbe5cb');
    aCtx.fillStyle = baseGrad;
    aCtx.fillRect(0, 0, size, size);

    // Subtle deeper chlorophyll margin richness & sunlit center luminescence
    const velvetGrad = aCtx.createRadialGradient(cx, size * 0.46, size * 0.08, cx, size * 0.52, size * 0.52);
    velvetGrad.addColorStop(0.0, 'rgba(232, 255, 232, 0.14)');
    velvetGrad.addColorStop(0.55, 'rgba(30, 74, 48, 0.05)');
    velvetGrad.addColorStop(1.0, 'rgba(10, 34, 22, 0.28)');
    aCtx.fillStyle = velvetGrad;
    aCtx.fillRect(0, 0, size, size);

    // Neutral mid-height bump base & velvety satin roughness base
    bCtx.fillStyle = '#747474';
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#a8a8a8';
    rCtx.fillRect(0, 0, size, size);

    // Helper to draw a realistic tapered botanical vein with soft velvet halo, bright crystal core, bump ridge & cuticle smoothness
    const drawBotanicalVein = (
      x0: number,
      y0: number,
      c1x: number,
      c1y: number,
      c2x: number,
      c2y: number,
      x1: number,
      y1: number,
      widthBase: number,
      alpha: number,
    ) => {
      // Soft darker velvet trough hugging vein base
      aCtx.beginPath();
      aCtx.moveTo(x0, y0);
      aCtx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      aCtx.strokeStyle = `rgba(12, 36, 22, ${0.14 * alpha})`;
      aCtx.lineWidth = widthBase * 3.8;
      aCtx.lineCap = 'round';
      aCtx.stroke();

      // Subtle translucent chlorophyll glow along vein
      aCtx.beginPath();
      aCtx.moveTo(x0, y0);
      aCtx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      aCtx.strokeStyle = `rgba(218, 248, 218, ${0.26 * alpha})`;
      aCtx.lineWidth = widthBase * 1.9;
      aCtx.lineCap = 'round';
      aCtx.stroke();

      // Crisp pale-emerald vascular core
      aCtx.beginPath();
      aCtx.moveTo(x0, y0);
      aCtx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      aCtx.strokeStyle = `rgba(236, 255, 232, ${0.62 * alpha})`;
      aCtx.lineWidth = widthBase * 0.92;
      aCtx.lineCap = 'round';
      aCtx.stroke();

      // Raised vascular bump ridge
      bCtx.beginPath();
      bCtx.moveTo(x0, y0);
      bCtx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      bCtx.strokeStyle = `rgba(226, 226, 226, ${0.8 * alpha})`;
      bCtx.lineWidth = widthBase * 1.35;
      bCtx.lineCap = 'round';
      bCtx.stroke();

      // Slightly smoother waxy cuticle along veins
      rCtx.beginPath();
      rCtx.moveTo(x0, y0);
      rCtx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      rCtx.strokeStyle = `rgba(120, 120, 120, ${0.42 * alpha})`;
      rCtx.lineWidth = widthBase * 1.4;
      rCtx.lineCap = 'round';
      rCtx.stroke();
    };

    // 2. Basal cordate lobe veins radiating naturally outward & slightly back into the heart auricles
    for (const dir of [-1, 1] as const) {
      // Lower basal primary vein arcing into heart lobe cheek
      drawBotanicalVein(
        cx,
        sinusY,
        cx + dir * size * 0.13,
        sinusY + size * 0.06,
        cx + dir * size * 0.27,
        sinusY + size * 0.03,
        cx + dir * size * 0.37,
        sinusY - size * 0.12,
        2.8,
        0.9,
      );
      // Secondary basal lobe fork
      drawBotanicalVein(
        cx + dir * size * 0.14,
        sinusY + size * 0.035,
        cx + dir * size * 0.22,
        sinusY + size * 0.08,
        cx + dir * size * 0.31,
        sinusY + size * 0.07,
        cx + dir * size * 0.37,
        sinusY - size * 0.02,
        1.5,
        0.65,
      );
      // Sweeping lower-cheek arch vein climbing toward upper margin
      drawBotanicalVein(
        cx,
        sinusY - size * 0.015,
        cx + dir * size * 0.19,
        sinusY - size * 0.05,
        cx + dir * size * 0.36,
        sinusY - size * 0.18,
        cx + dir * size * 0.41,
        sinusY - size * 0.39,
        2.7,
        0.92,
      );
    }

    // 3. Radiating pinnate primary lateral veins branching at realistic ~42-deg ascending angles
    const veinPairs = 6;
    for (let i = 0; i < veinPairs; i += 1) {
      const f = (i + 0.6) / (veinPairs + 0.65); // 0.09..0.88 along midrib
      const startY = sinusY - f * (sinusY - tipY) * 0.92;
      // Approximate physical half-width at this height in UV space
      const bladeSpan = Math.sin(Math.pow(f, 0.78) * Math.PI) * size * 0.41 + size * 0.03;
      const climbY = (sinusY - tipY) * (0.19 + (1 - f) * 0.08);
      const widthBase = Math.max(1.0, (1 - f * 0.62) * 2.9);

      for (const dir of [-1, 1] as const) {
        const c1x = cx + dir * bladeSpan * 0.38;
        const c1y = startY - climbY * 0.24;
        const c2x = cx + dir * bladeSpan * 0.78;
        const c2y = startY - climbY * 0.66;
        const endX = cx + dir * bladeSpan * 0.94;
        const endY = Math.max(tipY + 12, startY - climbY * 1.16);

        // Inter-veinal bullate pillow cushion relief (between veins)
        bCtx.beginPath();
        bCtx.moveTo(cx + dir * 12, startY - 14);
        bCtx.bezierCurveTo(c1x, c1y - 14, c2x, c2y - 10, endX, endY - 6);
        bCtx.strokeStyle = 'rgba(148, 148, 148, 0.28)';
        bCtx.lineWidth = 17 * (1 - f * 0.42);
        bCtx.lineCap = 'round';
        bCtx.stroke();

        drawBotanicalVein(cx, startY, c1x, c1y, c2x, c2y, endX, endY, widthBase, 0.95 - f * 0.22);

        // Delicate secondary lateral fork veinlets
        if (i < veinPairs - 1) {
          const midX = cx + dir * bladeSpan * 0.52;
          const midY = startY - climbY * 0.46;
          const forkX = cx + dir * bladeSpan * 0.85;
          const forkY = Math.max(tipY + 14, midY - climbY * 0.48);
          drawBotanicalVein(
            midX,
            midY,
            midX + dir * bladeSpan * 0.14,
            midY - climbY * 0.14,
            midX + dir * bladeSpan * 0.25,
            midY - climbY * 0.32,
            forkX,
            forkY,
            widthBase * 0.46,
            0.52,
          );
        }
      }
    }

    // 4. Sculpted central midrib tapering continuously from petiole sinus to acuminate tip
    const steps = 64;
    for (let s = 0; s < steps; s += 1) {
      const f0 = s / steps;
      const f1 = (s + 1) / steps;
      const y0 = sinusY - f0 * (sinusY - tipY);
      const y1 = sinusY - f1 * (sinusY - tipY);
      const w = Math.max(1.1, Math.pow(1 - f0, 1.3) * 8.2);

      // Soft recessed dark border around midrib
      aCtx.beginPath();
      aCtx.moveTo(cx, y0);
      aCtx.lineTo(cx, y1);
      aCtx.strokeStyle = 'rgba(14, 38, 24, 0.18)';
      aCtx.lineWidth = w * 2.1;
      aCtx.lineCap = 'round';
      aCtx.stroke();

      // Luminous central midrib
      aCtx.beginPath();
      aCtx.moveTo(cx, y0);
      aCtx.lineTo(cx, y1);
      aCtx.strokeStyle = 'rgba(238, 255, 232, 0.76)';
      aCtx.lineWidth = w;
      aCtx.lineCap = 'round';
      aCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(cx, y0);
      bCtx.lineTo(cx, y1);
      bCtx.strokeStyle = 'rgba(248, 248, 248, 0.94)';
      bCtx.lineWidth = w * 1.15;
      bCtx.lineCap = 'round';
      bCtx.stroke();
    }

    // 5. Fine organic velvet epidermis micro-grain (subtle natural shimmer)
    const rng = createSeededRng(42071);
    for (let i = 0; i < 2200; i += 1) {
      const px = rng() * size;
      const py = rng() * size;
      const rad = 0.55 + rng() * 1.65;
      const bright = rng() > 0.52;
      aCtx.fillStyle = bright ? 'rgba(255, 255, 255, 0.032)' : 'rgba(10, 30, 18, 0.042)';
      aCtx.beginPath();
      aCtx.arc(px, py, rad, 0, Math.PI * 2);
      aCtx.fill();

      rCtx.fillStyle = bright ? 'rgba(195, 195, 195, 0.05)' : 'rgba(130, 130, 130, 0.05)';
      rCtx.beginPath();
      rCtx.arc(px, py, rad * 1.1, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // 6. Rich Organic Potting Substrate (coco-coir, bark fines, volcanic pumice & peat)
  const soilSize = 256;
  const [soilAlbedoCanvas, saCtx] = makeCanvas(soilSize);
  const [soilBumpCanvas, sbCtx] = makeCanvas(soilSize);

  if (saCtx && sbCtx) {
    saCtx.fillStyle = '#8b7765';
    saCtx.fillRect(0, 0, soilSize, soilSize);
    sbCtx.fillStyle = '#767676';
    sbCtx.fillRect(0, 0, soilSize, soilSize);

    const rng = createSeededRng(918273);
    for (let i = 0; i < 2100; i += 1) {
      const x = rng() * soilSize;
      const y = rng() * soilSize;
      const r = 1.0 + rng() * 3.8;
      const tone = rng();
      if (tone < 0.48) {
        saCtx.fillStyle = 'rgba(48, 36, 26, 0.52)';
        sbCtx.fillStyle = 'rgba(38, 38, 38, 0.55)';
      } else if (tone < 0.88) {
        saCtx.fillStyle = 'rgba(132, 108, 86, 0.44)';
        sbCtx.fillStyle = 'rgba(188, 188, 188, 0.5)';
      } else {
        saCtx.fillStyle = 'rgba(214, 208, 196, 0.42)';
        sbCtx.fillStyle = 'rgba(238, 238, 238, 0.65)';
      }
      saCtx.beginPath();
      saCtx.arc(x, y, r, 0, Math.PI * 2);
      saCtx.fill();

      sbCtx.beginPath();
      sbCtx.arc(x, y, r * 0.88, 0, Math.PI * 2);
      sbCtx.fill();
    }

    // Subtle fibrous coco-coir & orchid bark strands
    for (let i = 0; i < 300; i += 1) {
      const x = rng() * soilSize;
      const y = rng() * soilSize;
      const angle = rng() * Math.PI * 2;
      const len = 4 + rng() * 12;
      saCtx.beginPath();
      saCtx.moveTo(x, y);
      saCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      saCtx.strokeStyle = 'rgba(156, 124, 92, 0.28)';
      saCtx.lineWidth = 1.1;
      saCtx.stroke();
    }
  }

  const leafMap = new THREE.CanvasTexture(albedoCanvas);
  leafMap.colorSpace = THREE.SRGBColorSpace;
  leafMap.anisotropy = 4;

  const leafBumpMap = new THREE.CanvasTexture(bumpCanvas);
  leafBumpMap.anisotropy = 4;

  const leafRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  leafRoughnessMap.anisotropy = 4;

  const soilMap = new THREE.CanvasTexture(soilAlbedoCanvas);
  soilMap.colorSpace = THREE.SRGBColorSpace;
  soilMap.wrapS = THREE.RepeatWrapping;
  soilMap.wrapT = THREE.RepeatWrapping;
  soilMap.repeat.set(2.2, 2.2);

  const soilBumpMap = new THREE.CanvasTexture(soilBumpCanvas);
  soilBumpMap.wrapS = THREE.RepeatWrapping;
  soilBumpMap.wrapT = THREE.RepeatWrapping;
  soilBumpMap.repeat.set(2.2, 2.2);

  return {
    leafMap,
    leafBumpMap,
    leafRoughnessMap,
    soilMap,
    soilBumpMap,
    dispose: () => {
      leafMap.dispose();
      leafBumpMap.dispose();
      leafRoughnessMap.dispose();
      soilMap.dispose();
      soilBumpMap.dispose();
    },
  };
}
