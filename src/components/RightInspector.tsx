import React, { useState } from 'react';
import {
  Diamond,
  Trash2,
  Sliders,
  Activity,
  Sparkles,
  SunMedium,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Eye,
  CopyCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AnimatableProperty,
  BlendMode,
  ClipAnimationIn,
  ClipAnimationOut,
  ColorAdjustment,
  ColorFilterPreset,
  CubicBezierCurve,
  DEFAULT_COLOR_ADJUST,
  HslChannelId,
  HslShift,
  Language,
  Layer,
  OverlayKind,
  Project,
  ShapeKind,
  TextAnimationPreset,
} from '../types/editor';
import { evaluateLayerTransform } from '../utils/easing';
import { TRANSLATIONS } from '../utils/i18n';
import { BezierGraphEditor } from './BezierGraphEditor';

export type InspectorTab = 'basic' | 'color' | 'animate' | 'effects';
export type ColorSubTab = 'basic' | 'hsl' | 'tone' | 'lut';
export type KeyframePresetId =
  | 'zoomIn'
  | 'zoomOut'
  | 'slideReveal'
  | 'spinPop'
  | 'whipPan'
  | 'focusPull';

interface RightInspectorProps {
  lang: Language;
  project: Project;
  selectedLayer: Layer | null;
  playheadMs: number;
  autoKeyframe: boolean;
  compareOriginal: boolean;
  activeTab?: InspectorTab;
  onTabChange?: (tab: InspectorTab) => void;
  onToggleAutoKeyframe: () => void;
  onToggleCompareOriginal: () => void;
  onSelectLayer?: (layerId: string) => void;
  onUpdateProjectBackground: (bg: Project['background']) => void;
  onUpdateLayer: (
    layerId: string,
    updater: (layer: Layer) => Layer,
    recordHistory?: boolean
  ) => void;
  onApplyColorToAll: (
    adj: ColorAdjustment,
    filter?: ColorFilterPreset
  ) => void;
  onToggleKeyframe: (layerId: string, prop: AnimatableProperty) => void;
  onApplyKeyframePreset: (layerId: string, preset: KeyframePresetId) => void;
  onClearLayerKeyframes: (layerId: string) => void;
  onJumpKeyframe: (layerId: string, direction: 'prev' | 'next') => void;
  onUpdateTransformProp: (
    layerId: string,
    prop: AnimatableProperty,
    value: number,
    recordHistory?: boolean
  ) => void;
  onUpdateSegmentCurve: (
    layerId: string,
    prop: AnimatableProperty,
    keyframeId: string,
    curve: CubicBezierCurve
  ) => void;
}

const FONT_OPTIONS = [
  'Hind Siliguri',
  'Noto Sans Bengali',
  'Plus Jakarta Sans',
  'Playfair Display',
  'Oswald',
  'Bebas Neue',
];

const BLEND_MODES: BlendMode[] = [
  'source-over',
  'screen',
  'multiply',
  'overlay',
  'lighter',
];

const IN_ANIMATIONS: { id: ClipAnimationIn; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fadeIn', label: 'Fade In' },
  { id: 'zoomIn', label: 'Zoom In' },
  { id: 'zoomOut', label: 'Zoom Out' },
  { id: 'slideUp', label: 'Slide Up' },
  { id: 'slideDown', label: 'Slide Down' },
  { id: 'slideLeft', label: 'Slide Left' },
  { id: 'popBounce', label: 'Pop Bounce' },
  { id: 'spinIn', label: 'Spin In' },
  { id: 'wipeRight', label: 'Wipe Reveal' },
];

const OUT_ANIMATIONS: { id: ClipAnimationOut; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fadeOut', label: 'Fade Out' },
  { id: 'zoomOut', label: 'Zoom Out' },
  { id: 'slideDown', label: 'Slide Down' },
  { id: 'spinOut', label: 'Spin Out' },
];

const COLOR_FILTERS: { id: ColorFilterPreset; label: string }[] = [
  { id: 'none', label: 'Original' },
  { id: 'tealOrange', label: 'Teal & Orange' },
  { id: 'warmSunset', label: 'Warm Sunset' },
  { id: 'goldenFilm', label: 'Golden Film' },
  { id: 'emeraldNight', label: 'Emerald Night' },
  { id: 'cyberCool', label: 'Cyber Cool' },
  { id: 'roseVintage', label: 'Rose Vintage' },
  { id: 'vividPop', label: 'Vivid Pop' },
  { id: 'noir', label: 'Moody Noir' },
];

const PRO_COLOR_GRADES: {
  id: string;
  label: string;
  patch: Partial<ColorAdjustment>;
}[] = [
  {
    id: 'cinemaTeal',
    label: 'Cinema Teal',
    patch: {
      exposure: 4,
      contrast: 16,
      highlights: -14,
      shadows: 12,
      temperature: -8,
      vibrance: 24,
      sharpen: 18,
      shadowTintColor: '#0e3c4c',
      shadowTintStrength: 28,
      highlightTintColor: '#ffbe7d',
      highlightTintStrength: 22,
      vignette: 26,
    },
  },
  {
    id: 'goldenHour',
    label: 'Golden Glow',
    patch: {
      exposure: 8,
      contrast: 10,
      highlights: -10,
      shadows: 18,
      temperature: 22,
      tint: 6,
      vibrance: 28,
      fade: 12,
      highlightTintColor: '#ffd485',
      highlightTintStrength: 28,
    },
  },
  {
    id: 'crispPortrait',
    label: 'Crisp HD',
    patch: {
      exposure: 5,
      contrast: 14,
      highlights: -18,
      shadows: 16,
      vibrance: 18,
      sharpen: 32,
      vignette: 14,
    },
  },
  {
    id: 'moodyMatte',
    label: 'Moody Matte',
    patch: {
      exposure: -6,
      contrast: 22,
      highlights: -24,
      shadows: -8,
      saturation: -22,
      temperature: -12,
      fade: 26,
      vignette: 42,
    },
  },
];

