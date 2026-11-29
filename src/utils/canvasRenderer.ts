import {
  ASPECT_RATIOS,
  ColorFilterPreset,
  Layer,
  OverlayLayer,
  Project,
  ShapeLayer,
  TextLayer,
} from '../types/editor';
import { evaluateLayerTransform } from './easing';

const imageCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();

export function getOrLoadImage(
  src: string,
  onLoaded?: () => void
): HTMLImageElement | null {
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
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
  onLoaded?: () => void
): HTMLVideoElement | null {
  let vid = videoCache.get(src);
  if (!vid) {
    vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.onloadeddata = () => {
      onLoaded?.();
    };
    vid.src = src;
    videoCache.set(src, vid);
  }
  return vid.readyState >= 2 ? vid : null;
}

export function syncVideoElements(
  project: Project,
  timeMs: number,
  isPlaying: boolean
) {
  for (const layer of project.layers) {
    if (layer.type !== 'video' || !layer.visible) continue;
    const vid = videoCache.get(layer.src);
    if (!vid || vid.readyState < 2) continue;
    const active =
      timeMs >= layer.startTimeMs &&
      timeMs <= layer.startTimeMs + layer.durationMs;

    if (!active) {
      if (!vid.paused) vid.pause();
      continue;
    }

    const targetSec =
      ((timeMs - layer.startTimeMs + layer.mediaOffsetMs) / 1000) %
      Math.max(0.1, vid.duration || 10);

    if (isPlaying) {
      vid.muted = layer.muted;
      vid.volume = Math.max(0, Math.min(1, layer.volume / 100));
      if (Math.abs(vid.currentTime - targetSec) > 0.25) {
        vid.currentTime = targetSec;
      }
      if (vid.paused) {
        void vid.play().catch(() => {});
      }
    } else {
      if (!vid.paused) vid.pause();
      if (Math.abs(vid.currentTime - targetSec) > 0.04) {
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

  // 2. Layers
  for (const layer of project.layers) {
    if (!layer.visible) continue;
    if (
      timeMs < layer.startTimeMs ||
      timeMs > layer.startTimeMs + layer.durationMs
    ) {
      continue;
    }

    const localTimeMs = timeMs - layer.startTimeMs;
    const localSec = localTimeMs / 1000;
    const t = evaluateLayerTransform(layer, timeMs);
    const clipAnim = evaluateClipInOut(layer, localTimeMs, W, H);

    let effDx = 0;
    let effDy = 0;
    let effScale = 1;
    let effRot = 0;
    let blurPx = 0;
    let glowBlur = 0;
    let glowColor = '#00e5d1';
    let rgbSplitPx = 0;
    let brightness = 100 + (layer.colorAdjust?.brightness || 0);
    let contrast = 100 + (layer.colorAdjust?.contrast || 0);
    let saturate = 100 + (layer.colorAdjust?.saturation || 0);
    const temperature = layer.colorAdjust?.temperature || 0;
    const tint = layer.colorAdjust?.tint || 0;
    const fadeVal = layer.colorAdjust?.fade || 0;
    const adjVignette = layer.colorAdjust?.vignette || 0;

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
        brightness += (eff.intensity - 50) * 0.6;
        contrast += (eff.speed - 3) * 8;
        saturate += (eff.paramA - 50) * 0.8;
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
      continue;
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

    const filterParts: string[] = [...getColorFilterCss(layer.colorFilter)];
    if (blurPx > 0.2) filterParts.push(`blur(${blurPx.toFixed(1)}px)`);
    if (Math.round(brightness) !== 100) {
      filterParts.push(`brightness(${Math.max(20, brightness).toFixed(0)}%)`);
    }
    if (Math.round(contrast) !== 100) {
      filterParts.push(`contrast(${Math.max(20, contrast).toFixed(0)}%)`);
    }
    if (Math.round(saturate) !== 100) {
      filterParts.push(`saturate(${Math.max(0, saturate).toFixed(0)}%)`);
    }
    if (vhsIntensity > 0) {
      filterParts.push(`sepia(${Math.round(vhsIntensity * 0.25)}%)`);
      filterParts.push(`contrast(${Math.round(100 + vhsIntensity * 0.25)}%)`);
    }
    if (filterParts.length > 0) {
      ctx.filter = filterParts.join(' ');
    }

    if (glowBlur > 0) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = glowBlur;
    }

    const drawSinglePass = () => {
      if (layer.type === 'image') {
        const img = getOrLoadImage(layer.src, options.onAssetLoad);
        if (img) {
          const hw = layer.width / 2;
          const hh = layer.height / 2;
          ctx.save();
          if (layer.cornerRadius > 0) {
            drawRoundedRectPath(
              ctx,
              -hw,
              -hh,
              layer.width,
              layer.height,
              layer.cornerRadius
            );
            ctx.clip();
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
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(
            -layer.width / 2,
            -layer.height / 2,
            layer.width,
            layer.height
          );
        }
      } else if (layer.type === 'video') {
        const vid = getOrLoadVideo(layer.src, options.onAssetLoad);
        if (vid) {
          const hw = layer.width / 2;
          const hh = layer.height / 2;
          ctx.save();
          if (layer.cornerRadius > 0) {
            drawRoundedRectPath(
              ctx,
              -hw,
              -hh,
              layer.width,
              layer.height,
              layer.cornerRadius
            );
            ctx.clip();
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
          ctx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
        }
      } else if (layer.type === 'shape') {
        drawShape(ctx, layer);
      } else if (layer.type === 'text') {
        drawTextLayer(ctx, layer, localTimeMs);
      }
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

    // CapCut Temperature / Tint / Matte Fade color passes on layer box
    if (temperature !== 0 || tint !== 0 || fadeVal > 0) {
      const box = getLayerDrawBox(layer, W, H);
      ctx.save();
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
      if (temperature !== 0) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle =
          temperature > 0
            ? `rgba(255, 168, 76, ${(temperature / 50) * 0.42})`
            : `rgba(80, 175, 255, ${(-temperature / 50) * 0.42})`;
        ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
      }
      if (tint !== 0) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle =
          tint > 0
            ? `rgba(235, 95, 210, ${(tint / 50) * 0.36})`
            : `rgba(72, 220, 130, ${(-tint / 50) * 0.36})`;
        ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
      }
      if (fadeVal > 0) {
        ctx.globalCompositeOperation = 'lighten';
        ctx.fillStyle = `rgba(38, 42, 54, ${(fadeVal / 100) * 0.52})`;
        ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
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
        const bw = box.w;
        const bh = box.h;
        const sf = t.scale / 100;

        ctx.save();
        ctx.translate(W / 2 + t.x, H / 2 + t.y);
        ctx.rotate((t.rotation * Math.PI) / 180);
        ctx.scale(sf, sf);

        ctx.strokeStyle = '#00e5d1';
        ctx.lineWidth = Math.max(2, 3 / sf);
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

        const handleSize = Math.max(14, 18 / sf);
        const corners = [
          [-bw / 2, -bh / 2],
          [bw / 2, -bh / 2],
          [bw / 2, bh / 2],
          [-bw / 2, bh / 2],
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
        ctx.moveTo(0, -bh / 2);
        ctx.lineTo(0, -bh / 2 - rotStem);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -bh / 2 - rotStem, handleSize * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }
  }
}
