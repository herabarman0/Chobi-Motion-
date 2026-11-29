import React, { useEffect, useRef, useState } from 'react';
import {
  Scissors,
  ZoomIn,
  ZoomOut,
  Volume2,
  Trash2,
  Music,
  Zap,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Undo2,
  Redo2,
  Copy,
  Magnet,
  Activity,
  Diamond,
  Play,
  Lock,
  Unlock,
  Smartphone,
  Plus,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
} from 'lucide-react';
import {
  AnimatableProperty,
  AudioTrack,
  Language,
  Layer,
  Project,
} from '../types/editor';
import { formatDurationShort, TRANSLATIONS } from '../utils/i18n';
import {
  findConsecutiveVideoPairs,
  getTransitionWindow,
} from '../utils/transitions';

interface TimelinePanelProps {
  className?: string;
  lang: Language;
  project: Project;
  playheadMs: number;
  selectedLayerId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  snapEnabled: boolean;
  beatGridEnabled: boolean;
  autoKeyframe: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleSnap: () => void;
  onToggleBeatGrid: () => void;
  onToggleAutoKeyframe: () => void;
  onSeek: (ms: number) => void;
  onPlayFrom: (ms: number) => void;
  onSelectLayer: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onDuplicateSelectedLayer: () => void;
  onDeleteSelectedLayer: () => void;
  onUpdateLayerTiming: (
    id: string,
    startTimeMs: number,
    durationMs: number
  ) => void;
  onSplitSelectedLayer: () => void;
  onJumpKeyframe: (layerId: string, dir: 'prev' | 'next') => void;
  onToggleKeyframe: (layerId: string, prop: AnimatableProperty) => void;
  onMoveKeyframeTime: (
    layerId: string,
    prop: AnimatableProperty,
    keyframeId: string,
    newLocalTimeMs: number
  ) => void;
  onAddPhoneAudio: (files: FileList) => void;
  onUpdateAudioStart: (id: string, startTimeMs: number) => void;
  onUpdateAudioOffset: (id: string, mediaOffsetMs: number) => void;
  onUpdateAudioVolume: (id: string, volume: number) => void;
  onDeleteAudioTrack: (id: string) => void;
  onOpenTransitionManager: (pairId?: string) => void;
}

type TrackDrag =
  | { kind: 'none' }
  | { kind: 'scrub' }
  | {
      kind: 'move';
      layerId: string;
      startMouseX: number;
      origStart: number;
      origDur: number;
    }
  | {
      kind: 'trimStart';
      layerId: string;
      startMouseX: number;
      origStart: number;
      origDur: number;
    }
  | {
      kind: 'trimEnd';
      layerId: string;
      startMouseX: number;
      origStart: number;
      origDur: number;
    }
  | {
      kind: 'moveAudio';
      audioId: string;
      startMouseX: number;
      origStart: number;
    }
  | {
      kind: 'moveKeyframe';
      layerId: string;
      prop: AnimatableProperty;
      keyframeId: string;
      startMouseX: number;
      origTimeMs: number;
      layerDurMs: number;
    };

const LAYER_BAR_COLORS: Record<Layer['type'], string> = {
  image: 'bg-[#1B3A54] border-[#38BDF8]/55 text-sky-50',
  video: 'bg-[#1D4058] border-[#00C2CB]/60 text-cyan-50',
  text: 'bg-[#5E3616] border-[#F59E0B]/60 text-amber-50',
  shape: 'bg-[#582236] border-[#F43F5E]/55 text-rose-50',
  overlay: 'bg-[#31295E] border-[#818CF8]/55 text-indigo-50',
};

const LAYER_DOT_COLORS: Record<Layer['type'], string> = {
  image: 'bg-sky-400',
  video: 'bg-[#00E5D1]',
  text: 'bg-amber-400',
  shape: 'bg-rose-400',
  overlay: 'bg-indigo-400',
};

