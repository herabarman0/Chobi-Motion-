import {
  AnimatableProperty,
  CubicBezierCurve,
  EasingPresetId,
  Keyframe,
  Layer,
} from '../types/editor';

export const EASING_PRESETS: Record<
  EasingPresetId,
  { labelBn: string; labelEn: string; curve: CubicBezierCurve }
> = {
  linear: {
    labelBn: 'লিনিয়ার',
    labelEn: 'Linear',
    curve: { preset: 'linear', x1: 0, y1: 0, x2: 1, y2: 1 },
  },
  easeIn: {
    labelBn: 'ইজ ইন',
    labelEn: 'Ease In',
    curve: { preset: 'easeIn', x1: 0.42, y1: 0, x2: 1, y2: 1 },
  },
  easeOut: {
    labelBn: 'ইজ আউট',
    labelEn: 'Ease Out',
    curve: { preset: 'easeOut', x1: 0, y1: 0, x2: 0.2, y2: 1 },
  },
  easeInOut: {
    labelBn: 'ইজ ইন-আউট',
    labelEn: 'Ease In-Out',
    curve: { preset: 'easeInOut', x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
  },
  alightSnap: {
    labelBn: 'অ্যালাইট স্ন্যাপ',
    labelEn: 'Alight Snap',
    curve: { preset: 'alightSnap', x1: 0.16, y1: 1, x2: 0.3, y2: 1 },
  },
  overshoot: {
    labelBn: 'ওভারশুট',
    labelEn: 'Overshoot',
    curve: { preset: 'overshoot', x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
  },
  slowFastSlow: {
    labelBn: 'ভেলোসিটি কার্ভ',
    labelEn: 'Velocity Curve',
    curve: { preset: 'slowFastSlow', x1: 0.85, y1: 0, x2: 0.15, y2: 1 },
  },
};

function sampleCurveX(t: number, x1: number, x2: number): number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  return ((ax * t + bx) * t + cx) * t;
}

function sampleCurveY(t: number, y1: number, y2: number): number {
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  return ((ay * t + by) * t + cy) * t;
}

function sampleCurveDerivativeX(t: number, x1: number, x2: number): number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  return (3 * ax * t + 2 * bx) * t + cx;
}

/**
 * Evaluates a cubic-bezier(x1, y1, x2, y2) curve at progress x in [0, 1].
 * Supports overshoot y values outside [0, 1].
 */
export function evaluateCubicBezier(
  x: number,
  curve: CubicBezierCurve
): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const { x1, y1, x2, y2 } = curve;
  if (x1 === y1 && x2 === y2) return x;

  // Newton-Raphson solver with binary fallback
  let t = x;
  for (let i = 0; i < 6; i++) {
    const err = sampleCurveX(t, x1, x2) - x;
    if (Math.abs(err) < 1e-5) {
      return sampleCurveY(t, y1, y2);
    }
    const d = sampleCurveDerivativeX(t, x1, x2);
    if (Math.abs(d) < 1e-6) break;
    t -= err / d;
  }

  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 12; i++) {
    const val = sampleCurveX(t, x1, x2);
    if (Math.abs(val - x) < 1e-5) break;
    if (x > val) lo = t;
    else hi = t;
    t = 0.5 * (lo + hi);
  }
  return sampleCurveY(t, y1, y2);
}

export function evaluateKeyframes(
  keyframes: Keyframe[] | undefined,
  defaultValue: number,
  localTimeMs: number
): number {
  if (!keyframes || keyframes.length === 0) return defaultValue;

  const sorted =
    keyframes.length === 1
      ? keyframes
      : [...keyframes].sort((a, b) => a.timeMs - b.timeMs);

  if (localTimeMs <= sorted[0].timeMs) {
    return sorted[0].value;
  }
  const last = sorted[sorted.length - 1];
  if (localTimeMs >= last.timeMs) {
    return last.value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (localTimeMs >= k0.timeMs && localTimeMs <= k1.timeMs) {
      const span = k1.timeMs - k0.timeMs;
      if (span <= 0) return k1.value;
      const rawT = (localTimeMs - k0.timeMs) / span;
      const easedT = evaluateCubicBezier(rawT, k0.easing);
      return k0.value + (k1.value - k0.value) * easedT;
    }
  }

  return defaultValue;
}

export function evaluateLayerTransform(layer: Layer, globalTimeMs: number) {
  const localTimeMs = Math.max(0, globalTimeMs - layer.startTimeMs);
  const props: AnimatableProperty[] = [
    'x',
    'y',
    'scale',
    'rotation',
    'opacity',
    'blur',
  ];

  const result = { ...layer.transform, blur: layer.transform.blur ?? 0 };
  for (const prop of props) {
    const baseVal = prop === 'blur' ? (layer.transform.blur ?? 0) : layer.transform[prop];
    result[prop] = evaluateKeyframes(
      layer.keyframes[prop],
      baseVal,
      localTimeMs
    );
  }
  return result;
}
