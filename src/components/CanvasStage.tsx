import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  Camera,
  LayoutTemplate,
  Repeat,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  AnimatableProperty,
  Language,
  Layer,
  Project,
} from '../types/editor';
import {
  getLayerDrawBox,
  renderProjectFrame,
  SnapGuides,
  syncVideoElements,
} from '../utils/canvasRenderer';
import { evaluateLayerTransform } from '../utils/easing';
import { formatTimecode, TRANSLATIONS } from '../utils/i18n';

interface CanvasStageProps {
  lang: Language;
  project: Project;
  playheadMs: number;
  isPlaying: boolean;
  selectedLayerId: string | null;
  snapEnabled: boolean;
  loopSelectedClip: boolean;
  compareOriginalLayerId: string | null;
  onTogglePlay: () => void;
  onToggleLoopClip: () => void;
  onJumpStart: () => void;
  onSelectLayer: (id: string | null) => void;
  onUpdateTransformAtPlayhead: (
    layerId: string,
    updates: Partial<Record<AnimatableProperty, number>>
  ) => void;
  onSnapshotPng: () => void;
  onOpenTemplates: () => void;
}

type DragMode =
  | { kind: 'none' }
  | {
      kind: 'move';
      layerId: string;
      startMouseX: number;
      startMouseY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'scale';
      layerId: string;
      centerX: number;
      centerY: number;
      startDist: number;
      origScale: number;
    }
  | {
      kind: 'rotate';
      layerId: string;
      centerX: number;
      centerY: number;
      startAngle: number;
      origRot: number;
    };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  lang,
  project,
  playheadMs,
  isPlaying,
  selectedLayerId,
  snapEnabled,
  loopSelectedClip,
  compareOriginalLayerId,
  onTogglePlay,
  onToggleLoopClip,
  onJumpStart,
  onSelectLayer,
  onUpdateTransformAtPlayhead,
  onSnapshotPng,
  onOpenTemplates,
}) => {
  const t = TRANSLATIONS[lang];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragMode>({ kind: 'none' });
  const [snapGuides, setSnapGuides] = useState<SnapGuides>({
    verticalCenter: false,
    horizontalCenter: false,
  });
  const [assetTick, setAssetTick] = useState(0);

  const playheadRef = useRef(playheadMs);
  playheadRef.current = playheadMs;

  const projectRef = useRef(project);
  projectRef.current = project;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const selectedIdRef = useRef(selectedLayerId);
  selectedIdRef.current = selectedLayerId;

  const snapRef = useRef(snapGuides);
  snapRef.current = snapGuides;

  const compareIdRef = useRef(compareOriginalLayerId);
  compareIdRef.current = compareOriginalLayerId;

  const spec = ASPECT_RATIOS[project.aspectRatio];

  const drawFrameAt = useCallback((time: number, playing: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const proj = projectRef.current;
    syncVideoElements(proj, time, playing);

    renderProjectFrame(ctx, proj, time, {
      selectedLayerId: selectedIdRef.current,
      showGizmo: !playing,
      snapGuides: snapRef.current,
      bypassColorForLayerId: compareIdRef.current,
      onAssetLoad: () => setAssetTick((v) => v + 1),
    });
  }, []);

  useEffect(() => {
    drawFrameAt(playheadMs, isPlaying);
  }, [
    project,
    playheadMs,
    isPlaying,
    selectedLayerId,
    snapGuides,
    compareOriginalLayerId,
    assetTick,
    drawFrameAt,
  ]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const loop = () => {
      drawFrameAt(playheadRef.current, true);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, drawFrameAt]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { cx: 0, cy: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = spec.width / Math.max(1, rect.width);
    const scaleY = spec.height / Math.max(1, rect.height);
    return {
      cx: (clientX - rect.left) * scaleX,
      cy: (clientY - rect.top) * scaleY,
    };
  };

  const hitTestLayer = (cx: number, cy: number): Layer | null => {
    for (let i = project.layers.length - 1; i >= 0; i--) {
      const layer = project.layers[i];
      if (!layer.visible || layer.locked || layer.type === 'overlay') continue;
      if (
        playheadMs < layer.startTimeMs ||
        playheadMs > layer.startTimeMs + layer.durationMs
      ) {
        continue;
      }

      const tf = evaluateLayerTransform(layer, playheadMs);
      const box = getLayerDrawBox(layer, spec.width, spec.height);
      const sf = Math.max(0.05, tf.scale / 100);
      const lx = spec.width / 2 + tf.x;
      const ly = spec.height / 2 + tf.y;

      const dx = cx - lx;
      const dy = cy - ly;
      const rad = (-tf.rotation * Math.PI) / 180;
      const rx = (dx * Math.cos(rad) - dy * Math.sin(rad)) / sf;
      const ry = (dx * Math.sin(rad) + dy * Math.cos(rad)) / sf;

      if (Math.abs(rx) <= box.w / 2 && Math.abs(ry) <= box.h / 2) {
        return layer;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPlaying) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const { cx, cy } = toCanvasCoords(e.clientX, e.clientY);

    if (selectedLayerId) {
      const sel = project.layers.find((l) => l.id === selectedLayerId);
      if (
        sel &&
        sel.visible &&
        !sel.locked &&
        sel.type !== 'overlay' &&
        playheadMs >= sel.startTimeMs &&
        playheadMs <= sel.startTimeMs + sel.durationMs
      ) {
        const tf = evaluateLayerTransform(sel, playheadMs);
        const box = getLayerDrawBox(sel, spec.width, spec.height);
        const sf = Math.max(0.05, tf.scale / 100);
        const lx = spec.width / 2 + tf.x;
        const ly = spec.height / 2 + tf.y;

        const dx = cx - lx;
        const dy = cy - ly;
        const rad = (-tf.rotation * Math.PI) / 180;
        const rx = (dx * Math.cos(rad) - dy * Math.sin(rad)) / sf;
        const ry = (dx * Math.sin(rad) + dy * Math.cos(rad)) / sf;

        const rotStem = Math.max(44, 52 / sf);
        const rotHandleDist = Math.hypot(rx - 0, ry - (-box.h / 2 - rotStem));
        if (rotHandleDist <= 38 / sf) {
          dragRef.current = {
            kind: 'rotate',
            layerId: sel.id,
            centerX: lx,
            centerY: ly,
            startAngle: Math.atan2(cy - ly, cx - lx),
            origRot: tf.rotation,
          };
          return;
        }

        const corners = [
          [-box.w / 2, -box.h / 2],
          [box.w / 2, -box.h / 2],
          [box.w / 2, box.h / 2],
          [-box.w / 2, box.h / 2],
        ];
        for (const [hx, hy] of corners) {
          if (Math.hypot(rx - hx, ry - hy) <= 38 / sf) {
            dragRef.current = {
              kind: 'scale',
              layerId: sel.id,
              centerX: lx,
              centerY: ly,
              startDist: Math.max(10, Math.hypot(cx - lx, cy - ly)),
              origScale: tf.scale,
            };
            return;
          }
        }
      }
    }

    const hit = hitTestLayer(cx, cy);
    if (hit) {
      onSelectLayer(hit.id);
      const tf = evaluateLayerTransform(hit, playheadMs);
      dragRef.current = {
        kind: 'move',
        layerId: hit.id,
        startMouseX: cx,
        startMouseY: cy,
        origX: tf.x,
        origY: tf.y,
      };
    } else {
      onSelectLayer(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.kind === 'none') return;
    const { cx, cy } = toCanvasCoords(e.clientX, e.clientY);

    if (drag.kind === 'move') {
      let nx = Math.round(drag.origX + (cx - drag.startMouseX));
      let ny = Math.round(drag.origY + (cy - drag.startMouseY));
      let vSnap = false;
      let hSnap = false;

      if (snapEnabled) {
        if (Math.abs(nx) < 18) {
          nx = 0;
          vSnap = true;
        }
        if (Math.abs(ny) < 18) {
          ny = 0;
          hSnap = true;
        }
      }
      setSnapGuides({ verticalCenter: vSnap, horizontalCenter: hSnap });
      onUpdateTransformAtPlayhead(drag.layerId, { x: nx, y: ny });
    } else if (drag.kind === 'scale') {
      const dist = Math.max(10, Math.hypot(cx - drag.centerX, cy - drag.centerY));
      const nextScale = Math.max(
        10,
        Math.min(400, Math.round(drag.origScale * (dist / drag.startDist)))
      );
      onUpdateTransformAtPlayhead(drag.layerId, { scale: nextScale });
    } else if (drag.kind === 'rotate') {
      const ang = Math.atan2(cy - drag.centerY, cx - drag.centerX);
      const deg = ((ang - drag.startAngle) * 180) / Math.PI;
      let nextRot = Math.round(drag.origRot + deg);
      if (snapEnabled && Math.abs(nextRot % 90) < 4) {
        nextRot = Math.round(nextRot / 90) * 90;
      }
      onUpdateTransformAtPlayhead(drag.layerId, { rotation: nextRot });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = { kind: 'none' };
    setSnapGuides({ verticalCenter: false, horizontalCenter: false });
  };

  return (
    <section className="bg-[#0D0D0F] flex flex-col min-h-0 h-full relative overflow-hidden">
      {/* Main canvas stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 lg:p-5 overflow-hidden">
        <div
          className="relative flex items-center justify-center shadow-2xl shadow-black/80 rounded overflow-hidden border border-white/[0.08]"
          style={{
            aspectRatio: `${spec.width} / ${spec.height}`,
            maxHeight: '100%',
            maxWidth: '100%',
            height: spec.height >= spec.width ? '100%' : 'auto',
            width: spec.width > spec.height ? '100%' : 'auto',
          }}
        >
          <canvas
            ref={canvasRef}
            width={spec.width}
            height={spec.height}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-full block touch-none cursor-crosshair"
          />

          {compareOriginalLayerId && (
            <div className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-[10px] font-semibold text-amber-300 pointer-events-none">
              ORIGINAL (BEFORE)
            </div>
          )}

          {project.layers.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
              <p className="text-xs text-zinc-300 max-w-[240px] leading-relaxed">
                {t.emptyCanvas}
              </p>
              <button
                type="button"
                onClick={onOpenTemplates}
                className="mt-3 pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#00C2CB] hover:bg-[#00D6DF] text-xs font-bold text-[#091214] transition-colors cursor-pointer"
              >
                <LayoutTemplate className="w-3.5 h-3.5" />
                <span>{t.navTemplates}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* CapCut Transport Bar */}
      <div className="h-[42px] bg-[#141417] border-t border-white/[0.06] px-4 flex items-center justify-between gap-2 shrink-0">
        <div className="font-mono-tabular text-xs text-zinc-200 tracking-tight shrink-0">
          <span className="text-[#00E5D1]">{formatTimecode(playheadMs)}</span>
          <span className="text-zinc-600 mx-1.5">/</span>
          <span className="text-zinc-400">{formatTimecode(project.durationMs)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onJumpStart}
            title={t.toStart}
            className="h-7 w-7 rounded flex items-center justify-center text-zinc-300 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? t.pause : t.play}
            className="h-7 px-3.5 rounded-full bg-white text-[#0D0D0F] hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isPlaying ? t.pause : t.play}</span>
          </button>

          <button
            type="button"
            disabled={!selectedLayerId}
            onClick={onToggleLoopClip}
            title={t.loopClip}
            className={`h-7 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-35 disabled:pointer-events-none ${
              loopSelectedClip && selectedLayerId
                ? 'bg-[#00C2CB]/20 text-[#00E5D1] border border-[#00C2CB]/50'
                : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
            }`}
          >
            <Repeat className="w-3 h-3" />
            <span className="hidden sm:inline">{t.loopClip}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onSnapshotPng}
          title={t.snapshotPng}
          className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-zinc-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          <Camera className="w-3.5 h-3.5 text-zinc-400" />
          <span>{t.snapshotPng}</span>
        </button>
      </div>
    </section>
  );
};
