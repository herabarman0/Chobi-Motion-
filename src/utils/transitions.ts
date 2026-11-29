import {
  ClipTransition,
  Layer,
  TransitionType,
  VideoLayer,
} from '../types/editor';

export interface ConsecutiveVideoPair {
  id: string;
  fromLayer: VideoLayer;
  toLayer: VideoLayer;
  cutTimeMs: number;
  gapMs: number;
  overlapMs: number;
}

export interface TransitionWindow {
  transition: ClipTransition;
  fromLayer: VideoLayer;
  toLayer: VideoLayer;
  tStart: number;
  tEnd: number;
}

export type TransitionCategory = 'fade' | 'slide' | 'wipe' | 'dynamic';

export interface TransitionPresetMeta {
  type: TransitionType;
  category: TransitionCategory;
  labelEn: string;
  labelBn: string;
}

export const TRANSITION_PRESETS: TransitionPresetMeta[] = [
  { type: 'crossFade', category: 'fade', labelEn: 'Cross Fade', labelBn: 'ক্রস ফেড' },
  { type: 'slideLeft', category: 'slide', labelEn: 'Slide Left', labelBn: 'স্লাইড বাম' },
  { type: 'slideRight', category: 'slide', labelEn: 'Slide Right', labelBn: 'স্লাইড ডান' },
  { type: 'slideUp', category: 'slide', labelEn: 'Slide Up', labelBn: 'স্লাইড উপর' },
  { type: 'slideDown', category: 'slide', labelEn: 'Slide Down', labelBn: 'স্লাইড নিচ' },
  { type: 'wipeRight', category: 'wipe', labelEn: 'Wipe Right', labelBn: 'ওয়াইপ ডান' },
  { type: 'wipeLeft', category: 'wipe', labelEn: 'Wipe Left', labelBn: 'ওয়াইপ বাম' },
  { type: 'wipeUp', category: 'wipe', labelEn: 'Wipe Up', labelBn: 'ওয়াইপ উপর' },
  { type: 'wipeDown', category: 'wipe', labelEn: 'Wipe Down', labelBn: 'ওয়াইপ নিচ' },
  { type: 'zoomIn', category: 'dynamic', labelEn: 'Zoom Cross', labelBn: 'জুম ক্রস' },
  { type: 'flashCut', category: 'dynamic', labelEn: 'Flash Cut', labelBn: 'ফ্ল্যাশ কাট' },
];

export function findConsecutiveVideoPairs(
  layers: Layer[],
  maxGapMs = 1500
): ConsecutiveVideoPair[] {
  const videos = layers
    .filter((l): l is VideoLayer => l.type === 'video' && l.visible)
    .sort((a, b) => a.startTimeMs - b.startTimeMs);

  const pairs: ConsecutiveVideoPair[] = [];
  for (let i = 0; i < videos.length - 1; i++) {
    const fromLayer = videos[i];
    const toLayer = videos[i + 1];
    const endA = fromLayer.startTimeMs + fromLayer.durationMs;
    const startB = toLayer.startTimeMs;
    const gapMs = Math.max(0, startB - endA);
    const overlapMs = Math.max(0, endA - startB);

    if (gapMs <= maxGapMs) {
      const cutTimeMs = Math.round((endA + startB) / 2);
      pairs.push({
        id: `${fromLayer.id}__${toLayer.id}`,
        fromLayer,
        toLayer,
        cutTimeMs,
        gapMs,
        overlapMs,
      });
    }
  }
  return pairs;
}

export function getTransitionWindow(
  fromLayer: VideoLayer,
  toLayer: VideoLayer,
  transition: ClipTransition
): TransitionWindow | null {
  if (transition.type === 'none' || transition.durationMs <= 0) return null;
  if (!fromLayer.visible || !toLayer.visible) return null;

  const endA = fromLayer.startTimeMs + fromLayer.durationMs;
  const startB = toLayer.startTimeMs;
  const gapMs = startB - endA;
  if (gapMs > 1500) return null;

  const maxAllowed = Math.min(
    transition.durationMs,
    Math.max(120, fromLayer.durationMs * 0.85),
    Math.max(120, toLayer.durationMs * 0.85)
  );

  const overlapMs = endA - startB;
  let tStart: number;
  let tEnd: number;

  if (overlapMs >= 120) {
    tStart = startB;
    tEnd = Math.min(endA, startB + maxAllowed);
  } else {
    const cutMs = (endA + startB) / 2;
    const half = maxAllowed / 2;
    tStart = cutMs - half;
    tEnd = cutMs + half;
  }

  if (tEnd - tStart < 40) return null;
  return { transition, fromLayer, toLayer, tStart, tEnd };
}
