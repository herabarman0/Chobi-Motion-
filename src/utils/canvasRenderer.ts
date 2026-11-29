import {
  ASPECT_RATIOS,
  ColorAdjustment,
  ColorFilterPreset,
  HslChannelId,
  Layer,
  OverlayLayer,
  Project,
  ShapeLayer,
  TextLayer,
  VideoLayer,
} from '../types/editor';
import { evaluateLayerTransform } from './easing';
import { getTransitionWindow, TransitionWindow } from './transitions';

const imageCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();
let gradingCanvas: HTMLCanvasElement | null = null;
let trCanvasA: HTMLCanvasElement | null = null;
let trCanvasB: HTMLCanvasElement | null = null;

function getGradingCanvas(w: number, h: number): HTMLCanvasElement {
  if (!gradingCanvas) {
    gradingCanvas = document.createElement('canvas');
  }
  if (gradingCanvas.width !== w) gradingCanvas.width = w;
  if (gradingCanvas.height !== h) gradingCanvas.height = h;
  return gradingCanvas;
}

function getTransitionCanvases(w: number, h: number): [HTMLCanvasElement, HTMLCanvasElement] {
  if (!trCanvasA) trCanvasA = document.createElement('canvas');
  if (!trCanvasB) trCanvasB = document.createElement('canvas');
  if (trCanvasA.width !== w) trCanvasA.width = w;
  if (trCanvasA.height !== h) trCanvasA.height = h;
  if (trCanvasB.width !== w) trCanvasB.width = w;
  if (trCanvasB.height !== h) trCanvasB.height = h;
  return [trCanvasA, trCanvasB];
}

function getVideoCacheKey(src: string, layerId?: string): string {
  return layerId ? `${layerId}::${src}` : src;
}

const videoCallbacks = new Map<string, () => void>();

export function getOrLoadImage(
  src: string,
  onLoaded?: () => void
): HTMLImageElement | null {
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      onLoaded?.();
    };
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function getOrLoadVideo(
  src: string,
  onLoaded?: () => void,
  layerId?: string
): HTMLVideoElement | null {
  const key = getVideoCacheKey(src, layerId);
  if (onLoaded) {
    videoCallbacks.set(key, onLoaded);
  }
  let vid = videoCache.get(key);
  if (!vid) {
    vid = document.createElement('video');
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      vid.crossOrigin = 'anonymous';
    }
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.onloadedmetadata = () => {
      if (vid && vid.currentTime === 0) {
        vid.currentTime = 0.001;
      }
      videoCallbacks.get(key)?.();
    };
    vid.onloadeddata = () => {
      videoCallbacks.get(key)?.();
    };
    vid.oncanplay = () => {
      videoCallbacks.get(key)?.();
    };
    vid.onseeked = () => {
      videoCallbacks.get(key)?.();
    };
    vid.src = src;
    vid.load();
    videoCache.set(key, vid);
  }
  return vid.readyState >= 2 ? vid : null;
}

function getActiveTransitionWindows(project: Project): TransitionWindow[] {
  const list = project.transitions || [];
  const out: TransitionWindow[] = [];
  for (const tr of list) {
    const fromL = project.layers.find((l) => l.id === tr.fromLayerId);
    const toL = project.layers.find((l) => l.id === tr.toLayerId);
    if (!fromL || !toL || fromL.type !== 'video' || toL.type !== 'video') {
      continue;
    }
    const win = getTransitionWindow(fromL as VideoLayer, toL as VideoLayer, tr);
    if (win) out.push(win);
  }
  return out;
}

export function syncVideoElements(
  project: Project,
  timeMs: number,
  isPlaying: boolean
) {
  const windows = getActiveTransitionWindows(project);

  for (const layer of project.layers) {
    if (layer.type !== 'video' || !layer.visible) continue;
    const key = getVideoCacheKey(layer.src, layer.id);
    const vid = videoCache.get(key);
    if (!vid || vid.readyState < 2) continue;

    const activeDirectly =
      timeMs >= layer.startTimeMs &&
      timeMs <= layer.startTimeMs + layer.durationMs;
    const inTransition = windows.some(
      (w) =>
        (w.fromLayer.id === layer.id || w.toLayer.id === layer.id) &&
        timeMs >= w.tStart - 220 &&
        timeMs <= w.tEnd + 220
    );

    if (!activeDirectly && !inTransition) {
      if (!vid.paused) vid.pause();
      continue;
    }

    const dur = Math.max(0.1, vid.duration || 10);
    const clampedTimeMs = Math.max(
      layer.startTimeMs,
      Math.min(layer.startTimeMs + layer.durationMs, timeMs)
    );
    const targetSec =
      Math.max(0, (clampedTimeMs - layer.startTimeMs + layer.mediaOffsetMs) / 1000) %
      dur;

    if (isPlaying && activeDirectly) {
      vid.muted = layer.muted;
      vid.volume = Math.max(0, Math.min(1, layer.volume / 100));
      if (!vid.seeking && Math.abs(vid.currentTime - targetSec) > 0.35) {
        vid.currentTime = targetSec;
      }
      if (vid.paused) {
        void vid.play().catch(() => {
          vid.muted = true;
          void vid.play().catch(() => {});
        });
      }
    } else {
      if (!vid.paused) vid.pause();
      if (!vid.seeking && Math.abs(vid.currentTime - targetSec) > 0.03) {
        vid.currentTime = targetSec;
      }
    }
  }
}

export interface SnapGuides {
  verticalCenter: boolean;
  horizontalCenter: boolean;
}