const KF_SUBTRACK_PROPS: { prop: AnimatableProperty; label: string }[] = [
  { prop: 'x', label: 'Pos X' },
  { prop: 'y', label: 'Pos Y' },
  { prop: 'scale', label: 'Scale' },
  { prop: 'rotation', label: 'Rotate' },
  { prop: 'opacity', label: 'Opacity' },
  { prop: 'blur', label: 'Blur' },
];

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  className = '',
  lang,
  project,
  playheadMs,
  selectedLayerId,
  canUndo,
  canRedo,
  snapEnabled,
  beatGridEnabled,
  autoKeyframe,
  onUndo,
  onRedo,
  onToggleSnap,
  onToggleBeatGrid,
  onToggleAutoKeyframe,
  onSeek,
  onPlayFrom,
  onSelectLayer,
  onToggleVisible,
  onToggleLock,
  onMoveLayer,
  onDuplicateSelectedLayer,
  onDeleteSelectedLayer,
  onUpdateLayerTiming,
  onSplitSelectedLayer,
  onJumpKeyframe,
  onToggleKeyframe,
  onMoveKeyframeTime,
  onAddPhoneAudio,
  onUpdateAudioStart,
  onUpdateAudioOffset,
  onUpdateAudioVolume,
  onDeleteAudioTrack,
  onOpenTransitionManager,
}) => {
  const t = TRANSLATIONS[lang];
  const videoPairs = findConsecutiveVideoPairs(project.layers);
  const projectTransitions = project.transitions || [];
  const activeTransitionCount = projectTransitions.filter(
    (tr) => tr.type !== 'none'
  ).length;
  const [pxPerSec, setPxPerSec] = useState(() =>
    project.durationMs > 45000 ? 28 : 85
  );
  const [showKfTracks, setShowKfTracks] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const trackContainerRef = useRef<HTMLDivElement>(null);
  const phoneAudioInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<TrackDrag>({ kind: 'none' });

  const callbacksRef = useRef({
    onSeek,
    onUpdateLayerTiming,
    onUpdateAudioStart,
    onMoveKeyframeTime,
    pxPerSec,
    durationMs: project.durationMs,
  });
  callbacksRef.current = {
    onSeek,
    onUpdateLayerTiming,
    onUpdateAudioStart,
    onMoveKeyframeTime,
    pxPerSec,
    durationMs: project.durationMs,
  };

  const totalWidthPx = Math.max(
    640,
    (project.durationMs / 1000) * pxPerSec
  );

  const clientXToMs = (clientX: number) => {
    const el = trackContainerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    const ms = (x / callbacksRef.current.pxPerSec) * 1000;
    return Math.max(0, Math.min(callbacksRef.current.durationMs, Math.round(ms)));
  };

  useEffect(() => {
    if (!isDragging) return;

    const onWindowMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (drag.kind === 'none') return;
      const {
        onSeek: seekFn,
        onUpdateLayerTiming: updateTimingFn,
        onUpdateAudioStart: updateAudioFn,
        onMoveKeyframeTime: moveKfFn,
        pxPerSec: scalePx,
      } = callbacksRef.current;

      if (drag.kind === 'scrub') {
        seekFn(clientXToMs(e.clientX));
        return;
      }

      const dxPx = e.clientX - drag.startMouseX;
      const dxMs = Math.round((dxPx / scalePx) * 1000);
      const maxTimelineMs = 1800000;

      if (drag.kind === 'move') {
        const nextStart = Math.max(
          0,
          Math.min(maxTimelineMs, drag.origStart + dxMs)
        );
        updateTimingFn(drag.layerId, nextStart, drag.origDur);
      } else if (drag.kind === 'trimStart') {
        const maxStart = drag.origStart + drag.origDur - 250;
        const nextStart = Math.max(0, Math.min(maxStart, drag.origStart + dxMs));
        const nextDur = drag.origDur - (nextStart - drag.origStart);
        updateTimingFn(drag.layerId, nextStart, nextDur);
      } else if (drag.kind === 'trimEnd') {
        const nextDur = Math.max(
          250,
          Math.min(maxTimelineMs - drag.origStart, drag.origDur + dxMs)
        );
        updateTimingFn(drag.layerId, drag.origStart, nextDur);
      } else if (drag.kind === 'moveAudio') {
        const nextStart = Math.max(
          0,
          Math.min(maxTimelineMs, drag.origStart + dxMs)
        );
        updateAudioFn(drag.audioId, nextStart);
      } else if (drag.kind === 'moveKeyframe') {
        const nextTime = Math.max(
          0,
          Math.min(drag.layerDurMs, drag.origTimeMs + dxMs)
        );
        moveKfFn(drag.layerId, drag.prop, drag.keyframeId, nextTime);
      }
    };

    const onWindowUp = () => {
      dragRef.current = { kind: 'none' };
      setIsDragging(false);
    };

    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    return () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  }, [isDragging]);

  const startDrag = (drag: TrackDrag) => {
    dragRef.current = drag;
    setIsDragging(true);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startDrag({ kind: 'scrub' });
    onSeek(clientXToMs(e.clientX));
  };

  const secondsCount = Math.ceil(project.durationMs / 1000);
  const rulerStepSec =
    pxPerSec >= 60 ? 1 : pxPerSec >= 32 ? 2 : pxPerSec >= 16 ? 5 : 15;
  const rulerTicks: number[] = [];
  for (let s = 0; s <= secondsCount; s += rulerStepSec) {
    rulerTicks.push(s);
  }

  const beatBpm = project.audioTracks.find((a) => !a.isSfx)?.bpm || 96;
  const beatStepMs = (60 / beatBpm) * 1000;
  const beatStepPx = (beatStepMs / 1000) * pxPerSec;
  const beatStride = beatStepPx < 10 ? 4 : beatStepPx < 18 ? 2 : 1;

  const getAllKeyframeTimes = (layer: Layer): number[] => {
    const set = new Set<number>();
    Object.values(layer.keyframes).forEach((arr) => {
      arr?.forEach((kf) => set.add(kf.timeMs));
    });
    return Array.from(set);
  };

  const playheadPx = (playheadMs / 1000) * pxPerSec;
  const displayLayers = [...project.layers].reverse();

  return (
    <section
      className={`bg-[#121215] border-t border-white/[0.08] flex flex-col shrink-0 select-none ${
        className || 'h-[255px] lg:h-[280px]'
      }`}
    >
      {/* CapCut Timeline Action Toolbar */}
      <div className="h-9 px-3 bg-[#16161A] border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title={t.undo}
            className="h-7 w-7 rounded flex items-center justify-center text-zinc-300 hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer disabled:pointer-events-none"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title={t.redo}
            className="h-7 w-7 rounded flex items-center justify-center text-zinc-300 hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer disabled:pointer-events-none"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-white/[0.08] mx-1" />

          <button
            type="button"
            disabled={!selectedLayerId}
            onClick={onSplitSelectedLayer}
            title={t.splitLayer}
            className="h-7 px-2 rounded hover:bg-white/[0.08] disabled:opacity-30 text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:pointer-events-none"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.splitLayer}</span>
          </button>

          <button
            type="button"
            disabled={!selectedLayerId}
            onClick={onDuplicateSelectedLayer}
            title={t.duplicate}
            className="h-7 w-7 rounded flex items-center justify-center text-zinc-300 hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer disabled:pointer-events-none"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!selectedLayerId}
            onClick={onDeleteSelectedLayer}
            title={t.delete}
            className="h-7 w-7 rounded flex items-center justify-center text-zinc-300 hover:text-rose-400 hover:bg-rose-500/15 disabled:opacity-30 cursor-pointer disabled:pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTransitionManager(videoPairs[0]?.id)}
            title={t.transitionsTitle}
            className={`h-7 px-2 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              activeTransitionCount > 0
                ? 'bg-[#00C2CB]/20 text-[#00E5D1] border border-[#00C2CB]/45'
                : 'text-zinc-300 hover:bg-white/[0.08]'
            }`}
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span className="hidden sm:inline">{t.transitionsBtn}</span>
            {activeTransitionCount > 0 && (
              <span className="px-1 rounded-full bg-[#00C2CB] text-[#091214] text-[9px] font-bold leading-tight">
                {activeTransitionCount}
              </span>
            )}
          </button>

          <div className="h-4 w-px bg-white/[0.08] mx-1" />

          {/* Pro Keyframe Controls */}
          <button
            type="button"
            onClick={onToggleAutoKeyframe}
            title={t.autoKeyframe}
            className={`h-7 px-2 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
              autoKeyframe
                ? 'bg-[#00C2CB]/20 text-[#00E5D1]'
                : 'text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            <Diamond className={`w-3 h-3 ${autoKeyframe ? 'fill-[#00E5D1]' : ''}`} />
            <span className="hidden md:inline">{t.autoKeyframe}</span>
          </button>

          <button
            type="button"
            disabled={!selectedLayerId}
            onClick={() => setShowKfTracks((s) => !s)}
            title={t.expandKeyframes}
            className={`h-7 px-2 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-30 ${
              showKfTracks && selectedLayerId
                ? 'bg-[#00C2CB] text-[#091214]'
                : 'text-zinc-300 hover:bg-white/[0.08]'
            }`}
          >
            <span>◆</span>
            <span className="hidden sm:inline">{t.expandKeyframes}</span>
          </button>

          {selectedLayerId && (
            <div className="hidden sm:flex items-center gap-0.5 pl-1">
              <button
                type="button"
                onClick={() => onJumpKeyframe(selectedLayerId, 'prev')}
                title={t.prevKeyframe}
                className="h-7 px-1 rounded hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onJumpKeyframe(selectedLayerId, 'next')}
                title={t.nextKeyframe}
                className="h-7 px-1 rounded hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Play directly from current edit spot */}
          <button
            type="button"
            onClick={() => onPlayFrom(playheadMs)}
            title={t.playFromHere}
            className="h-7 px-2 rounded bg-white/[0.07] hover:bg-[#00C2CB]/20 hover:text-[#00E5D1] text-[10px] font-semibold text-zinc-200 inline-flex items-center gap-1 cursor-pointer ml-1"
          >
            <Play className="w-3 h-3 fill-current" />
            <span className="hidden lg:inline">{t.playFromHere}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => phoneAudioInputRef.current?.click()}
            className="h-7 px-2 rounded bg-[#00C2CB]/15 hover:bg-[#00C2CB]/25 text-[#00E5D1] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Smartphone className="w-3 h-3" />
            <span className="hidden sm:inline">{t.addPhoneMusicShort}</span>
          </button>
          <input
            ref={phoneAudioInputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.opus"
            multiple
            onChange={(e) => {
              if (e.target.files?.length) onAddPhoneAudio(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={onToggleSnap}
            title={t.snap}
            className={`h-7 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              snapEnabled
                ? 'bg-[#00C2CB]/15 text-[#00E5D1]'
                : 'text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t.snap}</span>
          </button>

          <button
            type="button"
            onClick={onToggleBeatGrid}
            title={t.beatGrid}
            className={`h-7 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              beatGridEnabled
                ? 'bg-[#00C2CB]/15 text-[#00E5D1]'
                : 'text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t.beatGrid}</span>
          </button>

          <div className="h-4 w-px bg-white/[0.08] mx-0.5" />

          <button
            type="button"
            onClick={() => setPxPerSec((v) => Math.max(10, v - 15))}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={10}
            max={200}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-14 sm:w-20 studio-slider"
          />
          <button
            type="button"
            onClick={() => setPxPerSec((v) => Math.min(200, v + 15))}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tracks Split */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Track Labels */}
        <div className="hidden md:flex flex-col w-[166px] bg-[#151518] border-r border-white/[0.07] shrink-0 overflow-y-auto">
          <div className="h-6 border-b border-white/[0.06] px-2.5 flex items-center justify-between text-[10px] font-medium text-zinc-500 shrink-0">
            <span>Tracks</span>
            <span className="font-mono-tabular">{project.layers.length}</span>
          </div>
          <div className="py-1.5 space-y-1">
            {displayLayers.map((layer) => {
              const isSelected = layer.id === selectedLayerId;
              return (
                <React.Fragment key={layer.id}>
                  <div
                    onClick={() => onSelectLayer(layer.id)}
                    className={`h-8 px-2 flex items-center justify-between gap-1 cursor-pointer ${
                      isSelected
                        ? 'bg-[#00C2CB]/12 text-[#00E5D1]'
                        : 'text-zinc-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-3.5 rounded-full shrink-0 ${LAYER_DOT_COLORS[layer.type]}`}
                      />
                      <span className="text-[11px] truncate">{layer.name}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayer(layer.id, 'up');
                        }}
                        title={t.moveUp}
                        className="p-0.5 text-zinc-500 hover:text-zinc-100 cursor-pointer"
                      >
                        <ArrowUp className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayer(layer.id, 'down');
                        }}
                        title={t.moveDown}
                        className="p-0.5 text-zinc-500 hover:text-zinc-100 cursor-pointer"
                      >
                        <ArrowDown className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayFrom(layer.startTimeMs);
                        }}
                        title={t.playFromClip}
                        className="p-0.5 text-zinc-400 hover:text-[#00E5D1] cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLock(layer.id);
                        }}
                        className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                      >
                        {layer.locked ? (
                          <Lock className="w-3 h-3 text-amber-400" />
                        ) : (
                          <Unlock className="w-3 h-3 opacity-55" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleVisible(layer.id);
                        }}
                        className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                      >
                        {layer.visible ? (
                          <Eye className="w-3 h-3" />
                        ) : (
                          <EyeOff className="w-3 h-3 text-zinc-600" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Keyframe Sub-Track Labels */}
                  {isSelected && showKfTracks && (
                    <div className="bg-[#101013] border-y border-white/[0.05] py-0.5 space-y-0.5">
                      {KF_SUBTRACK_PROPS.map(({ prop, label }) => (
                        <div
                          key={prop}
                          className="h-6 px-3 flex items-center justify-between text-[10px] text-zinc-400"
                        >
                          <span>{label}</span>
                          <button
                            type="button"
                            onClick={() => onToggleKeyframe(layer.id, prop)}
                            title={t.addKeyframe}
                            className="p-0.5 rounded hover:bg-white/[0.08] text-[#00E5D1] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </React.Fragment>
              );
            })}

            {project.audioTracks.map((track) => (
              <div
                key={track.id}
                className="h-10 pt-1 px-2 flex items-center gap-1.5 text-[11px] text-teal-300"
              >
                {track.isSfx ? (
                  <Zap className="w-3 h-3 text-amber-400 shrink-0" />
                ) : (
                  <Music className="w-3 h-3 text-teal-400 shrink-0" />
                )}
                <span className="truncate">{track.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable Timeline Canvas */}
        <div
          ref={trackContainerRef}
          className="flex-1 overflow-auto relative min-h-0 bg-[#101013]"
        >
          <div
            style={{ width: `${totalWidthPx + 80}px` }}
            className="relative min-h-full"
          >
            {/* Ruler (Drag to scrub, double-click plays right from spot) */}
            <div
              onPointerDown={handleRulerPointerDown}
              onDoubleClick={(e) => onPlayFrom(clientXToMs(e.clientX))}
              className="h-6 bg-[#17171B] border-b border-white/[0.06] sticky top-0 z-20 cursor-ew-resize touch-none"
            >
              {rulerTicks.map((sec) => (
                <React.Fragment key={sec}>
                  <div
                    style={{ left: `${sec * pxPerSec}px` }}
                    className="absolute top-0 bottom-0 border-l border-white/[0.16] pl-1 text-[10px] font-mono-tabular text-zinc-400 flex items-center pointer-events-none whitespace-nowrap"
                  >
                    {sec === 0 ? '0s' : formatDurationShort(sec * 1000)}
                  </div>
                  {sec + rulerStepSec / 2 <= secondsCount && (
                    <div
                      style={{ left: `${(sec + rulerStepSec / 2) * pxPerSec}px` }}
                      className="absolute bottom-0 h-1.5 border-l border-white/[0.08] pointer-events-none"
                    />
                  )}
                </React.Fragment>
              ))}
            </div>

            {beatGridEnabled && (
              <div className="absolute inset-0 top-6 pointer-events-none z-0">
                {Array.from({
                  length: Math.floor(project.durationMs / (beatStepMs * beatStride)),
                }).map((_, i) => (
                  <div
                    key={i}
                    style={{
                      left: `${((i * beatStepMs * beatStride) / 1000) * pxPerSec}px`,
                    }}
                    className="absolute top-0 bottom-0 border-l border-amber-400/15"
                  />
                ))}
              </div>
            )}

            <div className="py-1.5 space-y-1 relative z-10">
              {displayLayers.map((layer) => {
                const leftPx = (layer.startTimeMs / 1000) * pxPerSec;
                const widthPx = Math.max(
                  28,
                  (layer.durationMs / 1000) * pxPerSec
                );
                const isSelected = layer.id === selectedLayerId;
                const kfs = getAllKeyframeTimes(layer);

                return (
                  <React.Fragment key={layer.id}>
                    <div className="h-8 relative">
                      <div
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onPlayFrom(clientXToMs(e.clientX));
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectLayer(layer.id);
                          if (layer.locked) return;
                          startDrag({
                            kind: 'move',
                            layerId: layer.id,
                            startMouseX: e.clientX,
                            origStart: layer.startTimeMs,
                            origDur: layer.durationMs,
                          });
                        }}
                        className={`absolute top-0.5 bottom-0.5 rounded border flex items-center px-3 transition-shadow touch-none cursor-grab active:cursor-grabbing ${
                          LAYER_BAR_COLORS[layer.type]
                        } ${isSelected ? 'ring-1 ring-white' : ''}`}
                      >
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectLayer(layer.id);
                            if (layer.locked) return;
                            startDrag({
                              kind: 'trimStart',
                              layerId: layer.id,
                              startMouseX: e.clientX,
                              origStart: layer.startTimeMs,
                              origDur: layer.durationMs,
                            });
                          }}
                          className="absolute left-0 top-0 bottom-0 w-3 sm:w-2.5 cursor-w-resize hover:bg-white/40 active:bg-[#00E5D1]/70 rounded-l touch-none"
                        />

                        <span className="text-[11px] font-medium truncate pointer-events-none">
                          {layer.name}
                        </span>

                        {kfs.map((kfLocalMs) => {
                          const kfOffsetPx = (kfLocalMs / 1000) * pxPerSec;
                          if (kfOffsetPx < 0 || kfOffsetPx > widthPx) return null;
                          return (
                            <button
                              key={kfLocalMs}
                              type="button"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onSelectLayer(layer.id);
                                onSeek(layer.startTimeMs + kfLocalMs);
                              }}
                              style={{ left: `${kfOffsetPx}px` }}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-[#00E5D1] border border-[#101012] hover:scale-125 transition-transform cursor-pointer z-10"
                              title={`Keyframe ${(kfLocalMs / 1000).toFixed(2)}s`}
                            />
                          );
                        })}

                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectLayer(layer.id);
                            if (layer.locked) return;
                            startDrag({
                              kind: 'trimEnd',
                              layerId: layer.id,
                              startMouseX: e.clientX,
                              origStart: layer.startTimeMs,
                              origDur: layer.durationMs,
                            });
                          }}
                          className="absolute right-0 top-0 bottom-0 w-3 sm:w-2.5 cursor-e-resize hover:bg-white/40 active:bg-[#00E5D1]/70 rounded-r touch-none"
                        />
                      </div>

                      {/* CapCut-style Transition Junction Badge for consecutive video layers */}
                      {layer.type === 'video' &&
                        videoPairs
                          .filter((pair) => pair.fromLayer.id === layer.id)
                          .map((pair) => {
                            const tr = projectTransitions.find(
                              (item) =>
                                item.fromLayerId === pair.fromLayer.id &&
                                item.toLayerId === pair.toLayer.id
                            );
                            const isActive = !!tr && tr.type !== 'none';
                            const win =
                              tr && isActive
                                ? getTransitionWindow(
                                    pair.fromLayer,
                                    pair.toLayer,
                                    tr
                                  )
                                : null;
                            const cutX = (pair.cutTimeMs / 1000) * pxPerSec;
                            return (
                              <React.Fragment key={pair.id}>
                                {win && (
                                  <div
                                    style={{
                                      left: `${(win.tStart / 1000) * pxPerSec}px`,
                                      width: `${Math.max(
                                        6,
                                        ((win.tEnd - win.tStart) / 1000) * pxPerSec
                                      )}px`,
                                    }}
                                    className="absolute top-1 bottom-1 rounded bg-[#00E5D1]/25 border border-[#00E5D1]/60 pointer-events-none z-10"
                                  />
                                )}
                                <button
                                  type="button"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenTransitionManager(pair.id);
                                  }}
                                  style={{ left: `${cutX}px` }}
                                  title={t.transitionsTitle}
                                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-md border flex items-center justify-center z-20 transition-transform hover:scale-115 cursor-pointer shadow ${
                                    isActive
                                      ? 'bg-[#00C2CB] border-white text-[#091214]'
                                      : 'bg-[#1D1D24] border-zinc-400/70 text-zinc-200 hover:border-[#00E5D1]'
                                  }`}
                                >
                                  <ArrowLeftRight className="w-3 h-3" />
                                </button>
                              </React.Fragment>
                            );
                          })}
                    </div>

                    {/* Expanded Interactive Keyframe Sub-Tracks */}
                    {isSelected && showKfTracks && (
                      <div className="bg-[#0D0D10] border-y border-white/[0.05] py-0.5 space-y-0.5">
                        {KF_SUBTRACK_PROPS.map(({ prop }) => {
                          const propKfs = [...(layer.keyframes[prop] || [])].sort(
                            (a, b) => a.timeMs - b.timeMs
                          );
                          const spanLeftPx =
                            propKfs.length >= 2
                              ? ((layer.startTimeMs + propKfs[0].timeMs) / 1000) *
                                pxPerSec
                              : 0;
                          const spanRightPx =
                            propKfs.length >= 2
                              ? ((layer.startTimeMs +
                                  propKfs[propKfs.length - 1].timeMs) /
                                  1000) *
                                pxPerSec
                              : 0;

                          return (
                            <div
                              key={prop}
                              className="h-6 relative bg-white/[0.015]"
                            >
                              {propKfs.length >= 2 && (
                                <div
                                  style={{
                                    left: `${spanLeftPx}px`,
                                    width: `${Math.max(2, spanRightPx - spanLeftPx)}px`,
                                  }}
                                  className="absolute top-1/2 -translate-y-1/2 h-1 bg-[#00C2CB]/35 rounded-full pointer-events-none"
                                />
                              )}

                              {propKfs.map((kf) => {
                                const kfX =
                                  ((layer.startTimeMs + kf.timeMs) / 1000) *
                                  pxPerSec;
                                const isAtHead =
                                  Math.abs(
                                    layer.startTimeMs + kf.timeMs - playheadMs
                                  ) <= 45;
                                return (
                                  <button
                                    key={kf.id}
                                    type="button"
                                    style={{ left: `${kfX}px` }}
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      onSeek(layer.startTimeMs + kf.timeMs);
                                      startDrag({
                                        kind: 'moveKeyframe',
                                        layerId: layer.id,
                                        prop,
                                        keyframeId: kf.id,
                                        startMouseX: e.clientX,
                                        origTimeMs: kf.timeMs,
                                        layerDurMs: layer.durationMs,
                                      });
                                    }}
                                    title={`${prop}: ${Math.round(kf.value)} @ ${(kf.timeMs / 1000).toFixed(2)}s`}
                                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rotate-45 border cursor-ew-resize touch-none transition-transform hover:scale-125 ${
                                      isAtHead
                                        ? 'bg-white border-[#00E5D1] scale-110'
                                        : 'bg-[#00E5D1] border-[#101012]'
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {project.audioTracks.map((track: AudioTrack) => {
                const leftPx = (track.startTimeMs / 1000) * pxPerSec;
                const widthPx = Math.max(
                  130,
                  (Math.min(track.durationMs, project.durationMs - track.startTimeMs) /
                    1000) *
                    pxPerSec
                );
                const isSfx = !!track.isSfx;
                return (
                  <div key={track.id} className="h-10 relative pt-1">
                    <div
                      style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        startDrag({
                          kind: 'moveAudio',
                          audioId: track.id,
                          startMouseX: e.clientX,
                          origStart: track.startTimeMs,
                        });
                      }}
                      className={`h-8 rounded border px-2 flex items-center justify-between gap-2 overflow-hidden relative touch-none cursor-grab active:cursor-grabbing ${
                        isSfx
                          ? 'bg-[#4C3216] border-amber-500/50'
                          : 'bg-[#124542] border-[#00C2CB]/50'
                      }`}
                    >
                      <div className="absolute inset-0 flex items-center gap-[2px] px-1 opacity-45 pointer-events-none">
                        {track.waveform.map((pk, idx) => (
                          <div
                            key={idx}
                            style={{ height: `${Math.max(12, pk * 88)}%` }}
                            className={`flex-1 rounded-full min-w-[1px] ${
                              isSfx ? 'bg-amber-400' : 'bg-[#00E5D1]'
                            }`}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 z-10 min-w-0 pointer-events-none">
                        {isSfx ? (
                          <Zap className="w-3 h-3 text-amber-300 shrink-0" />
                        ) : (
                          <Music className="w-3 h-3 text-[#00E5D1] shrink-0" />
                        )}
                        <span className="text-[11px] font-medium text-zinc-100 truncate">
                          {track.name}
                        </span>
                      </div>

                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 z-10 shrink-0 bg-black/65 px-1.5 py-0.5 rounded"
                      >
                        {!isSfx && !track.synthPreset && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextOffset =
                                ((track.mediaOffsetMs || 0) + 5000) %
                                Math.max(5000, track.durationMs);
                              onUpdateAudioOffset(track.id, nextOffset);
                            }}
                            title={t.songOffset}
                            className="px-1 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.15] text-[9px] font-mono-tabular text-[#00E5D1] cursor-pointer"
                          >
                            +{Math.round((track.mediaOffsetMs || 0) / 1000)}s
                          </button>
                        )}
                        <Volume2 className="w-3 h-3 text-zinc-300" />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={track.volume}
                          onChange={(e) =>
                            onUpdateAudioVolume(track.id, Number(e.target.value))
                          }
                          className="w-10 studio-slider"
                        />
                        <button
                          type="button"
                          onClick={() => onDeleteAudioTrack(track.id)}
                          className="text-zinc-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* White CapCut Playhead Needle with Cyan Cap */}
            <div
              style={{ left: `${playheadPx}px` }}
              className="absolute top-0 bottom-0 w-0.5 bg-white z-30 pointer-events-none"
            >
              <div className="w-2.5 h-3 bg-[#00E5D1] -translate-x-[4px] rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
