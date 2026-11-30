import React, { useState, useEffect } from 'react';
import {
  StudentRegistryVector,
  RegisterManagementVector,
  AIRegisterOcrVector,
  TransferCertificateVector,
  CategoryStatsVector,
  CloudDriveSyncVector,
} from './EducationalVectors';

export interface ModuleItem {
  id: string;
  englishTitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const PORTAL_MODULES: ModuleItem[] = [
  {
    id: 'student-registry',
    englishTitle: 'Student Registry',
    icon: StudentRegistryVector
  },
  {
    id: 'admission-register',
    englishTitle: 'Scholar Register',
    icon: RegisterManagementVector
  },
  {
    id: 'ai-ocr-scan',
    englishTitle: 'AI Register OCR',
    icon: AIRegisterOcrVector
  },
  {
    id: 'transfer-certificate',
    englishTitle: 'Transfer Certificate (TC)',
    icon: TransferCertificateVector
  },
  {
    id: 'category-analytics',
    englishTitle: 'Category & Analytics',
    icon: CategoryStatsVector
  },
  {
    id: 'cloud-backup-sync',
    englishTitle: 'Cloud Backup & Sync',
    icon: CloudDriveSyncVector
  }
];

const DEFAULT_SCHOOL_EMBLEM_SVG = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><circle cx="200" cy="200" r="176" fill="none" stroke="%232563eb" stroke-width="8"/><circle cx="200" cy="200" r="142" fill="none" stroke="%233b82f6" stroke-width="4"/><path id="textCircle" fill="none" d="M 200,356 A 156,156 0 1,1 200,44 A 156,156 0 1,1 200,356" /><text font-family="'Poppins', 'Noto Sans Devanagari', sans-serif" font-size="17" font-weight="900" fill="%232563eb" text-anchor="middle"><textPath href="%23textCircle" startOffset="50%">★ शासकीय मॉडल उ.मा.वि. जिला धार (म.प्र.) ★</textPath></text><circle cx="200" cy="200" r="102" fill="none" stroke="%232563eb" stroke-width="4"/><path d="M200 135 L218 175 L260 175 L226 200 L239 240 L200 216 L161 240 L174 200 L140 175 L182 175 Z" fill="%23eab308"/><text x="200" y="274" font-family="'Poppins', 'Noto Sans Devanagari', sans-serif" font-size="19" font-weight="900" fill="%232563eb" text-anchor="middle">मध्य प्रदेश शासन</text></svg>`;

const MASK_SIZE = 384;
const MASK_PADDING = 40;
const LOGO_INSET_PERCENT = `${((MASK_PADDING / MASK_SIZE) * 100).toFixed(4)}%`;

interface ProcessedLogoAssets {
  srcKey: string;
  displayUrl: string;
  usesPaddedCanvas: boolean;
  outlineMaskUrl: string;
  auraMaskUrl: string;
}

// Exact O(N) 2D Euclidean Distance Transform (Felzenszwalb & Huttenlocher)
// Returns Euclidean distance from every pixel to the nearest pixel where binaryMask === 1.
function computeEuclideanDistance(binaryMask: Uint8Array, size: number): Float32Array {
  const INF = 1e9;
  const g = new Float32Array(size * size);
  const dist = new Float32Array(size * size);

  // Pass 1: 1D vertical distance along each column
  for (let x = 0; x < size; x++) {
    g[x] = binaryMask[x] ? 0 : INF;
    for (let y = 1; y < size; y++) {
      const idx = y * size + x;
      g[idx] = binaryMask[idx] ? 0 : g[idx - size] + 1;
    }
    for (let y = size - 2; y >= 0; y--) {
      const idx = y * size + x;
      const below = g[idx + size] + 1;
      if (below < g[idx]) g[idx] = below;
    }
  }

  // Pass 2: Exact 1D squared distance transform along each row via parabola lower envelope
  const v = new Int32Array(size);
  const z = new Float32Array(size + 1);
  const f = new Float32Array(size);

  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      const val = g[rowOff + x];
      f[x] = val >= INF ? INF : val * val;
    }

    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;

    for (let q = 1; q < size; q++) {
      let s = 0;
      while (true) {
        const vk = v[k];
        s = ((f[q] + q * q) - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
        if (s <= z[k]) {
          k--;
          if (k < 0) {
            k = 0;
            v[0] = q;
            z[0] = -INF;
            z[1] = INF;
            break;
          }
        } else {
          k++;
          v[k] = q;
          z[k] = s;
          z[k + 1] = INF;
          break;
        }
      }
    }

    k = 0;
    for (let q = 0; q < size; q++) {
      while (z[k + 1] < q) k++;
      const dx = q - v[k];
      const sq = dx * dx + f[v[k]];
      dist[rowOff + q] = sq >= INF ? INF : Math.sqrt(sq);
    }
  }

  return dist;
}

function floodFillExterior(blocked: Uint8Array, size: number): Uint8Array {
  const exterior = new Uint8Array(size * size);
  const queue = new Int32Array(size * size);
  let head = 0;
  let tail = 0;

  const seed = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= size || py >= size) return;
    const p = py * size + px;
    if (!exterior[p] && !blocked[p]) {
      exterior[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < size; x++) {
    seed(x, 0);
    seed(x, size - 1);
  }
  for (let y = 0; y < size; y++) {
    seed(0, y);
    seed(size - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % size;
    const cy = (curr - cx) / size;
    if (cx + 1 < size) seed(cx + 1, cy);
    if (cx - 1 >= 0) seed(cx - 1, cy);
    if (cy + 1 < size) seed(cx, cy + 1);
    if (cy - 1 >= 0) seed(cx, cy - 1);
  }

  return exterior;
}

function buildSolidOuterSilhouette(strokeAlpha: Uint8Array, size: number): Uint8Array {
  const closeWithRadius = (src: Uint8Array, radius: number): Uint8Array => {
    const distFromSrc = computeEuclideanDistance(src, size);
    const dilated = new Uint8Array(size * size);
    for (let i = 0; i < size * size; i++) {
      if (distFromSrc[i] <= radius) dilated[i] = 1;
    }
    const ext = floodFillExterior(dilated, size);
    const distFromExt = computeEuclideanDistance(ext, size);
    const sil = new Uint8Array(size * size);
    for (let i = 0; i < size * size; i++) {
      if (src[i] || distFromExt[i] > radius) {
        sil[i] = 1;
      }
    }
    return sil;
  };

  // Compute bounding box of logo strokes to verify center is solidly enclosed
  let minX = size;
  let maxX = 0;
  let minY = size;
  let maxY = 0;
  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      if (strokeAlpha[rowOff + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Step 1: Morphological closing (radius 14px bridges up to 28px perimeter gaps in text rings/wreaths/seals)
  let silhouette = closeWithRadius(strokeAlpha, 14);

  // Step 2: Leak guard — if logo has an extra-wide open top/gap leaving the center hollow, step up closing radius
  const cx = Math.round((minX + maxX) / 2);
  const cy = Math.round((minY + maxY) / 2);
  if (minX < maxX && minY < maxY && !silhouette[cy * size + cx]) {
    silhouette = closeWithRadius(strokeAlpha, 28);
  }

  // Step 3: Seal any remaining enclosed interior cavities (both horizontally & vertically bounded)
  // so neon NEVER leaks inside letters, crests, stars, or inner transparent rings
  const rowMin = new Int32Array(size).fill(size);
  const rowMax = new Int32Array(size).fill(-1);
  const colMin = new Int32Array(size).fill(size);
  const colMax = new Int32Array(size).fill(-1);

  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      if (silhouette[rowOff + x]) {
        if (x < rowMin[y]) rowMin[y] = x;
        if (x > rowMax[y]) rowMax[y] = x;
        if (y < colMin[x]) colMin[x] = y;
        if (y > colMax[x]) colMax[x] = y;
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    const rowOff = y * size;
    const rMin = rowMin[y];
    const rMax = rowMax[y];
    if (rMin >= rMax) continue;
    for (let x = rMin; x <= rMax; x++) {
      if (y >= colMin[x] && y <= colMax[x]) {
        silhouette[rowOff + x] = 1;
      }
    }
  }

  // Final flood-fill from canvas border to guarantee zero interior holes
  const finalExterior = floodFillExterior(silhouette, size);
  for (let i = 0; i < size * size; i++) {
    if (!finalExterior[i]) {
      silhouette[i] = 1;
    }
  }

  return silhouette;
}

function buildLogoMaskAssets(imageSrc: string): Promise<ProcessedLogoAssets> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      try {
        const size = MASK_SIZE;
        const padding = MASK_PADDING;
        const drawBox = size - padding * 2;
        const natW = img.naturalWidth || 256;
        const natH = img.naturalHeight || 256;
        const scale = Math.min(drawBox / natW, drawBox / natH);
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const offsetX = Math.round((size - w) / 2);
        const offsetY = Math.round((size - h) / 2);

        const baseCanvas = document.createElement('canvas');
        baseCanvas.width = size;
        baseCanvas.height = size;
        const ctx = baseCanvas.getContext('2d');
        if (!ctx) {
          throw new Error('2D context unavailable');
        }
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, offsetX, offsetY, w, h);

        const imgData = ctx.getImageData(0, 0, size, size);
        const data = imgData.data;

        // Detect ONLY true opaque rectangular white backdrop (3+ pure-white corners)
        // Never strip interior white or erode edges of already-transparent logos!
        let whiteBackdropSamples = 0;
        const cornerPoints = [
          [offsetX + 1, offsetY + 1],
          [offsetX + w - 2, offsetY + 1],
          [offsetX + 1, offsetY + h - 2],
          [offsetX + w - 2, offsetY + h - 2],
        ];
        for (const [cx, cy] of cornerPoints) {
          const sx = Math.max(0, Math.min(size - 1, cx));
          const sy = Math.max(0, Math.min(size - 1, cy));
          const idx = (sy * size + sx) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          if (a > 220 && r > 235 && g > 235 && b > 235 && chroma < 20) {
            whiteBackdropSamples++;
          }
        }

        const hasOpaqueWhiteBackdrop = whiteBackdropSamples >= 3;
        let displayUrl = imageSrc;
        let usesPaddedCanvas = false;

        if (hasOpaqueWhiteBackdrop) {
          // Strip ONLY contiguous outer pure-white backdrop from canvas perimeter
          const visited = new Uint8Array(size * size);
          const queue = new Int32Array(size * size);
          let head = 0;
          let tail = 0;

          const pushIfOuterWhite = (px: number, py: number) => {
            if (px < 0 || py < 0 || px >= size || py >= size) return;
            const pIdx = py * size + px;
            if (visited[pIdx]) return;
            const off = pIdx * 4;
            const a = data[off + 3];
            const r = data[off];
            const g = data[off + 1];
            const b = data[off + 2];
            const chroma = Math.max(r, g, b) - Math.min(r, g, b);
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (a < 20 || (lum > 234 && chroma < 22)) {
              visited[pIdx] = 1;
              queue[tail++] = pIdx;
            }
          };

          for (let x = 0; x < size; x++) {
            pushIfOuterWhite(x, 0);
            pushIfOuterWhite(x, size - 1);
          }
          for (let y = 0; y < size; y++) {
            pushIfOuterWhite(0, y);
            pushIfOuterWhite(size - 1, y);
          }

          while (head < tail) {
            const curr = queue[head++];
            const cx = curr % size;
            const cy = (curr - cx) / size;
            const off = curr * 4;
            if (data[off + 3] > 0) {
              data[off + 3] = 0;
            }
            if (cx + 1 < size) pushIfOuterWhite(cx + 1, cy);
            if (cx - 1 >= 0) pushIfOuterWhite(cx - 1, cy);
            if (cy + 1 < size) pushIfOuterWhite(cx, cy + 1);
            if (cy - 1 >= 0) pushIfOuterWhite(cx, cy - 1);
          }

          ctx.putImageData(imgData, 0, 0);
          displayUrl = baseCanvas.toDataURL('image/png');
          usesPaddedCanvas = true;
        }

        // Build binary stroke mask from alpha channel
        const strokeAlpha = new Uint8Array(size * size);
        let strokeCount = 0;
        for (let i = 0; i < size * size; i++) {
          if (data[i * 4 + 3] > 18) {
            strokeAlpha[i] = 1;
            strokeCount++;
          }
        }

        if (strokeCount < 20) {
          resolve({
            srcKey: imageSrc,
            displayUrl,
            usesPaddedCanvas,
            outlineMaskUrl: '',
            auraMaskUrl: '',
          });
          return;
        }

        // Build 100% solid, hole-free outer silhouette of the exact logo shape
        const solidSilhouette = buildSolidOuterSilhouette(strokeAlpha, size);

        // Compute exact Euclidean distance strictly OUTSIDE the solid silhouette
        // Everywhere inside/on the logo has distOut === 0 (guaranteed zero neon over logo!)
        const distOut = computeEuclideanDistance(solidSilhouette, size);

        const buildMaskFromDistance = (
          alphaAtDist: (d: number) => number
        ): string => {
          const c = document.createElement('canvas');
          c.width = size;
          c.height = size;
          const mCtx = c.getContext('2d');
          if (!mCtx) throw new Error('2D context unavailable');
          const imgOut = mCtx.createImageData(size, size);
          const d = imgOut.data;
          for (let i = 0; i < size * size; i++) {
            const dist = distOut[i];
            if (dist <= 0) continue;
            const a = alphaAtDist(dist);
            if (a > 0) {
              const off = i * 4;
              d[off] = 255;
              d[off + 1] = 255;
              d[off + 2] = 255;
              d[off + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
            }
          }
          mCtx.putImageData(imgOut, 0, 0);
          return c.toDataURL('image/png');
        };

        // Crisp anti-aliased ~1px outside outline (strictly outside logo edge, 0 inside)
        const outlineMaskUrl = buildMaskFromDistance((dist) => {
          if (dist <= 0.8 || dist >= 3.8) return 0;
          if (dist < 1.5) return (dist - 0.8) / 0.7;
          if (dist <= 2.9) return 1;
          return (3.8 - dist) / 0.9;
        });

        // Subtle outward-only feathered ambient halo matched to crisp 1px outline
        const auraMaskUrl = buildMaskFromDistance((dist) => {
          if (dist <= 1.0 || dist >= 16) return 0;
          if (dist < 2.4) return ((dist - 1.0) / 1.4) * 0.75;
          const t = (dist - 2.4) / (16 - 2.4);
          return 0.75 * Math.pow(1 - t, 2.2);
        });

        resolve({
          srcKey: imageSrc,
          displayUrl,
          usesPaddedCanvas,
          outlineMaskUrl,
          auraMaskUrl,
        });
      } catch {
        resolve({
          srcKey: imageSrc,
          displayUrl: imageSrc,
          usesPaddedCanvas: false,
          outlineMaskUrl: '',
          auraMaskUrl: '',
        });
      }
    };

    img.onerror = () => {
      resolve({
        srcKey: imageSrc,
        displayUrl: imageSrc,
        usesPaddedCanvas: false,
        outlineMaskUrl: '',
        auraMaskUrl: '',
      });
    };

    img.src = imageSrc;
  });
}

interface PortalModulesCircleDiagramProps {
  schoolLogo?: string;
  onSelectModule?: (moduleId: string) => void;
  className?: string;
}

export const PortalModulesCircleDiagram: React.FC<PortalModulesCircleDiagramProps> = ({
  schoolLogo,
  onSelectModule,
  className = ''
}) => {
  const [activeModuleIndex, setActiveModuleIndex] = useState<number>(0);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [resolvedLogoSrc, setResolvedLogoSrc] = useState<string>(schoolLogo || '/school-logo-transparent.png');
  const [logoAssets, setLogoAssets] = useState<ProcessedLogoAssets | null>(null);

  useEffect(() => {
    setResolvedLogoSrc(schoolLogo || '/school-logo-transparent.png');
  }, [schoolLogo]);

  useEffect(() => {
    let cancelled = false;
    void buildLogoMaskAssets(resolvedLogoSrc).then((assets) => {
      if (!cancelled) {
        setLogoAssets(assets);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [resolvedLogoSrc]);

  const activeAssets = logoAssets && logoAssets.srcKey === resolvedLogoSrc ? logoAssets : null;

  // 6 nodes placed at 60 degree intervals: -90°, -30°, 30°, 90°, 150°, 210°
  const radius = 175;
  const angles = [-90, -30, 30, 90, 150, 210];

  return (
    <div 
      className={`relative flex flex-col items-center justify-center p-2 select-none ${className}`}
      aria-label="6 System Modules Flat 2D Vector Diagram"
    >
      {/* Main Flat 2D Vector Wheel Container */}
      <div 
        className="relative w-[380px] h-[380px] sm:w-[450px] sm:h-[450px] flex items-center justify-center my-2"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Flat 2D Orbital Track Rings - Clean direct vector lines over New_bg wallpaper */}
        {/* Outer dashed track ring */}
        <div className="absolute w-[360px] h-[360px] sm:w-[410px] sm:h-[410px] rounded-full border-2 border-dashed border-blue-400/40 pointer-events-none" />
        
        {/* Middle subtle guide ring */}
        <div className="absolute w-[290px] h-[290px] sm:w-[350px] sm:h-[350px] rounded-full border border-blue-300/30 pointer-events-none" />

        {/* Inner track ring */}
        <div className="absolute w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] rounded-full border border-dashed border-cyan-400/30 pointer-events-none" />

        {/* Rotating Container holding all 6 cartoon vector nodes and spokes */}
        <div 
          className={`absolute inset-0 flex items-center justify-center ${
            !isHovered ? 'circle-diagram-spin' : 'pause-animation'
          }`}
        >
          {PORTAL_MODULES.map((module, index) => {
            const angleDeg = angles[index];
            const angleRad = (angleDeg * Math.PI) / 180;
            const x = Math.round(radius * Math.cos(angleRad));
            const y = Math.round(radius * Math.sin(angleRad));
            const Icon = module.icon;
            const isSelected = activeModuleIndex === index;

            return (
              <div
                key={module.id}
                className="absolute flex items-center justify-center"
                style={{
                  transform: `translate(${x}px, ${y}px)`
                }}
              >
                {/* Clean Flat 2D Spoke Line connecting to center */}
                <div 
                  className="absolute pointer-events-none origin-left"
                  style={{
                    width: `${radius}px`,
                    height: '1.5px',
                    transform: `rotate(${angleDeg + 180}deg)`,
                    background: isSelected 
                      ? 'linear-gradient(to right, rgba(37,99,235,0.7), rgba(59,130,246,0.15))' 
                      : 'linear-gradient(to right, rgba(148,163,184,0.35), rgba(148,163,184,0.05))',
                    zIndex: 0
                  }}
                />

                {/* Counter-rotating Node Container so icon and text remain upright */}
                <div 
                  className={!isHovered ? 'circle-diagram-counter-spin' : 'pause-animation'}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModuleIndex(index);
                      if (onSelectModule) onSelectModule(module.id);
                    }}
                    onMouseEnter={() => setActiveModuleIndex(index)}
                    className={`group relative flex flex-col items-center justify-center cursor-pointer transition-all duration-300 transform active:scale-95 ${
                      isSelected 
                        ? 'scale-110 z-30' 
                        : 'hover:scale-105 z-20 opacity-95 hover:opacity-100'
                    }`}
                    style={{ outline: 'none' }}
                    title={module.englishTitle}
                  >
                    {/* Flat 2D Cartoon Icon - NO outer stroke borders, NO card boxes, NO neon glares */}
                    <div className="relative flex items-center justify-center transition-transform group-hover:scale-105">
                      <Icon className="w-13 h-13 sm:w-15 sm:h-15 drop-shadow-sm" />
                    </div>

                    {/* Clean Material 3 Title Badge */}
                    <div className={`mt-1 px-2.5 py-0.5 rounded-full text-center transition-all duration-200 border ${
                      isSelected 
                        ? 'bg-[#0B57D0] border-[#0B57D0] text-white font-bold shadow-xs scale-105' 
                        : 'bg-white/95 border-[#D5E0F2] text-[#041E49] font-bold group-hover:border-[#0B57D0] group-hover:bg-[#E8F0FE] group-hover:text-[#0B57D0] shadow-2xs'
                    }`}>
                      <p className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap">
                        {module.englishTitle}
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Central Transparent Logo with 4-Color Google Neon Outside Border (Follows Exact Logo Shape, Strictly Outside Logo) */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-10 flex items-center justify-center">
          <div className="group relative w-44 h-44 md:w-52 md:h-52 flex items-center justify-center bg-transparent cursor-pointer select-none isolate">
            {/* Layer 1: Outward-Only Feathered 4-Color Google Neon Halo (Zero inward bleed over logo) */}
            {activeAssets?.auraMaskUrl && (
              <div
                className="google-neon-logo-aura group-hover:scale-105"
                style={{
                  WebkitMaskImage: `url("${activeAssets.auraMaskUrl}")`,
                  maskImage: `url("${activeAssets.auraMaskUrl}")`,
                }}
                aria-hidden="true"
              >
                <div className="google-neon-logo-spinner" />
              </div>
            )}

            {/* Layer 2: Crisp Rotating 4-Color Google Neon Outline Strictly Around Logo's Outer Perimeter */}
            {activeAssets?.outlineMaskUrl && (
              <div
                className="google-neon-logo-outline group-hover:scale-105"
                style={{
                  WebkitMaskImage: `url("${activeAssets.outlineMaskUrl}")`,
                  maskImage: `url("${activeAssets.outlineMaskUrl}")`,
                }}
                aria-hidden="true"
              >
                <div className="google-neon-logo-spinner" />
              </div>
            )}

            {/* Layer 3: Crisp Clean School Emblem (100% Untouched & Unclipped, Pixel-Aligned to Outer Neon Mask) */}
            <div
              className="relative z-10 w-full h-full flex items-center justify-center group-hover:scale-105 transition-transform duration-300"
              style={activeAssets?.usesPaddedCanvas ? undefined : { padding: LOGO_INSET_PERCENT }}
            >
              <img
                src={activeAssets?.displayUrl || resolvedLogoSrc}
                alt="School Logo"
                onError={() => {
                  if (resolvedLogoSrc !== DEFAULT_SCHOOL_EMBLEM_SVG) {
                    setResolvedLogoSrc(DEFAULT_SCHOOL_EMBLEM_SVG);
                  }
                }}
                className="w-full h-full object-contain bg-transparent select-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PortalModulesCircleDiagram;