export interface RenderOptions {
  selectedLayerId?: string | null;
  showGizmo?: boolean;
  snapGuides?: SnapGuides;
  onAssetLoad?: () => void;
  bypassColorForLayerId?: string | null;
  isExport?: boolean;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  if (radius === 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawShape(ctx: CanvasRenderingContext2D, layer: ShapeLayer) {
  const hw = layer.width / 2;
  const hh = layer.height / 2;

  ctx.beginPath();
  if (layer.shape === 'rect') {
    drawRoundedRectPath(
      ctx,
      -hw,
      -hh,
      layer.width,
      layer.height,
      layer.cornerRadius
    );
  } else if (layer.shape === 'circle' || layer.shape === 'ring') {
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
  } else if (layer.shape === 'star') {
    const spikes = 5;
    const outerR = Math.min(hw, hh);
    const innerR = outerR * 0.45;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (layer.shape === 'heart') {
    const s = Math.min(hw, hh) * 0.9;
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(
      s * 0.05,
      -s * 0.2,
      s * 1.1,
      -s * 0.15,
      s * 0.95,
      s * 0.45
    );
    ctx.bezierCurveTo(s * 0.8, s * 0.95, 0, s * 1.25, 0, s * 1.25);
    ctx.bezierCurveTo(0, s * 1.25, -s * 0.8, s * 0.95, -s * 0.95, s * 0.45);
    ctx.bezierCurveTo(
      -s * 1.1,
      -s * 0.15,
      -s * 0.05,
      -s * 0.2,
      0,
      s * 0.35
    );
    ctx.translate(0, -s * 0.55);
  }

  if (layer.shape !== 'ring') {
    if (layer.fillGradientEnd) {
      const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      grad.addColorStop(0, layer.fillColor);
      grad.addColorStop(1, layer.fillGradientEnd);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = layer.fillColor;
    }
    ctx.fill();
  }

  if (layer.strokeWidth > 0 || layer.shape === 'ring') {
    ctx.strokeStyle = layer.strokeColor;
    ctx.lineWidth =
      layer.shape === 'ring' ? Math.max(8, layer.strokeWidth) : layer.strokeWidth;
    ctx.stroke();
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  localTimeMs: number
) {
  const font = `${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", "Hind Siliguri", sans-serif`;
  ctx.font = font;
  ctx.textBaseline = 'middle';

  let visibleText = layer.text;
  let animOffsetY = 0;
  let animScale = 1;
  let animOffsetX = 0;
  let animAlpha = 1;

  const animProgress = Math.min(1, localTimeMs / 900);
  if (layer.textAnimation === 'typewriter') {
    const count = Math.max(
      1,
      Math.floor(
        layer.text.length *
          Math.min(1, localTimeMs / Math.max(600, layer.durationMs * 0.55))
      )
    );
    visibleText = layer.text.slice(0, count);
  } else if (layer.textAnimation === 'fadeUp') {
    const ease = 1 - Math.pow(1 - animProgress, 3);
    animOffsetY = (1 - ease) * 48;
    animAlpha = ease;
  } else if (layer.textAnimation === 'scaleIn') {
    const ease = 1 - Math.pow(1 - animProgress, 3);
    animScale = 0.72 + 0.28 * ease;
    animAlpha = ease;
  } else if (layer.textAnimation === 'slideLeft') {
    const ease = 1 - Math.pow(1 - animProgress, 3);
    animOffsetX = (1 - ease) * 90;
    animAlpha = ease;
  } else if (layer.textAnimation === 'wordPop') {
    const ease = 1 - Math.pow(1 - Math.min(1, localTimeMs / 650), 3);
    animScale = 0.85 + 0.15 * ease;
    animAlpha = ease;
  }

  ctx.save();
  ctx.translate(animOffsetX, animOffsetY);
  ctx.scale(animScale, animScale);
  ctx.globalAlpha *= animAlpha;

  const lines = wrapTextLines(ctx, visibleText, layer.maxWidth);
  const lineH = layer.fontSize * layer.lineHeight;
  const totalH = lines.length * lineH;

  let maxLineW = 0;
  for (const l of lines) {
    const w = ctx.measureText(l).width;
    if (w > maxLineW) maxLineW = w;
  }

  if (layer.boxBgOpacity > 0) {
    const pad = layer.boxPadding;
    const bw = maxLineW + pad * 2;
    const bh = totalH + pad * 1.4;
    ctx.save();
    ctx.globalAlpha *= layer.boxBgOpacity / 100;
    ctx.fillStyle = layer.boxBgColor;
    drawRoundedRectPath(
      ctx,
      -bw / 2,
      -bh / 2,
      bw,
      bh,
      layer.cornerRadius || 18
    );
    ctx.fill();
    ctx.restore();
  }

  ctx.textAlign = layer.align;
  if (layer.shadowBlur > 0) {
    ctx.shadowColor = layer.shadowColor;
    ctx.shadowBlur = layer.shadowBlur;
    ctx.shadowOffsetY = 4;
  }

  const startY = -totalH / 2 + lineH / 2;
  const xPos =
    layer.align === 'left'
      ? -maxLineW / 2
      : layer.align === 'right'
        ? maxLineW / 2
        : 0;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineH;
    if (layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineWidth = layer.strokeWidth * 2;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, xPos, y);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(line, xPos, y);
  });

  ctx.restore();
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawOverlayLayer(
  ctx: CanvasRenderingContext2D,
  layer: OverlayLayer,
  canvasW: number,
  canvasH: number,
  localTimeMs: number
) {
  const t = (localTimeMs / 1000) * Math.max(0.2, layer.speed);
  const count = Math.max(8, Math.round(layer.density));

  if (layer.overlayKind === 'vignette') {
    const r = Math.max(canvasW, canvasH) * 0.72;
    const grad = ctx.createRadialGradient(
      canvasW / 2,
      canvasH / 2,
      r * 0.28,
      canvasW / 2,
      canvasH / 2,
      r
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, layer.color || 'rgba(0,0,0,0.82)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);
    return;
  }

  if (layer.overlayKind === 'grain') {
    ctx.fillStyle = layer.color || '#ffffff';
    const frameSeed = Math.floor(localTimeMs / 45);
    for (let i = 0; i < count * 5; i++) {
      const gx = seededRand(i * 1.7 + frameSeed) * canvasW;
      const gy = seededRand(i * 3.1 + frameSeed) * canvasH;
      const sz = 1.5 + seededRand(i + frameSeed) * 2.2;
      ctx.globalAlpha = 0.08 + seededRand(i * 5 + frameSeed) * 0.14;
      ctx.fillRect(gx, gy, sz, sz);
    }
    return;
  }

  for (let i = 0; i < count; i++) {
    const r1 = seededRand(i * 7 + 1);
    const r2 = seededRand(i * 13 + 2);
    const r3 = seededRand(i * 23 + 3);

    if (layer.overlayKind === 'bokeh') {
      const x = ((r1 + Math.sin(t * 0.4 + r3 * 6) * 0.06) % 1) * canvasW;
      const y = ((r2 - t * (0.04 + r3 * 0.05) + 10) % 1) * canvasH;
      const radius = 14 + r3 * 52;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, layer.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha *= 0.25 + 0.35 * Math.sin(t * 1.6 + i);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (layer.overlayKind === 'rain') {
      const x = ((r1 - t * 0.12 + 10) % 1) * canvasW;
      const y = ((r2 + t * (0.85 + r3 * 0.5)) % 1) * canvasH;
      const len = 32 + r3 * 48;
      ctx.save();
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha *= 0.35 + r3 * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.14, y + len);
      ctx.stroke();
      ctx.restore();
    } else if (layer.overlayKind === 'snow') {
      const x = ((r1 + Math.sin(t * 1.2 + i) * 0.04 + 1) % 1) * canvasW;
      const y = ((r2 + t * (0.12 + r3 * 0.12)) % 1) * canvasH;
      const rad = 2.5 + r3 * 6;
      ctx.save();
      ctx.fillStyle = layer.color;
      ctx.globalAlpha *= 0.45 + r3 * 0.45;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (layer.overlayKind === 'stars') {
      const x = r1 * canvasW;
      const y = r2 * canvasH;
      const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(t * 2 + i * 1.7));
      const rad = (1.5 + r3 * 3.5) * (0.7 + twinkle * 0.5);
      ctx.save();
      ctx.fillStyle = layer.color;
      ctx.globalAlpha *= twinkle;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function getColorFilterCss(filter?: ColorFilterPreset): string[] {
  switch (filter) {
    case 'tealOrange':
      return ['contrast(112%)', 'saturate(118%)', 'sepia(14%)'];
    case 'warmSunset':
      return ['sepia(28%)', 'saturate(128%)', 'brightness(104%)'];
    case 'noir':
      return ['grayscale(100%)', 'contrast(135%)', 'brightness(96%)'];
    case 'goldenFilm':
      return ['sepia(35%)', 'contrast(108%)', 'brightness(105%)'];
    case 'emeraldNight':
      return ['hue-rotate(15deg)', 'contrast(115%)', 'saturate(110%)'];
    case 'vividPop':
      return ['saturate(148%)', 'contrast(116%)'];
    case 'cyberCool':
      return ['hue-rotate(-18deg)', 'contrast(120%)', 'saturate(125%)'];
    case 'roseVintage':
      return ['sepia(22%)', 'hue-rotate(-14deg)', 'contrast(106%)'];
    default:
      return [];
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(0,0,0,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

const HSL_CHANNEL_CENTERS: { id: HslChannelId; center: number; width: number }[] = [
  { id: 'red', center: 0, width: 32 },
  { id: 'orange', center: 28, width: 28 },
  { id: 'yellow', center: 58, width: 30 },
  { id: 'green', center: 120, width: 52 },
  { id: 'cyan', center: 180, width: 36 },
  { id: 'blue', center: 240, width: 42 },
  { id: 'purple', center: 295, width: 45 },
];

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  if (s <= 0.0001) return [l, l, l];
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    hueToRgb(p, q, h + 1 / 3),
    hueToRgb(p, q, h),
    hueToRgb(p, q, h - 1 / 3),
  ];
}

function hasActiveHsl(adj?: ColorAdjustment): boolean {
  if (!adj?.hsl) return false;
  return HSL_CHANNEL_CENTERS.some(({ id }) => {
    const ch = adj.hsl?.[id];
    return ch && (ch.h !== 0 || ch.s !== 0 || ch.l !== 0);
  });
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function hasAnyColorAdjust(
  adj?: ColorAdjustment,
  colorFilter?: ColorFilterPreset
): boolean {
  if (colorFilter && colorFilter !== 'none') return true;
  if (!adj) return false;
  return (
    (adj.exposure || 0) !== 0 ||
    (adj.brightness || 0) !== 0 ||
    (adj.contrast || 0) !== 0 ||
    (adj.highlights || 0) !== 0 ||
    (adj.shadows || 0) !== 0 ||
    (adj.saturation || 0) !== 0 ||
    (adj.vibrance || 0) !== 0 ||
    (adj.temperature || 0) !== 0 ||
    (adj.tint || 0) !== 0 ||
    (adj.hue || 0) !== 0 ||
    (adj.sharpen || 0) > 0 ||
    (adj.fade || 0) > 0 ||
    (adj.shadowTintStrength || 0) > 0 ||
    (adj.highlightTintStrength || 0) > 0 ||
    hasActiveHsl(adj)
  );
}

function applyPixelColorGrading(
  imgData: ImageData,
  adj: ColorAdjustment | undefined,
  colorFilter?: ColorFilterPreset,
  extraColorAdjust?: { brightDelta: number; contrastDelta: number; satDelta: number }
) {
  const data = imgData.data;
  const w = imgData.width;
  const h = imgData.height;

  const exposure = adj?.exposure || 0;
  const brightness = (adj?.brightness || 0) + (extraColorAdjust?.brightDelta || 0);
  const contrast = (adj?.contrast || 0) + (extraColorAdjust?.contrastDelta || 0);
  const shadows = adj?.shadows || 0;
  const highlights = adj?.highlights || 0;
  const saturation = (adj?.saturation || 0) + (extraColorAdjust?.satDelta || 0);
  const vibrance = adj?.vibrance || 0;
  const temperature = adj?.temperature || 0;
  const tint = adj?.tint || 0;
  const globalHue = adj?.hue || 0;
  const sharpen = adj?.sharpen || 0;
  const fade = adj?.fade || 0;
  const shadowTintStr = (adj?.shadowTintStrength || 0) / 100;
  const [stR, stG, stB] = parseHexRgb(adj?.shadowTintColor || '#0f2d4a');
  const highlightTintStr = (adj?.highlightTintStrength || 0) / 100;
  const [htR, htG, htB] = parseHexRgb(adj?.highlightTintColor || '#ffd29d');

  const hslEnabled = hasActiveHsl(adj);
  const activeChannels = hslEnabled
    ? HSL_CHANNEL_CENTERS.map((meta) => ({
        ...meta,
        shift: adj?.hsl?.[meta.id] || { h: 0, s: 0, l: 0 },
      })).filter(
        (c) => c.shift.h !== 0 || c.shift.s !== 0 || c.shift.l !== 0
      )
    : [];

  const expMult = exposure !== 0 ? Math.pow(2, exposure / 30) : 1;
  const bNorm = brightness / 50;
  const bScale = 1 + bNorm * 0.42;
  const bLift = bNorm * 0.08;
  const cNorm = contrast / 50;
  const cFactor = cNorm >= 0 ? 1 + cNorm * 1.15 : Math.max(0.25, 1 + cNorm * 0.72);
  const satMult = Math.max(0, 1 + saturation / 100);
  const tempNorm = temperature / 50;
  const tintNorm = tint / 50;
  const fadeAmt = (fade / 100) * 0.38;
  const fadeFloor = (fade / 100) * 0.14;

  const lut = colorFilter && colorFilter !== 'none' ? colorFilter : null;
  const needHslPass =
    globalHue !== 0 ||
    activeChannels.length > 0 ||
    lut === 'emeraldNight' ||
    lut === 'cyberCool' ||
    lut === 'roseVintage';

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;

    // 1. Exposure + Brightness
    if (expMult !== 1) {
      r *= expMult;
      g *= expMult;
      b *= expMult;
    }
    if (brightness !== 0) {
      r = r * bScale + bLift;
      g = g * bScale + bLift;
      b = b * bScale + bLift;
    }

    // 2. Contrast
    if (contrast !== 0) {
      r = (r - 0.5) * cFactor + 0.5;
      g = (g - 0.5) * cFactor + 0.5;
      b = (b - 0.5) * cFactor + 0.5;
    }

    r = r < 0 ? 0 : r > 1 ? 1 : r;
    g = g < 0 ? 0 : g > 1 ? 1 : g;
    b = b < 0 ? 0 : b > 1 ? 1 : b;

    // 3. Shadows & Highlights recovery
    if (shadows !== 0 || highlights !== 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let delta = 0;
      if (shadows !== 0) {
        const sw = Math.pow(Math.max(0, 1 - lum * 1.65), 1.5);
        delta += (shadows / 50) * 0.34 * sw;
      }
      if (highlights !== 0) {
        const hw = Math.pow(Math.max(0, (lum - 0.35) / 0.65), 1.5);
        delta += (highlights / 50) * 0.34 * hw;
      }
      if (delta !== 0) {
        r = Math.max(0, Math.min(1, r + delta));
        g = Math.max(0, Math.min(1, g + delta));
        b = Math.max(0, Math.min(1, b + delta));
      }
    }

    // 4. Temperature & Tint
    if (tempNorm !== 0) {
      r = Math.max(0, Math.min(1, r + tempNorm * 0.16));
      b = Math.max(0, Math.min(1, b - tempNorm * 0.16));
    }
    if (tintNorm !== 0) {
      g = Math.max(0, Math.min(1, g - tintNorm * 0.13));
      r = Math.max(0, Math.min(1, r + tintNorm * 0.06));
      b = Math.max(0, Math.min(1, b + tintNorm * 0.06));
    }

    // 5. Saturation & Smart Vibrance
    if (saturation !== 0) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = Math.max(0, Math.min(1, lum + (r - lum) * satMult));
      g = Math.max(0, Math.min(1, lum + (g - lum) * satMult));
      b = Math.max(0, Math.min(1, lum + (b - lum) * satMult));
    }
    if (vibrance !== 0) {
      const max = Math.max(r, g, b);
      const avg = (r + g + b) / 3;
      const sat = max - Math.min(r, g, b);
      const amt = ((vibrance / 100) * 1.15) * (1 - sat);
      r = Math.max(0, Math.min(1, r + (r - avg) * amt));
      g = Math.max(0, Math.min(1, g + (g - avg) * amt));
      b = Math.max(0, Math.min(1, b + (b - avg) * amt));
    }

    // 6. LUT Preset Color Grades (cross-browser pixel accurate)
    if (lut) {
      if (lut === 'tealOrange') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sh = Math.max(0, 1 - lum * 1.3);
        const hi = Math.max(0, (lum - 0.35) / 0.65);
        r = Math.max(0, Math.min(1, (r - 0.5) * 1.12 + 0.5 + hi * 0.12 - sh * 0.05));
        g = Math.max(0, Math.min(1, (g - 0.5) * 1.1 + 0.5 + sh * 0.04 + hi * 0.04));
        b = Math.max(0, Math.min(1, (b - 0.5) * 1.12 + 0.5 + sh * 0.12 - hi * 0.09));
      } else if (lut === 'warmSunset') {
        r = Math.min(1, r * 1.12 + 0.03);
        g = Math.min(1, g * 1.03);
        b = Math.max(0, b * 0.84);
      } else if (lut === 'goldenFilm') {
        r = Math.min(1, (r - 0.5) * 1.08 + 0.5 + 0.06);
        g = Math.min(1, (g - 0.5) * 1.06 + 0.5 + 0.02);
        b = Math.max(0, (b - 0.5) * 1.06 + 0.5 - 0.08);
      } else if (lut === 'vividPop') {
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = Math.max(0, Math.min(1, (lum + (r - lum) * 1.42 - 0.5) * 1.15 + 0.5));
        g = Math.max(0, Math.min(1, (lum + (g - lum) * 1.42 - 0.5) * 1.15 + 0.5));
        b = Math.max(0, Math.min(1, (lum + (b - lum) * 1.42 - 0.5) * 1.15 + 0.5));
      } else if (lut === 'noir') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const n = Math.max(0, Math.min(1, (lum - 0.5) * 1.38 + 0.48));
        r = n;
        g = n;
        b = Math.min(1, n * 1.03);
      }
    }

    // 7. Global Hue + 7-Channel HSL Mixer + HSL-based LUTs
    if (needHslPass) {
      let [hue, sat, lum] = rgbToHsl(r, g, b);
      if (globalHue !== 0) {
        hue = (hue + globalHue + 360) % 360;
      }
      if (lut === 'emeraldNight') {
        hue = (hue + 14) % 360;
        sat = Math.min(1, sat * 1.12);
        lum = Math.max(0, Math.min(1, (lum - 0.5) * 1.14 + 0.5));
      } else if (lut === 'cyberCool') {
        hue = (hue - 18 + 360) % 360;
        sat = Math.min(1, sat * 1.24);
        lum = Math.max(0, Math.min(1, (lum - 0.5) * 1.18 + 0.5));
      } else if (lut === 'roseVintage') {
        hue = (hue - 10 + 360) % 360;
        sat = Math.min(1, sat * 0.92);
        lum = Math.max(0, Math.min(1, lum * 0.94 + 0.05));
      }
      if (sat > 0.03 && activeChannels.length > 0) {
        let dh = 0;
        let ds = 0;
        let dl = 0;
        for (const ch of activeChannels) {
          let diff = Math.abs(hue - ch.center);
          if (diff > 180) diff = 360 - diff;
          if (diff < ch.width) {
            const weight = 0.5 * (1 + Math.cos((Math.PI * diff) / ch.width));
            dh += (ch.shift.h / 50) * 35 * weight;
            ds += (ch.shift.s / 50) * 0.55 * weight;
            dl += (ch.shift.l / 50) * 0.32 * weight;
          }
        }
        if (dh !== 0 || ds !== 0 || dl !== 0) {
          hue = (hue + dh + 360) % 360;
          sat = Math.max(0, Math.min(1, sat + ds * sat + (ds > 0 ? ds * 0.25 : 0)));
          lum = Math.max(0, Math.min(1, lum + dl));
        }
      }
      [r, g, b] = hslToRgb(hue, sat, lum);
    }

    // 8. Split Toning & Matte Fade
    if (shadowTintStr > 0 || highlightTintStr > 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (shadowTintStr > 0) {
        const sw = Math.pow(Math.max(0, 1 - lum * 1.2), 1.6) * shadowTintStr * 0.55;
        r = r * (1 - sw) + stR * sw;
        g = g * (1 - sw) + stG * sw;
        b = b * (1 - sw) + stB * sw;
      }
      if (highlightTintStr > 0) {
        const hw = Math.pow(Math.max(0, lum), 1.6) * highlightTintStr * 0.55;
        r = r * (1 - hw) + htR * hw;
        g = g * (1 - hw) + htG * hw;
        b = b * (1 - hw) + htB * hw;
      }
    }
    if (fadeAmt > 0) {
      r = r * (1 - fadeAmt) + fadeFloor;
      g = g * (1 - fadeAmt) + fadeFloor;
      b = b * (1 - fadeAmt) + fadeFloor;
    }

    data[i] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
    data[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
    data[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
  }

  // Fast 4-neighbor Unsharp Mask / Sharpen
  if (sharpen > 0) {
    const amt = (sharpen / 100) * 0.58;
    const src = new Uint8ClampedArray(data);
    const rowStride = w * 4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * rowStride + x * 4;
        if (src[idx + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          const center = src[idx + c];
          const avgN =
            (src[idx - 4 + c] +
              src[idx + 4 + c] +
              src[idx - rowStride + c] +
              src[idx + rowStride + c]) *
            0.25;
          const sharpened = center + (center - avgN) * amt * 4;
          data[idx + c] =
            sharpened < 0 ? 0 : sharpened > 255 ? 255 : Math.round(sharpened);
        }
      }
    }
  }
}

function evaluateClipInOut(layer: Layer, localTimeMs: number, W: number, H: number) {
  let dx = 0;
  let dy = 0;
  let scaleMult = 1;
  let rotDelta = 0;
  let alphaMult = 1;
  let wipeProgress = 1;

  const inAnim = layer.inAnimation || 'none';
  const inDur = Math.max(150, layer.inDurationMs ?? 650);
  if (inAnim !== 'none' && localTimeMs < inDur) {
    const p = Math.max(0, Math.min(1, localTimeMs / inDur));
    const easeOut = 1 - Math.pow(1 - p, 3);
    const bounce =
      p < 0.7
        ? (p / 0.7) * 1.08
        : 1.08 - ((p - 0.7) / 0.3) * 0.08;

    if (inAnim === 'fadeIn') alphaMult *= easeOut;
    else if (inAnim === 'zoomIn') {
      scaleMult *= 0.55 + 0.45 * easeOut;
      alphaMult *= easeOut;
    } else if (inAnim === 'zoomOut') {
      scaleMult *= 1.45 - 0.45 * easeOut;
      alphaMult *= easeOut;
    } else if (inAnim === 'slideUp') {
      dy += (1 - easeOut) * (H * 0.35);
      alphaMult *= easeOut;
    } else if (inAnim === 'slideDown') {
      dy -= (1 - easeOut) * (H * 0.35);
      alphaMult *= easeOut;
    } else if (inAnim === 'slideLeft') {
      dx += (1 - easeOut) * (W * 0.45);
      alphaMult *= easeOut;
    } else if (inAnim === 'popBounce') {
      scaleMult *= Math.max(0.1, bounce);
      alphaMult *= Math.min(1, p * 2.5);
    } else if (inAnim === 'spinIn') {
      rotDelta += (1 - easeOut) * -180;
      scaleMult *= 0.5 + 0.5 * easeOut;
      alphaMult *= easeOut;
    } else if (inAnim === 'wipeRight') {
      wipeProgress = easeOut;
    }
  }

  const outAnim = layer.outAnimation || 'none';
  const outDur = Math.max(150, layer.outDurationMs ?? 550);
  const remain = layer.durationMs - localTimeMs;
  if (outAnim !== 'none' && remain < outDur) {
    const p = Math.max(0, Math.min(1, 1 - remain / outDur));
    const easeIn = p * p * p;

    if (outAnim === 'fadeOut') alphaMult *= 1 - easeIn;
    else if (outAnim === 'zoomOut') {
      scaleMult *= 1 - 0.45 * easeIn;
      alphaMult *= 1 - easeIn;
    } else if (outAnim === 'slideDown') {
      dy += easeIn * (H * 0.35);
      alphaMult *= 1 - easeIn;
    } else if (outAnim === 'spinOut') {
      rotDelta += easeIn * 160;
      scaleMult *= 1 - 0.5 * easeIn;
      alphaMult *= 1 - easeIn;
    }
  }

  return { dx, dy, scaleMult, rotDelta, alphaMult, wipeProgress };
}

export function getLayerDrawBox(layer: Layer, canvasW: number, canvasH: number) {
  if (layer.type === 'image' || layer.type === 'video' || layer.type === 'shape') {
    return { w: layer.width, h: layer.height };
  }
  if (layer.type === 'text') {
    const lines = layer.text.split('\n').length;
    return {
      w: Math.min(canvasW * 0.85, layer.maxWidth + 40),
      h: Math.max(80, lines * layer.fontSize * layer.lineHeight + 40),
    };
  }
  return { w: canvasW, h: canvasH };
}

function renderSingleLayerToContext(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  timeMs: number,
  W: number,
  H: number,
  options: RenderOptions
) {
  const localTimeMs = Math.max(0, Math.min(layer.durationMs, timeMs - layer.startTimeMs));
  const localSec = localTimeMs / 1000;
  const t = evaluateLayerTransform(layer, timeMs);
  const clipAnim = evaluateClipInOut(layer, localTimeMs, W, H);

    const bypassColor = options.bypassColorForLayerId === layer.id;
    const adj = bypassColor ? undefined : layer.colorAdjust;

    let effDx = 0;
    let effDy = 0;
    let effScale = 1;
    let effRot = 0;
    let blurPx = t.blur || 0;
    let glowBlur = 0;
    let glowColor = '#00e5d1';
    let rgbSplitPx = 0;

    let effColorBright = 0;
    let effColorContrast = 0;
    let effColorSat = 0;
    const exposureMult = adj?.exposure ? Math.pow(2, adj.exposure / 36) : 1;
    let brightness = (100 + (adj?.brightness || 0)) * exposureMult;
    let contrast = 100 + (adj?.contrast || 0);
    let saturate = 100 + (adj?.saturation || 0);
    const hueShift = adj?.hue || 0;
    const temperature = adj?.temperature || 0;
    const tint = adj?.tint || 0;
    const fadeVal = adj?.fade || 0;
    const adjVignette = adj?.vignette || 0;
    const adjGrain = adj?.grain || 0;
    const shadowTintStr = adj?.shadowTintStrength || 0;
    const shadowTintCol = adj?.shadowTintColor || '#0f2d4a';
    const highlightTintStr = adj?.highlightTintStrength || 0;
    const highlightTintCol = adj?.highlightTintColor || '#ffd29d';

    let flashIntensity = 0;
    let glitchIntensity = 0;
    let vignettePulseIntensity = 0;
    let zoomBlurIntensity = 0;
    let mirrorEnabled = false;
    let vhsIntensity = 0;
    let cinemaBarsIntensity = 0;

    for (const eff of layer.effects) {
      if (!eff.enabled) continue;
      if (eff.type === 'shake') {
        const mag = eff.intensity * 0.65;
        const freq = eff.speed * 14;
        const angleRad = (eff.paramA * Math.PI) / 180;
        const wave =
          Math.sin(localSec * freq) * 0.6 +
          Math.cos(localSec * freq * 1.73) * 0.4;
        effDx += Math.cos(angleRad) * wave * mag;
        effDy += Math.sin(angleRad) * wave * mag;
        effRot += Math.sin(localSec * freq * 0.85) * (eff.intensity * 0.04);
      } else if (eff.type === 'pulse') {
        const amp = (eff.intensity / 100) * 0.18;
        const beat = Math.pow(
          Math.abs(Math.sin(localSec * Math.PI * eff.speed)),
          2
        );
        effScale *= 1 + beat * amp;
      } else if (eff.type === 'swing') {
        effRot += Math.sin(localSec * eff.speed * 2.5) * (eff.intensity * 0.25);
      } else if (eff.type === 'blur') {
        blurPx += eff.intensity * 0.35;
      } else if (eff.type === 'glow') {
        glowBlur = Math.max(glowBlur, eff.intensity * 0.6);
        glowColor = eff.color || '#00e5d1';
      } else if (eff.type === 'rgbSplit') {
        rgbSplitPx = eff.intensity * 0.35;
      } else if (eff.type === 'colorAdjust') {
        const bd = (eff.intensity - 50) * 0.6;
        const cd = (eff.speed - 3) * 8;
        const sd = (eff.paramA - 50) * 0.8;
        effColorBright += bd;
        effColorContrast += cd;
        effColorSat += sd;
        brightness += bd;
        contrast += cd;
        saturate += sd;
      } else if (eff.type === 'flash') {
        const phase = (localSec * Math.max(0.5, eff.speed)) % 1;
        const spike = phase < 0.22 ? 1 - phase / 0.22 : 0;
        flashIntensity = Math.max(flashIntensity, spike * (eff.intensity / 100));
      } else if (eff.type === 'glitch') {
        glitchIntensity = eff.intensity;
      } else if (eff.type === 'vignettePulse') {
        const beat = 0.5 + 0.5 * Math.sin(localSec * Math.PI * eff.speed * 2);
        vignettePulseIntensity = (eff.intensity / 100) * (0.4 + 0.6 * beat);
      } else if (eff.type === 'zoomBlur') {
        zoomBlurIntensity = eff.intensity;
      } else if (eff.type === 'mirror') {
        mirrorEnabled = true;
      } else if (eff.type === 'vhs') {
        vhsIntensity = eff.intensity;
      } else if (eff.type === 'cinemaBars') {
        cinemaBarsIntensity = eff.intensity;
      }
    }

    ctx.save();

    if (layer.type === 'overlay') {
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.globalAlpha = Math.max(
        0,
        Math.min(1, (t.opacity / 100) * clipAnim.alphaMult)
      );
      drawOverlayLayer(ctx, layer, W, H, localTimeMs);
      ctx.restore();
      return;
    }

    const cx = W / 2 + t.x + effDx + clipAnim.dx;
    const cy = H / 2 + t.y + effDy + clipAnim.dy;

    ctx.translate(cx, cy);
    ctx.rotate(((t.rotation + effRot + clipAnim.rotDelta) * Math.PI) / 180);
    const scaleFactor = (t.scale / 100) * effScale * clipAnim.scaleMult;
    ctx.scale(scaleFactor, scaleFactor);
    ctx.globalAlpha = Math.max(
      0,
      Math.min(1, (t.opacity / 100) * clipAnim.alphaMult)
    );
    ctx.globalCompositeOperation = layer.blendMode;

    if (clipAnim.wipeProgress < 1) {
      const box = getLayerDrawBox(layer, W, H);
      ctx.beginPath();
      ctx.rect(
        -box.w / 2,
        -box.h / 2 - 40,
        box.w * clipAnim.wipeProgress,
        box.h + 80
      );
      ctx.clip();
    }

    const activeFilter = bypassColor ? 'none' : layer.colorFilter;
    const hasEffectColor =
      effColorBright !== 0 || effColorContrast !== 0 || effColorSat !== 0;
    const canPixelGrade =
      layer.type === 'image' || layer.type === 'video' || layer.type === 'shape';
    const needsPixelGrade =
      canPixelGrade &&
      ((!bypassColor && hasAnyColorAdjust(adj, activeFilter)) || hasEffectColor);

    const buildCssFilter = (includeColor: boolean) => {
      const parts: string[] = includeColor && !bypassColor
        ? [...getColorFilterCss(layer.colorFilter)]
        : [];
      if (blurPx > 0.2) parts.push(`blur(${blurPx.toFixed(1)}px)`);
      if (includeColor) {
        if (Math.round(brightness) !== 100) {
          parts.push(`brightness(${Math.max(15, brightness).toFixed(0)}%)`);
        }
        if (Math.round(contrast) !== 100) {
          parts.push(`contrast(${Math.max(20, contrast).toFixed(0)}%)`);
        }
        if (Math.round(saturate) !== 100) {
          parts.push(`saturate(${Math.max(0, saturate).toFixed(0)}%)`);
        }
        if (Math.round(hueShift) !== 0) {
          parts.push(`hue-rotate(${Math.round(hueShift)}deg)`);
        }
      }
      if (vhsIntensity > 0) {
        parts.push(`sepia(${Math.round(vhsIntensity * 0.25)}%)`);
        parts.push(`contrast(${Math.round(100 + vhsIntensity * 0.25)}%)`);
      }
      return parts.length > 0 ? parts.join(' ') : 'none';
    };

    if (glowBlur > 0) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = glowBlur;
    }

    const drawLayerRaw = (targetCtx: CanvasRenderingContext2D) => {
      if (layer.type === 'image') {
        const img = getOrLoadImage(layer.src, options.onAssetLoad);
        if (img) {
          const hw = layer.width / 2;
          const hh = layer.height / 2;
          targetCtx.save();
          if (layer.cornerRadius > 0) {
            drawRoundedRectPath(
              targetCtx,
              -hw,
              -hh,
              layer.width,
              layer.height,
              layer.cornerRadius
            );
            targetCtx.clip();
          }
          const imgRatio = img.naturalWidth / img.naturalHeight;
          const boxRatio = layer.width / layer.height;
          let dw = layer.width;
          let dh = layer.height;
          if (layer.fit === 'cover') {
            if (imgRatio > boxRatio) {
              dh = layer.height;
              dw = dh * imgRatio;
            } else {
              dw = layer.width;
              dh = dw / imgRatio;
            }
          } else {
            if (imgRatio > boxRatio) {
              dw = layer.width;
              dh = dw / imgRatio;
            } else {
              dh = layer.height;
              dw = dh * imgRatio;
            }
          }
          targetCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
          targetCtx.restore();
        } else {
          targetCtx.fillStyle = '#1e293b';
          targetCtx.fillRect(
            -layer.width / 2,
            -layer.height / 2,
            layer.width,
            layer.height
          );
        }
      } else if (layer.type === 'video') {
        const vid = getOrLoadVideo(layer.src, options.onAssetLoad, layer.id);
        if (vid) {
          const hw = layer.width / 2;
          const hh = layer.height / 2;
          targetCtx.save();
          if (layer.cornerRadius > 0) {
            drawRoundedRectPath(
              targetCtx,
              -hw,
              -hh,
              layer.width,
              layer.height,
              layer.cornerRadius
            );
            targetCtx.clip();
          }
          const vidRatio = (vid.videoWidth || 16) / (vid.videoHeight || 9);
          const boxRatio = layer.width / layer.height;
          let dw = layer.width;
          let dh = layer.height;
          if (layer.fit === 'cover') {
            if (vidRatio > boxRatio) {
              dh = layer.height;
              dw = dh * vidRatio;
            } else {
              dw = layer.width;
              dh = dw / vidRatio;
            }
          } else {
            if (vidRatio > boxRatio) {
              dw = layer.width;
              dh = dw / vidRatio;
            } else {
              dh = layer.height;
              dw = dh * vidRatio;
            }
          }
          targetCtx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
          targetCtx.restore();
        }
      } else if (layer.type === 'shape') {
        drawShape(targetCtx, layer);
      } else if (layer.type === 'text') {
        drawTextLayer(targetCtx, layer, localTimeMs);
      }
    };

    let pixelGradedSucceeded = false;

    const drawSinglePass = () => {
      if (needsPixelGrade) {
        const box = getLayerDrawBox(layer, W, H);
        const maxSide = options.isExport ? 1280 : 420;
        const scale = Math.min(1, maxSide / Math.max(1, box.w, box.h));
        const gw = Math.max(2, Math.round(box.w * scale));
        const gh = Math.max(2, Math.round(box.h * scale));
        const gCanvas = getGradingCanvas(gw, gh);
        const gCtx = gCanvas.getContext('2d', { willReadFrequently: true });
        if (gCtx) {
          gCtx.save();
          gCtx.clearRect(0, 0, gw, gh);
          gCtx.translate(gw / 2, gh / 2);
          gCtx.scale(scale, scale);
          drawLayerRaw(gCtx);
          gCtx.restore();

          try {
            const imgData = gCtx.getImageData(0, 0, gw, gh);
            applyPixelColorGrading(imgData, adj, activeFilter, {
              brightDelta: effColorBright,
              contrastDelta: effColorContrast,
              satDelta: effColorSat,
            });
            gCtx.putImageData(imgData, 0, 0);
            ctx.filter = buildCssFilter(false);
            ctx.drawImage(gCanvas, -box.w / 2, -box.h / 2, box.w, box.h);
            pixelGradedSucceeded = true;
            return;
          } catch {
            // Fallback to CSS filter if external image taints canvas
          }
        }
      }
      ctx.filter = buildCssFilter(true);
      drawLayerRaw(ctx);
    };

    // Velocity Zoom Blur radial halo passes
    if (zoomBlurIntensity > 5) {
      const steps = 4;
      for (let s = 1; s <= steps; s++) {
        ctx.save();
        ctx.globalAlpha *= 0.14;
        const z = 1 + (s * zoomBlurIntensity) / 1400;
        ctx.scale(z, z);
        drawSinglePass();
        ctx.restore();
      }
    }

    // RGB Chromatic Split
    if (rgbSplitPx > 1) {
      ctx.save();
      ctx.globalAlpha *= 0.45;
      ctx.translate(-rgbSplitPx, 0);
      drawSinglePass();
      ctx.translate(rgbSplitPx * 2, 0);
      drawSinglePass();
      ctx.restore();
    }

    // Mirror Kaleidoscope or standard draw
    if (mirrorEnabled) {
      const box = getLayerDrawBox(layer, W, H);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-box.w / 2, -box.h / 2, box.w / 2, box.h);
      ctx.clip();
      drawSinglePass();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -box.h / 2, box.w / 2, box.h);
      ctx.clip();
      ctx.scale(-1, 1);
      drawSinglePass();
      ctx.restore();
    } else {
      drawSinglePass();
    }

    // Glitch Horizontal Slice Effect
    if (glitchIntensity > 0) {
      const box = getLayerDrawBox(layer, W, H);
      const tick = Math.floor(localTimeMs / 65);
      const slices = 5;
      for (let i = 0; i < slices; i++) {
        const active = seededRand(tick * 11 + i) > 0.45;
        if (!active) continue;
        const sy = (seededRand(tick * 3 + i * 7) - 0.5) * box.h * 0.85;
        const sh = 18 + seededRand(tick + i * 19) * 44;
        const shiftX =
          (seededRand(tick * 5 + i) - 0.5) * glitchIntensity * 1.4;
        ctx.save();
        ctx.beginPath();
        ctx.rect(-box.w / 2, sy, box.w, sh);
        ctx.clip();
        ctx.translate(shiftX, 0);
        ctx.globalAlpha *= 0.85;
        drawSinglePass();
        ctx.restore();
      }
    }

    // Fallback composite passes ONLY if pixel grading didn't run (e.g. tainted external CORS image or text layer) + Grain overlay
    if (
      !bypassColor &&
      ((!pixelGradedSucceeded &&
        (temperature !== 0 ||
          tint !== 0 ||
          fadeVal > 0 ||
          shadowTintStr > 0 ||
          highlightTintStr > 0)) ||
        adjGrain > 0)
    ) {
      const box = getLayerDrawBox(layer, W, H);
      ctx.save();
      ctx.filter = 'none';
      if (layer.cornerRadius > 0) {
        drawRoundedRectPath(
          ctx,
          -box.w / 2,
          -box.h / 2,
          box.w,
          box.h,
          layer.cornerRadius
        );
        ctx.clip();
      }
      if (!pixelGradedSucceeded) {
        if (temperature !== 0) {
          ctx.globalCompositeOperation = 'soft-light';
          ctx.fillStyle =
            temperature > 0
              ? `rgba(255, 168, 76, ${(temperature / 50) * 0.44})`
              : `rgba(80, 175, 255, ${(-temperature / 50) * 0.44})`;
          ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
        }
        if (tint !== 0) {
          ctx.globalCompositeOperation = 'soft-light';
          ctx.fillStyle =
            tint > 0
              ? `rgba(235, 95, 210, ${(tint / 50) * 0.38})`
              : `rgba(72, 220, 130, ${(-tint / 50) * 0.38})`;
          ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
        }
        if (shadowTintStr > 0) {
          ctx.globalCompositeOperation = 'lighten';
          ctx.fillStyle = hexToRgba(shadowTintCol, (shadowTintStr / 100) * 0.35);
          ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
        }
        if (highlightTintStr > 0) {
          ctx.globalCompositeOperation = 'soft-light';
          ctx.fillStyle = hexToRgba(
            highlightTintCol,
            (highlightTintStr / 100) * 0.4
          );
          ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
        }
        if (fadeVal > 0) {
          ctx.globalCompositeOperation = 'lighten';
          ctx.fillStyle = `rgba(38, 42, 54, ${(fadeVal / 100) * 0.52})`;
          ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
        }
      }
      if (adjGrain > 0) {
        ctx.globalCompositeOperation = 'overlay';
        const grainCount = Math.round(adjGrain * 3.5);
        const frameSeed = Math.floor(localTimeMs / 40);
        ctx.fillStyle = '#ffffff';
        for (let gi = 0; gi < grainCount; gi++) {
          const gx = (seededRand(gi * 2.1 + frameSeed) - 0.5) * box.w;
          const gy = (seededRand(gi * 4.3 + frameSeed) - 0.5) * box.h;
          ctx.globalAlpha = 0.06 + seededRand(gi + frameSeed) * 0.14;
          ctx.fillRect(gx, gy, 2.5, 2.5);
        }
      }
      ctx.restore();
    }

    ctx.restore();

    // Full-frame post-layer effects
    if (flashIntensity > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, flashIntensity * 0.78)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (vignettePulseIntensity > 0.01 || adjVignette > 0) {
      const vigAmt = Math.max(vignettePulseIntensity, adjVignette / 100);
      ctx.save();
      const rad = Math.max(W, H) * 0.72;
      const g = ctx.createRadialGradient(
        W / 2,
        H / 2,
        rad * 0.25,
        W / 2,
        H / 2,
        rad
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, vigAmt * 0.88)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (vhsIntensity > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      const offset = (localTimeMs * 0.15) % 10;
      for (let y = offset; y < H; y += 10) {
        ctx.fillRect(0, y, W, 2);
      }
      ctx.fillStyle = 'rgba(255, 235, 195, 0.75)';
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.fillText(
        `REC ● ${(localTimeMs / 1000).toFixed(2)}s`,
        54,
        H - 64
      );
      ctx.restore();
    }

    if (cinemaBarsIntensity > 0) {
      ctx.save();
      const barH = Math.round(H * 0.14 * (cinemaBarsIntensity / 100));
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.restore();
    }
}

function drawActiveTransitionPair(
  ctx: CanvasRenderingContext2D,
  win: TransitionWindow,
  timeMs: number,
  W: number,
  H: number,
  options: RenderOptions
) {
  const rawP = Math.max(
    0,
    Math.min(1, (timeMs - win.tStart) / Math.max(1, win.tEnd - win.tStart))
  );
  const p =
    rawP < 0.5 ? 4 * rawP * rawP * rawP : 1 - Math.pow(-2 * rawP + 2, 3) / 2;

  const [bufA, bufB] = getTransitionCanvases(W, H);
  const ctxA = bufA.getContext('2d');
  const ctxB = bufB.getContext('2d');
  if (!ctxA || !ctxB) return;

  ctxA.clearRect(0, 0, W, H);
  ctxB.clearRect(0, 0, W, H);

  const timeA = Math.min(
    win.fromLayer.startTimeMs + win.fromLayer.durationMs,
    Math.max(win.fromLayer.startTimeMs, timeMs)
  );
  const timeB = Math.max(
    win.toLayer.startTimeMs,
    Math.min(win.toLayer.startTimeMs + win.toLayer.durationMs, timeMs)
  );

  renderSingleLayerToContext(ctxA, win.fromLayer, timeA, W, H, options);
  renderSingleLayerToContext(ctxB, win.toLayer, timeB, W, H, options);

  const type = win.transition.type;
  ctx.save();

  if (type === 'crossFade') {
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(bufA, 0, 0);
    ctx.globalAlpha = p;
    ctx.drawImage(bufB, 0, 0);
  } else if (type === 'slideLeft') {
    ctx.drawImage(bufA, -W * p, 0);
    ctx.drawImage(bufB, W * (1 - p), 0);
  } else if (type === 'slideRight') {
    ctx.drawImage(bufA, W * p, 0);
    ctx.drawImage(bufB, -W * (1 - p), 0);
  } else if (type === 'slideUp') {
    ctx.drawImage(bufA, 0, -H * p);
    ctx.drawImage(bufB, 0, H * (1 - p));
  } else if (type === 'slideDown') {
    ctx.drawImage(bufA, 0, H * p);
    ctx.drawImage(bufB, 0, -H * (1 - p));
  } else if (type === 'wipeRight') {
    ctx.drawImage(bufA, 0, 0);
    ctx.beginPath();
    ctx.rect(0, 0, W * p, H);
    ctx.clip();
    ctx.drawImage(bufB, 0, 0);
  } else if (type === 'wipeLeft') {
    ctx.drawImage(bufA, 0, 0);
    ctx.beginPath();
    ctx.rect(W * (1 - p), 0, W * p, H);
    ctx.clip();
    ctx.drawImage(bufB, 0, 0);
  } else if (type === 'wipeUp') {
    ctx.drawImage(bufA, 0, 0);
    ctx.beginPath();
    ctx.rect(0, H * (1 - p), W, H * p);
    ctx.clip();
    ctx.drawImage(bufB, 0, 0);
  } else if (type === 'wipeDown') {
    ctx.drawImage(bufA, 0, 0);
    ctx.beginPath();
    ctx.rect(0, 0, W, H * p);
    ctx.clip();
    ctx.drawImage(bufB, 0, 0);
  } else if (type === 'zoomIn') {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(W / 2, H / 2);
    const sA = 1 + 0.34 * p;
    ctx.scale(sA, sA);
    ctx.drawImage(bufA, -W / 2, -H / 2);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(W / 2, H / 2);
    const sB = 0.82 + 0.18 * p;
    ctx.scale(sB, sB);
    ctx.drawImage(bufB, -W / 2, -H / 2);
    ctx.restore();
  } else if (type === 'flashCut') {
    if (rawP < 0.5) {
      ctx.drawImage(bufA, 0, 0);
      ctx.fillStyle = `rgba(255,255,255,${((rawP / 0.5) * 0.92).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.drawImage(bufB, 0, 0);
      ctx.fillStyle = `rgba(255,255,255,${(((1 - rawP) / 0.5) * 0.92).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    ctx.drawImage(rawP < 0.5 ? bufA : bufB, 0, 0);
  }

  ctx.restore();
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  timeMs: number,
  options: RenderOptions = {}
) {
  const spec = ASPECT_RATIOS[project.aspectRatio];
  const W = spec.width;
  const H = spec.height;

  // 1. Background
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (project.background.mode === 'solid') {
    ctx.fillStyle = project.background.color1;
    ctx.fillRect(0, 0, W, H);
  } else {
    const rad = (project.background.angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad) * W * 0.6;
    const dy = Math.sin(rad) * H * 0.6;
    const grad = ctx.createLinearGradient(
      W / 2 - dx,
      H / 2 - dy,
      W / 2 + dx,
      H / 2 + dy
    );
    grad.addColorStop(0, project.background.color1);
    grad.addColorStop(1, project.background.color2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // 2. Active Transitions between consecutive video layers
  const activeWins = getActiveTransitionWindows(project).filter(
    (w) => timeMs >= w.tStart && timeMs <= w.tEnd
  );
  const renderedTransitions = new Set<string>();
  const skipInNormalPass = new Set<string>();
  for (const w of activeWins) {
    skipInNormalPass.add(w.fromLayer.id);
    skipInNormalPass.add(w.toLayer.id);
  }

  // 3. Layers
  for (const layer of project.layers) {
    if (!layer.visible) continue;

    if (skipInNormalPass.has(layer.id)) {
      const win = activeWins.find(
        (w) => w.fromLayer.id === layer.id || w.toLayer.id === layer.id
      );
      if (win && !renderedTransitions.has(win.transition.id)) {
        renderedTransitions.add(win.transition.id);
        drawActiveTransitionPair(ctx, win, timeMs, W, H, options);
      }
      continue;
    }

    if (
      timeMs < layer.startTimeMs ||
      timeMs > layer.startTimeMs + layer.durationMs
    ) {
      continue;
    }

    renderSingleLayerToContext(ctx, layer, timeMs, W, H, options);
  }

  // 3. Snap guides & selection gizmo (preview only)
  if (options.showGizmo) {
    if (options.snapGuides?.verticalCenter) {
      ctx.save();
      ctx.strokeStyle = '#00e5d1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 0);
      ctx.lineTo(W / 2, H);
      ctx.stroke();
      ctx.restore();
    }
    if (options.snapGuides?.horizontalCenter) {
      ctx.save();
      ctx.strokeStyle = '#00e5d1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();
      ctx.restore();
    }

    if (options.selectedLayerId) {
      const sel = project.layers.find((l) => l.id === options.selectedLayerId);
      if (
        sel &&
        sel.visible &&
        sel.type !== 'overlay' &&
        timeMs >= sel.startTimeMs &&
        timeMs <= sel.startTimeMs + sel.durationMs
      ) {
        const t = evaluateLayerTransform(sel, timeMs);
        const box = getLayerDrawBox(sel, W, H);
        const sf = t.scale / 100;

        ctx.save();
        ctx.translate(W / 2 + t.x, H / 2 + t.y);
        ctx.rotate((t.rotation * Math.PI) / 180);
        ctx.scale(sf, sf);

        ctx.strokeStyle = '#00e5d1';
        ctx.lineWidth = Math.max(2, 3 / sf);
        ctx.strokeRect(-bwOrW(box.w) / 2, -box.h / 2, box.w, box.h);

        const handleSize = Math.max(14, 18 / sf);
        const corners = [
          [-box.w / 2, -box.h / 2],
          [box.w / 2, -box.h / 2],
          [box.w / 2, box.h / 2],
          [-box.w / 2, box.h / 2],
        ];
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#00e5d1';
        for (const [hx, hy] of corners) {
          ctx.fillRect(
            hx - handleSize / 2,
            hy - handleSize / 2,
            handleSize,
            handleSize
          );
          ctx.strokeRect(
            hx - handleSize / 2,
            hy - handleSize / 2,
            handleSize,
            handleSize
          );
        }

        const rotStem = Math.max(44, 52 / sf);
        ctx.beginPath();
        ctx.moveTo(0, -box.h / 2);
        ctx.lineTo(0, -box.h / 2 - rotStem);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -box.h / 2 - rotStem, handleSize * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }
  }
}

function bwOrW(w: number) {
  return w;
}