const HSL_CHANNELS: { id: HslChannelId; dot: string; label: string }[] = [
  { id: 'red', dot: '#ef4444', label: 'Red' },
  { id: 'orange', dot: '#f97316', label: 'Orange' },
  { id: 'yellow', dot: '#eab308', label: 'Yellow' },
  { id: 'green', dot: '#22c55e', label: 'Green' },
  { id: 'cyan', dot: '#06b6d4', label: 'Cyan' },
  { id: 'blue', dot: '#3b82f6', label: 'Blue' },
  { id: 'purple', dot: '#a855f7', label: 'Purple' },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  lang,
  project,
  selectedLayer: selectedLayerProp,
  playheadMs,
  autoKeyframe,
  compareOriginal,
  activeTab,
  onTabChange,
  onToggleAutoKeyframe,
  onToggleCompareOriginal,
  onSelectLayer,
  onUpdateProjectBackground,
  onUpdateLayer,
  onApplyColorToAll,
  onToggleKeyframe,
  onApplyKeyframePreset,
  onClearLayerKeyframes,
  onJumpKeyframe,
  onUpdateTransformProp,
  onUpdateSegmentCurve,
}) => {
  const t = TRANSLATIONS[lang];
  const [internalTab, setInternalTab] = useState<InspectorTab>('basic');
  const tab = activeTab ?? internalTab;
  const visualMediaLayers = project.layers.filter(
    (l) => l.type === 'video' || l.type === 'image'
  );
  const preferredMediaLayer =
    visualMediaLayers.find(
      (l) =>
        l.type === 'video' &&
        playheadMs >= l.startTimeMs &&
        playheadMs <= l.startTimeMs + l.durationMs
    ) ||
    visualMediaLayers.find((l) => l.type === 'video') ||
    visualMediaLayers[visualMediaLayers.length - 1] ||
    null;

  const setTab = (next: InspectorTab) => {
    setInternalTab(next);
    onTabChange?.(next);
    if (
      next === 'color' &&
      preferredMediaLayer &&
      (!selectedLayerProp ||
        (selectedLayerProp.type !== 'video' && selectedLayerProp.type !== 'image'))
    ) {
      onSelectLayer?.(preferredMediaLayer.id);
    }
  };
  const [colorSubTab, setColorSubTab] = useState<ColorSubTab>('basic');
  const [activeHsl, setActiveHsl] = useState<HslChannelId>('cyan');
  const [graphProp, setGraphProp] = useState<AnimatableProperty>('scale');

  const activeLayer =
    selectedLayerProp || (tab === 'color' ? preferredMediaLayer : null);

  if (!activeLayer) {
    return (
      <aside className="bg-[#151518] border-l border-white/[0.07] p-4 flex flex-col gap-5 overflow-y-auto h-full">
        <div>
          <h2 className="text-xs font-semibold text-zinc-100">
            {t.projectSettings}
          </h2>
          <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
            {t.selectLayerPrompt}
          </p>
        </div>

        <div className="space-y-3 pt-3 border-t border-white/[0.07]">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">
              {t.bgMode}
            </label>
            <div className="grid grid-cols-2 gap-1 bg-[#101012] p-1 rounded-lg">
              {(['solid', 'gradient'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    onUpdateProjectBackground({ ...project.background, mode })
                  }
                  className={`py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                    project.background.mode === mode
                      ? 'bg-[#00C2CB] text-[#091214] font-bold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {mode === 'solid' ? t.solid : t.gradient}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-300">{t.color1}</span>
            <input
              type="color"
              value={project.background.color1}
              onChange={(e) =>
                onUpdateProjectBackground({
                  ...project.background,
                  color1: e.target.value,
                })
              }
              className="w-9 h-7 rounded bg-transparent border border-white/[0.15] cursor-pointer"
            />
          </div>

          {project.background.mode === 'gradient' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-300">{t.color2}</span>
                <input
                  type="color"
                  value={project.background.color2}
                  onChange={(e) =>
                    onUpdateProjectBackground({
                      ...project.background,
                      color2: e.target.value,
                    })
                  }
                  className="w-9 h-7 rounded bg-transparent border border-white/[0.15] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>{t.angle}</span>
                  <span className="font-mono-tabular">
                    {project.background.angleDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={project.background.angleDeg}
                  onChange={(e) =>
                    onUpdateProjectBackground({
                      ...project.background,
                      angleDeg: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
            </>
          )}
        </div>
      </aside>
    );
  }

  const selectedLayer = activeLayer;
  const activeId = activeLayer.id;
  const localTimeMs = Math.max(0, playheadMs - activeLayer.startTimeMs);
  const currentTf = evaluateLayerTransform(activeLayer, playheadMs);
  const adj: ColorAdjustment = {
    ...DEFAULT_COLOR_ADJUST,
    ...(activeLayer.colorAdjust || {}),
  };

  const updateColorAdjust = (
    patch: Partial<ColorAdjustment>,
    recordHistory = false
  ) => {
    onUpdateLayer(
      activeId,
      (l) => ({
        ...l,
        colorAdjust: {
          ...DEFAULT_COLOR_ADJUST,
          ...(l.colorAdjust || {}),
          ...patch,
        },
      }),
      recordHistory
    );
  };

  const currentHsl: HslShift = adj.hsl?.[activeHsl] || { h: 0, s: 0, l: 0 };

  const updateHslChannel = (patch: Partial<HslShift>, recordHistory = false) => {
    updateColorAdjust(
      {
        hsl: {
          ...(adj.hsl || {}),
          [activeHsl]: { ...currentHsl, ...patch },
        },
      },
      recordHistory
    );
  };

  const hasKeyframeNearPlayhead = (prop: AnimatableProperty) => {
    const list = activeLayer.keyframes[prop] || [];
    return list.some((k) => Math.abs(k.timeMs - localTimeMs) <= 45);
  };

  const propRows: {
    key: AnimatableProperty;
    label: string;
    min: number;
    max: number;
    val: number;
  }[] = [
    { key: 'x', label: t.posX, min: -900, max: 900, val: Math.round(currentTf.x) },
    { key: 'y', label: t.posY, min: -1200, max: 1200, val: Math.round(currentTf.y) },
    { key: 'scale', label: t.scale, min: 10, max: 500, val: Math.round(currentTf.scale) },
    { key: 'rotation', label: t.rotation, min: -360, max: 360, val: Math.round(currentTf.rotation) },
    { key: 'opacity', label: t.opacity, min: 0, max: 100, val: Math.round(currentTf.opacity) },
    { key: 'blur', label: t.propBlur, min: 0, max: 40, val: Math.round(currentTf.blur ?? 0) },
  ];

  const kfs = [...(selectedLayer.keyframes[graphProp] || [])].sort(
    (a, b) => a.timeMs - b.timeMs
  );
  let activeSegIndex = -1;
  if (kfs.length >= 2) {
    activeSegIndex = 0;
    for (let i = 0; i < kfs.length - 1; i++) {
      if (localTimeMs >= kfs[i].timeMs && localTimeMs <= kfs[i + 1].timeMs) {
        activeSegIndex = i;
        break;
      }
    }
  }

  const nearKf = kfs.find((k) => Math.abs(k.timeMs - localTimeMs) <= 45) || null;

  const basicColorSliders: {
    key: keyof ColorAdjustment;
    label: string;
    min: number;
    max: number;
    val: number;
  }[] = [
    { key: 'exposure', label: t.exposure, min: -50, max: 50, val: adj.exposure ?? 0 },
    { key: 'brightness', label: t.brightness, min: -50, max: 50, val: adj.brightness },
    { key: 'contrast', label: t.contrast, min: -50, max: 50, val: adj.contrast },
    { key: 'highlights', label: t.highlights, min: -50, max: 50, val: adj.highlights ?? 0 },
    { key: 'shadows', label: t.shadows, min: -50, max: 50, val: adj.shadows ?? 0 },
    { key: 'temperature', label: t.temperature, min: -50, max: 50, val: adj.temperature },
    { key: 'tint', label: t.tint, min: -50, max: 50, val: adj.tint },
    { key: 'saturation', label: t.saturation, min: -100, max: 100, val: adj.saturation },
    { key: 'vibrance', label: t.vibrance, min: -100, max: 100, val: adj.vibrance ?? 0 },
    { key: 'hue', label: t.hueShift, min: -180, max: 180, val: adj.hue ?? 0 },
  ];

  return (
    <aside className="bg-[#151518] border-l border-white/[0.07] flex flex-col min-h-0 h-full">
      {/* Header + 4 CapCut Tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-1.5 mb-2">
          <input
            type="text"
            value={selectedLayer.name}
            onChange={(e) =>
              onUpdateLayer(selectedLayer.id, (l) => ({
                ...l,
                name: e.target.value,
              }))
            }
            className="bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none border-b border-transparent focus:border-[#00C2CB] pb-0.5 truncate flex-1 min-w-0"
          />
          <button
            type="button"
            onClick={onToggleAutoKeyframe}
            title={t.autoKeyframe}
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
              autoKeyframe
                ? 'bg-[#00C2CB]/20 text-[#00E5D1] border border-[#00C2CB]/60'
                : 'bg-white/[0.06] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Diamond className={`w-2.5 h-2.5 ${autoKeyframe ? 'fill-[#00E5D1]' : ''}`} />
            <span>Auto</span>
          </button>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onJumpKeyframe(selectedLayer.id, 'prev')}
              title={t.prevKeyframe}
              className="p-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onJumpKeyframe(selectedLayer.id, 'next')}
              title={t.nextKeyframe}
              className="p-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 bg-[#101012] p-1 rounded-lg">
          {(
            [
              { id: 'basic', label: t.tabBasic, Icon: Sliders },
              { id: 'color', label: t.tabColor, Icon: SunMedium },
              { id: 'animate', label: t.tabAnimate, Icon: Activity },
              { id: 'effects', label: t.tabEffects, Icon: Sparkles },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-1.5 px-1 rounded text-[11px] font-medium flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-[#00C2CB] text-[#091214] font-bold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 min-h-0">
        {/* BASIC TAB */}
        {tab === 'basic' && (
          <>
            {selectedLayer.type === 'text' && (
              <div className="space-y-3 pb-3 border-b border-white/[0.07]">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    {t.textContent}
                  </label>
                  <textarea
                    rows={3}
                    value={selectedLayer.text}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) =>
                        l.type === 'text' ? { ...l, text: e.target.value } : l
                      )
                    }
                    className="w-full bg-[#101012] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-[#00C2CB]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">
                      {t.fontFamily}
                    </label>
                    <select
                      value={selectedLayer.fontFamily}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, (l) =>
                          l.type === 'text'
                            ? { ...l, fontFamily: e.target.value }
                            : l
                        )
                      }
                      className="w-full bg-[#101012] border border-white/[0.1] rounded px-2 py-1 text-[11px] text-zinc-200 cursor-pointer"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">
                      {t.textAnimation}
                    </label>
                    <select
                      value={selectedLayer.textAnimation}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, (l) =>
                          l.type === 'text'
                            ? {
                                ...l,
                                textAnimation: e.target.value as TextAnimationPreset,
                              }
                            : l
                        )
                      }
                      className="w-full bg-[#101012] border border-white/[0.1] rounded px-2 py-1 text-[11px] text-zinc-200 cursor-pointer"
                    >
                      <option value="none">None</option>
                      <option value="fadeUp">Fade Up</option>
                      <option value="typewriter">Typewriter</option>
                      <option value="wordPop">Lyric Pop</option>
                      <option value="scaleIn">Scale In</option>
                      <option value="slideLeft">Slide In</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                    <span>{t.fontSize}</span>
                    <span className="font-mono-tabular">
                      {selectedLayer.fontSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={140}
                    value={selectedLayer.fontSize}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) =>
                        l.type === 'text'
                          ? { ...l, fontSize: Number(e.target.value) }
                          : l
                      )
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-300">{t.textColor}</span>
                  <input
                    type="color"
                    value={selectedLayer.color}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) =>
                        l.type === 'text' ? { ...l, color: e.target.value } : l
                      )
                    }
                    className="w-8 h-6 rounded bg-transparent border border-white/[0.15] cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                      <span>{t.strokeWidth}</span>
                      <span className="font-mono-tabular">
                        {selectedLayer.strokeWidth}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={14}
                      value={selectedLayer.strokeWidth}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, (l) =>
                          l.type === 'text'
                            ? { ...l, strokeWidth: Number(e.target.value) }
                            : l
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                      <span>{t.boxBgOpacity}</span>
                      <span className="font-mono-tabular">
                        {selectedLayer.boxBgOpacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={selectedLayer.boxBgOpacity}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, (l) =>
                          l.type === 'text'
                            ? { ...l, boxBgOpacity: Number(e.target.value) }
                            : l
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedLayer.type === 'shape' && (
              <div className="space-y-3 pb-3 border-b border-white/[0.07]">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={selectedLayer.shape}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) =>
                        l.type === 'shape'
                          ? { ...l, shape: e.target.value as ShapeKind }
                          : l
                      )
                    }
                    className="flex-1 bg-[#101012] border border-white/[0.1] rounded px-2 py-1 text-xs text-zinc-200 cursor-pointer"
                  >
                    <option value="rect">Rectangle</option>
                    <option value="circle">Circle</option>
                    <option value="ring">Ring</option>
                    <option value="star">Star</option>
                    <option value="heart">Heart</option>
                  </select>
                  <input
                    type="color"
                    value={
                      selectedLayer.fillColor.startsWith('#')
                        ? selectedLayer.fillColor
                        : '#00C2CB'
                    }
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) =>
                        l.type === 'shape'
                          ? { ...l, fillColor: e.target.value }
                          : l
                      )
                    }
                    className="w-8 h-7 rounded bg-transparent border border-white/[0.15] cursor-pointer"
                  />
                </div>
              </div>
            )}

            {selectedLayer.type === 'overlay' && (
              <div className="space-y-2.5 pb-3 border-b border-white/[0.07]">
                <select
                  value={selectedLayer.overlayKind}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, (l) =>
                      l.type === 'overlay'
                        ? { ...l, overlayKind: e.target.value as OverlayKind }
                        : l
                    )
                  }
                  className="w-full bg-[#101012] border border-white/[0.1] rounded px-2 py-1.5 text-xs text-zinc-200 cursor-pointer"
                >
                  <option value="bokeh">Golden Bokeh</option>
                  <option value="rain">Rain Streaks</option>
                  <option value="snow">Snowfall</option>
                  <option value="stars">Twinkling Stars</option>
                  <option value="vignette">Cinematic Vignette</option>
                  <option value="grain">35mm Film Grain</option>
                </select>
                <div>
                  <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                    <span>{t.density}</span>
                    <span className="font-mono-tabular">{selectedLayer.density}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={selectedLayer.density}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) =>
                        l.type === 'overlay'
                          ? { ...l, density: Number(e.target.value) }
                          : l
                      )
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            )}

            {(selectedLayer.type === 'image' || selectedLayer.type === 'video') && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1 bg-[#101012] p-1 rounded-lg">
                  {(['cover', 'contain'] as const).map((fit) => (
                    <button
                      key={fit}
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, (l) =>
                          l.type === 'image' || l.type === 'video'
                            ? { ...l, fit }
                            : l
                        )
                      }
                      className={`py-1 rounded text-[11px] font-medium capitalize cursor-pointer ${
                        selectedLayer.fit === fit
                          ? 'bg-[#00C2CB] text-[#091214] font-bold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {fit}
                    </button>
                  ))}
                </div>

                {selectedLayer.type === 'video' && (
                  <div className="p-2.5 rounded-lg bg-[#1C1C21] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-300">
                        {t.videoAudioVolume}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLayer(selectedLayer.id, (l) =>
                            l.type === 'video' ? { ...l, muted: !l.muted } : l
                          )
                        }
                        className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {selectedLayer.muted ? (
                          <VolumeX className="w-3 h-3 text-rose-400" />
                        ) : (
                          <Volume2 className="w-3 h-3 text-[#00E5D1]" />
                        )}
                        <span>{t.muteVideo}</span>
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={selectedLayer.volume}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, (l) =>
                          l.type === 'video'
                            ? { ...l, volume: Number(e.target.value) }
                            : l
                        )
                      }
                      className="w-full studio-slider"
                    />
                    <div>
                      <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                        <span>{t.videoStartOffset}</span>
                        <span className="font-mono-tabular text-[#00E5D1]">
                          {(selectedLayer.mediaOffsetMs / 1000).toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(60000, selectedLayer.durationMs)}
                        step={250}
                        value={selectedLayer.mediaOffsetMs}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, (l) =>
                            l.type === 'video'
                              ? { ...l, mediaOffsetMs: Number(e.target.value) }
                              : l
                          )
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Transform + Keyframe Diamonds */}
            <div className="space-y-3">
              {propRows.map((p) => {
                const hasKf = hasKeyframeNearPlayhead(p.key);
                const totalKfs = selectedLayer.keyframes[p.key]?.length || 0;
                return (
                  <div key={p.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-zinc-300">{p.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono-tabular text-zinc-200">
                          {p.val}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleKeyframe(selectedLayer.id, p.key)}
                          title={hasKf ? t.removeKeyframe : t.addKeyframe}
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            hasKf
                              ? 'bg-[#00C2CB]/20 text-[#00E5D1]'
                              : totalKfs > 0
                                ? 'text-amber-400 hover:bg-white/[0.06]'
                                : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          <Diamond
                            className={`w-3.5 h-3.5 ${hasKf ? 'fill-[#00E5D1]' : ''}`}
                          />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      value={p.val}
                      onInput={(e) =>
                        onUpdateTransformProp(
                          selectedLayer.id,
                          p.key,
                          Number((e.target as HTMLInputElement).value),
                          false
                        )
                      }
                      onChange={(e) =>
                        onUpdateTransformProp(
                          selectedLayer.id,
                          p.key,
                          Number(e.target.value),
                          false
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                );
              })}

              <div className="pt-2 border-t border-white/[0.07] space-y-2.5">
                <div>
                  <div className="flex justify-between text-xs text-zinc-300 mb-1">
                    <span>{t.cornerRadius}</span>
                    <span className="font-mono-tabular">
                      {selectedLayer.cornerRadius}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={240}
                    value={selectedLayer.cornerRadius}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) => ({
                        ...l,
                        cornerRadius: Number(e.target.value),
                      }))
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-300 mb-1">
                    {t.blendMode}
                  </label>
                  <select
                    value={selectedLayer.blendMode}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) => ({
                        ...l,
                        blendMode: e.target.value as BlendMode,
                      }))
                    }
                    className="w-full bg-[#101012] border border-white/[0.1] rounded px-2.5 py-1.5 text-xs text-zinc-200 cursor-pointer"
                  >
                    {BLEND_MODES.map((bm) => (
                      <option key={bm} value={bm}>
                        {bm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </>
        )}

        {/* PRO COLOR GRADING TAB */}
        {tab === 'color' && (
          <div className="space-y-3.5">
            {/* Target Video/Photo Clip Switcher */}
            {visualMediaLayers.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {visualMediaLayers.map((ml) => {
                  const isTarget = ml.id === activeId;
                  return (
                    <button
                      key={ml.id}
                      type="button"
                      onClick={() => onSelectLayer?.(ml.id)}
                      className={`px-2 py-1 rounded text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                        isTarget
                          ? 'bg-[#00C2CB]/20 text-[#00E5D1] border-[#00C2CB]/60'
                          : 'bg-[#101012] text-zinc-400 border-white/[0.06] hover:text-zinc-200'
                      }`}
                    >
                      {ml.type === 'video' ? '🎬 ' : '🖼️ '}
                      {ml.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Pro Color Header Actions */}
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={onToggleCompareOriginal}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                  compareOriginal
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/50'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>{t.compareOriginal}</span>
              </button>

              <button
                type="button"
                onClick={() => onApplyColorToAll(adj, activeLayer.colorFilter)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-medium text-zinc-300 cursor-pointer"
              >
                <CopyCheck className="w-3 h-3 text-[#00E5D1]" />
                <span>{t.applyToAllClips}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(
                    activeId,
                    (l) => ({
                      ...l,
                      colorFilter: 'none',
                      colorAdjust: { ...DEFAULT_COLOR_ADJUST },
                    }),
                    true
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-medium text-zinc-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t.resetColor}</span>
              </button>
            </div>

            {/* 4 CapCut Pro Color Sub-Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-[#101012] p-1 rounded-lg">
              {(
                [
                  { id: 'basic', label: t.colorSubBasic },
                  { id: 'hsl', label: t.colorSubHsl },
                  { id: 'tone', label: t.colorSubTone },
                  { id: 'lut', label: t.colorSubLut },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setColorSubTab(sub.id)}
                  className={`py-1 rounded text-[10px] font-semibold cursor-pointer ${
                    colorSubTab === sub.id
                      ? 'bg-[#00C2CB] text-[#091214]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {/* SUB 1: PRO BASIC ADJUSTMENT + 1-CLICK PRO GRADES */}
            {colorSubTab === 'basic' && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="text-[10px] font-medium text-zinc-400">
                    {t.proColorPresets}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRO_COLOR_GRADES.map((pg) => (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() =>
                          updateColorAdjust(
                            { ...DEFAULT_COLOR_ADJUST, ...pg.patch },
                            true
                          )
                        }
                        className="px-2 py-1.5 rounded bg-[#1C1C21] hover:bg-[#25252C] border border-white/[0.06] hover:border-[#00C2CB]/50 text-[11px] font-medium text-zinc-200 text-left cursor-pointer"
                      >
                        {pg.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
                  {basicColorSliders.map((cs) => (
                    <div key={cs.key} className="space-y-1">
                      <div className="flex justify-between text-[11px] text-zinc-300">
                        <span>{cs.label}</span>
                        <span className="font-mono-tabular text-[#00E5D1]">
                          {cs.val > 0 ? `+${cs.val}` : cs.val}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={cs.min}
                        max={cs.max}
                        value={cs.val}
                        onInput={(e) =>
                          updateColorAdjust(
                            { [cs.key]: Number((e.target as HTMLInputElement).value) },
                            false
                          )
                        }
                        onChange={(e) =>
                          updateColorAdjust({ [cs.key]: Number(e.target.value) }, false)
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUB 2: 7-CHANNEL PRO HSL MIXER */}
            {colorSubTab === 'hsl' && (
              <div className="space-y-3.5">
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {t.hslChannelHint}
                </p>

                <div className="flex items-center justify-between gap-1 bg-[#101012] p-2 rounded-lg">
                  {HSL_CHANNELS.map((ch) => {
                    const chData = adj.hsl?.[ch.id];
                    const hasEdit =
                      chData && (chData.h !== 0 || chData.s !== 0 || chData.l !== 0);
                    const selected = activeHsl === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveHsl(ch.id)}
                        title={ch.label}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer relative ${
                          selected
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: ch.dot }}
                      >
                        {hasEdit && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="p-3 rounded-lg bg-[#1C1C21] border border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-100 capitalize">
                      {activeHsl}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateHslChannel({ h: 0, s: 0, l: 0 })}
                      className="text-[10px] text-[#00E5D1] hover:underline cursor-pointer"
                    >
                      {t.resetColor}
                    </button>
                  </div>

                  {(
                    [
                      { key: 'h', label: t.hslHue, val: currentHsl.h },
                      { key: 's', label: t.hslSat, val: currentHsl.s },
                      { key: 'l', label: t.hslLum, val: currentHsl.l },
                    ] as const
                  ).map((row) => (
                    <div key={row.key} className="space-y-1">
                      <div className="flex justify-between text-[11px] text-zinc-300">
                        <span>{row.label}</span>
                        <span className="font-mono-tabular text-[#00E5D1]">
                          {row.val > 0 ? `+${row.val}` : row.val}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={row.val}
                        onInput={(e) =>
                          updateHslChannel(
                            { [row.key]: Number((e.target as HTMLInputElement).value) },
                            false
                          )
                        }
                        onChange={(e) =>
                          updateHslChannel({ [row.key]: Number(e.target.value) }, false)
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUB 3: SHARPEN, MATTE FADE, VIGNETTE, GRAIN & SPLIT TONING */}
            {colorSubTab === 'tone' && (
              <div className="space-y-3.5">
                {(
                  [
                    { key: 'sharpen', label: t.sharpen, val: adj.sharpen ?? 0 },
                    { key: 'fade', label: t.fade, val: adj.fade },
                    { key: 'vignette', label: t.vignette, val: adj.vignette },
                    { key: 'grain', label: t.grain, val: adj.grain ?? 0 },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-300">
                      <span>{item.label}</span>
                      <span className="font-mono-tabular text-[#00E5D1]">
                        {item.val}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={item.val}
                      onInput={(e) =>
                        updateColorAdjust(
                          { [item.key]: Number((e.target as HTMLInputElement).value) },
                          false
                        )
                      }
                      onChange={(e) =>
                        updateColorAdjust({ [item.key]: Number(e.target.value) }, false)
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                ))}

                {/* Split Toning */}
                <div className="pt-2 border-t border-white/[0.07] space-y-3">
                  <div className="p-2.5 rounded-lg bg-[#1C1C21] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-zinc-200">
                        {t.shadowTint}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono-tabular text-[#00E5D1]">
                          {adj.shadowTintStrength ?? 0}%
                        </span>
                        <input
                          type="color"
                          value={adj.shadowTintColor || '#0f2d4a'}
                          onChange={(e) =>
                            updateColorAdjust({ shadowTintColor: e.target.value }, false)
                          }
                          className="w-6 h-5 rounded bg-transparent border border-white/[0.15] cursor-pointer"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={adj.shadowTintStrength ?? 0}
                      onInput={(e) =>
                        updateColorAdjust(
                          {
                            shadowTintStrength: Number(
                              (e.target as HTMLInputElement).value
                            ),
                          },
                          false
                        )
                      }
                      onChange={(e) =>
                        updateColorAdjust(
                          { shadowTintStrength: Number(e.target.value) },
                          false
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#1C1C21] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-zinc-200">
                        {t.highlightTint}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono-tabular text-[#00E5D1]">
                          {adj.highlightTintStrength ?? 0}%
                        </span>
                        <input
                          type="color"
                          value={adj.highlightTintColor || '#ffd29d'}
                          onChange={(e) =>
                            updateColorAdjust(
                              { highlightTintColor: e.target.value },
                              false
                            )
                          }
                          className="w-6 h-5 rounded bg-transparent border border-white/[0.15] cursor-pointer"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={adj.highlightTintStrength ?? 0}
                      onInput={(e) =>
                        updateColorAdjust(
                          {
                            highlightTintStrength: Number(
                              (e.target as HTMLInputElement).value
                            ),
                          },
                          false
                        )
                      }
                      onChange={(e) =>
                        updateColorAdjust(
                          { highlightTintStrength: Number(e.target.value) },
                          false
                        )
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SUB 4: LUT FILTER PRESETS */}
            {colorSubTab === 'lut' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-zinc-200">
                  {t.colorFilterTitle}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_FILTERS.map((cf) => (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() =>
                        onUpdateLayer(
                          activeId,
                          (l) => ({
                            ...l,
                            colorFilter: cf.id,
                          }),
                          true
                        )
                      }
                      className={`px-2.5 py-2 rounded text-[11px] font-medium text-left transition-colors cursor-pointer ${
                        (activeLayer.colorFilter || 'none') === cf.id
                          ? 'bg-[#00C2CB] text-[#091214] font-bold'
                          : 'bg-[#1C1C21] text-zinc-300 hover:bg-[#25252C]'
                      }`}
                    >
                      {cf.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ANIMATE TAB: CapCut In/Out + Pro Keyframe Presets + Keyframe Editor + Speed Graph */}
        {tab === 'animate' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-[#1C1C21] border border-white/[0.06] space-y-2.5">
              <div className="text-[11px] font-semibold text-[#00E5D1]">
                {t.clipAnimTitle}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">
                    {t.inAnimation}
                  </label>
                  <select
                    value={selectedLayer.inAnimation || 'none'}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) => ({
                        ...l,
                        inAnimation: e.target.value as ClipAnimationIn,
                      }))
                    }
                    className="w-full bg-[#101012] border border-white/[0.1] rounded px-2 py-1 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    {IN_ANIMATIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">
                    {t.outAnimation}
                  </label>
                  <select
                    value={selectedLayer.outAnimation || 'none'}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, (l) => ({
                        ...l,
                        outAnimation: e.target.value as ClipAnimationOut,
                      }))
                    }
                    className="w-full bg-[#101012] border border-white/[0.1] rounded px-2 py-1 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    {OUT_ANIMATIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                  <span>{t.animDuration}</span>
                  <span className="font-mono-tabular">
                    {((selectedLayer.inDurationMs ?? 650) / 1000).toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={2000}
                  step={50}
                  value={selectedLayer.inDurationMs ?? 650}
                  onChange={(e) => {
                    const dur = Number(e.target.value);
                    onUpdateLayer(selectedLayer.id, (l) => ({
                      ...l,
                      inDurationMs: dur,
                      outDurationMs: Math.min(dur, 1200),
                    }));
                  }}
                  className="w-full studio-slider"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">
                  {t.keyframePresetsTitle}
                </span>
                <button
                  type="button"
                  onClick={() => onClearLayerKeyframes(selectedLayer.id)}
                  className="text-[10px] text-rose-400 hover:underline cursor-pointer"
                >
                  {t.clearKeyframes}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'zoomIn', label: 'Zoom In' },
                    { id: 'zoomOut', label: 'Zoom Out' },
                    { id: 'slideReveal', label: 'Slide Reveal' },
                    { id: 'spinPop', label: 'Spin Pop' },
                    { id: 'whipPan', label: 'Whip Pan' },
                    { id: 'focusPull', label: 'Focus Pull (Blur)' },
                  ] as const
                ).map((kp) => (
                  <button
                    key={kp.id}
                    type="button"
                    onClick={() => onApplyKeyframePreset(selectedLayer.id, kp.id)}
                    className="py-1.5 px-2 rounded bg-[#1C1C21] hover:bg-[#25252C] border border-white/[0.06] text-[11px] text-zinc-200 cursor-pointer"
                  >
                    {kp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.07] space-y-3">
              <div className="grid grid-cols-3 gap-1">
                {(
                  ['x', 'y', 'scale', 'rotation', 'opacity', 'blur'] as AnimatableProperty[]
                ).map((prop) => {
                  const count = selectedLayer.keyframes[prop]?.length || 0;
                  return (
                    <button
                      key={prop}
                      type="button"
                      onClick={() => setGraphProp(prop)}
                      className={`px-2 py-1 rounded text-[11px] font-medium flex items-center justify-between cursor-pointer ${
                        graphProp === prop
                          ? 'bg-[#00C2CB] text-[#091214] font-bold'
                          : 'bg-[#1C1C21] text-zinc-300 hover:bg-[#25252C]'
                      }`}
                    >
                      <span className="capitalize">{prop}</span>
                      <span className="font-mono-tabular text-[10px]">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Keyframe Inspector at Playhead */}
              <div className="p-2.5 rounded-lg bg-[#101012] border border-white/[0.07] flex items-center justify-between gap-2">
                <div className="text-[11px] text-zinc-300">
                  <span className="capitalize font-semibold text-[#00E5D1]">
                    {graphProp}
                  </span>{' '}
                  {nearKf ? (
                    <span className="font-mono-tabular text-zinc-400">
                      @ {(nearKf.timeMs / 1000).toFixed(2)}s ={' '}
                      {Math.round(nearKf.value)}
                    </span>
                  ) : (
                    <span className="font-mono-tabular text-zinc-500">
                      @ {(localTimeMs / 1000).toFixed(2)}s
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onToggleKeyframe(selectedLayer.id, graphProp)}
                  className={`px-2 py-1 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    nearKf
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-[#00C2CB] text-[#091214]'
                  }`}
                >
                  <Diamond className="w-2.5 h-2.5 fill-current" />
                  <span>{nearKf ? t.delete : '+ ◆'}</span>
                </button>
              </div>

              {activeSegIndex >= 0 ? (
                <div>
                  <div className="flex items-center justify-between text-xs text-zinc-300 mb-2">
                    <span>{t.easingGraphTitle}</span>
                    <span className="font-mono-tabular text-[11px] text-[#00E5D1]">
                      {(kfs[activeSegIndex].timeMs / 1000).toFixed(2)}s →{' '}
                      {(kfs[activeSegIndex + 1].timeMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <BezierGraphEditor
                    lang={lang}
                    curve={kfs[activeSegIndex].easing}
                    onChange={(nextCurve) =>
                      onUpdateSegmentCurve(
                        selectedLayer.id,
                        graphProp,
                        kfs[activeSegIndex].id,
                        nextCurve
                      )
                    }
                  />
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[#101012] border border-white/[0.06] text-[11px] text-zinc-400 leading-relaxed">
                  {t.easingNeedTwo}
                </div>
              )}
            </div>
          </div>
        )}

        {/* EFFECTS STACK TAB */}
        {tab === 'effects' && (
          <div className="space-y-2.5">
            {selectedLayer.effects.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">
                {t.noEffects}
              </p>
            ) : (
              selectedLayer.effects.map((eff) => (
                <div
                  key={eff.id}
                  className="p-3 rounded-lg bg-[#1C1C21] border border-white/[0.06] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={eff.enabled}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, (l) => ({
                            ...l,
                            effects: l.effects.map((x) =>
                              x.id === eff.id
                                ? { ...x, enabled: e.target.checked }
                                : x
                            ),
                          }))
                        }
                        className="accent-[#00C2CB]"
                      />
                      <span className="capitalize">{eff.type}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, (l) => ({
                          ...l,
                          effects: l.effects.filter((x) => x.id !== eff.id),
                        }))
                      }
                      className="p-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {eff.type !== 'mirror' && (
                    <div>
                      <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                        <span>{t.intensity}</span>
                        <span className="font-mono-tabular">{eff.intensity}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={eff.intensity}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, (l) => ({
                            ...l,
                            effects: l.effects.map((x) =>
                              x.id === eff.id
                                ? { ...x, intensity: Number(e.target.value) }
                                : x
                            ),
                          }))
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  {(eff.type === 'shake' ||
                    eff.type === 'pulse' ||
                    eff.type === 'swing' ||
                    eff.type === 'flash' ||
                    eff.type === 'vignettePulse' ||
                    eff.type === 'colorAdjust') && (
                    <div>
                      <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                        <span>{t.speed}</span>
                        <span className="font-mono-tabular">
                          {eff.speed.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={8}
                        step={0.1}
                        value={eff.speed}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, (l) => ({
                            ...l,
                            effects: l.effects.map((x) =>
                              x.id === eff.id
                                ? { ...x, speed: Number(e.target.value) }
                                : x
                            ),
                          }))
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}

                  {eff.type === 'glow' && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-zinc-400">{t.color1}</span>
                      <input
                        type="color"
                        value={eff.color || '#00e5d1'}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, (l) => ({
                            ...l,
                            effects: l.effects.map((x) =>
                              x.id === eff.id ? { ...x, color: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-8 h-6 rounded bg-transparent border border-white/[0.15] cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
