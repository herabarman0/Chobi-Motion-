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
export type KeyframePresetId = 'zoomIn' | 'zoomOut' | 'slideReveal' | 'spinPop';

interface RightInspectorProps {
  lang: Language;
  project: Project;
  selectedLayer: Layer | null;
  playheadMs: number;
  onUpdateProjectBackground: (bg: Project['background']) => void;
  onUpdateLayer: (layerId: string, updater: (layer: Layer) => Layer) => void;
  onToggleKeyframe: (layerId: string, prop: AnimatableProperty) => void;
  onApplyKeyframePreset: (layerId: string, preset: KeyframePresetId) => void;
  onJumpKeyframe: (layerId: string, direction: 'prev' | 'next') => void;
  onUpdateTransformProp: (
    layerId: string,
    prop: AnimatableProperty,
    value: number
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

export const RightInspector: React.FC<RightInspectorProps> = ({
  lang,
  project,
  selectedLayer,
  playheadMs,
  onUpdateProjectBackground,
  onUpdateLayer,
  onToggleKeyframe,
  onApplyKeyframePreset,
  onJumpKeyframe,
  onUpdateTransformProp,
  onUpdateSegmentCurve,
}) => {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<InspectorTab>('basic');
  const [graphProp, setGraphProp] = useState<AnimatableProperty>('scale');

  if (!selectedLayer) {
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

  const localTimeMs = Math.max(0, playheadMs - selectedLayer.startTimeMs);
  const currentTf = evaluateLayerTransform(selectedLayer, playheadMs);
  const adj: ColorAdjustment = selectedLayer.colorAdjust || DEFAULT_COLOR_ADJUST;

  const updateColorAdjust = (patch: Partial<ColorAdjustment>) => {
    onUpdateLayer(selectedLayer.id, (l) => ({
      ...l,
      colorAdjust: { ...(l.colorAdjust || DEFAULT_COLOR_ADJUST), ...patch },
    }));
  };

  const hasKeyframeNearPlayhead = (prop: AnimatableProperty) => {
    const list = selectedLayer.keyframes[prop] || [];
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
    { key: 'scale', label: t.scale, min: 10, max: 350, val: Math.round(currentTf.scale) },
    { key: 'rotation', label: t.rotation, min: -360, max: 360, val: Math.round(currentTf.rotation) },
    { key: 'opacity', label: t.opacity, min: 0, max: 100, val: Math.round(currentTf.opacity) },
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

  const colorSliders: {
    key: keyof ColorAdjustment;
    label: string;
    min: number;
    max: number;
    val: number;
  }[] = [
    { key: 'brightness', label: t.brightness, min: -50, max: 50, val: adj.brightness },
    { key: 'contrast', label: t.contrast, min: -50, max: 50, val: adj.contrast },
    { key: 'saturation', label: t.saturation, min: -100, max: 100, val: adj.saturation },
    { key: 'temperature', label: t.temperature, min: -50, max: 50, val: adj.temperature },
    { key: 'tint', label: t.tint, min: -50, max: 50, val: adj.tint },
    { key: 'fade', label: t.fade, min: 0, max: 100, val: adj.fade },
    { key: 'vignette', label: t.vignette, min: 0, max: 100, val: adj.vignette },
  ];

  return (
    <aside className="bg-[#151518] border-l border-white/[0.07] flex flex-col min-h-0 h-full">
      {/* Header + 4 CapCut Tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <input
            type="text"
            value={selectedLayer.name}
            onChange={(e) =>
              onUpdateLayer(selectedLayer.id, (l) => ({
                ...l,
                name: e.target.value,
              }))
            }
            className="bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none border-b border-transparent focus:border-[#00C2CB] pb-0.5 truncate flex-1"
          />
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
        {/* BASIC TAB: Transform + Keyframe Diamonds + Text/Shape/Overlay Properties */}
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
                      onChange={(e) =>
                        onUpdateTransformProp(
                          selectedLayer.id,
                          p.key,
                          Number(e.target.value)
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

        {/* COLOR TAB: Full CapCut Color Adjustment + LUT Presets */}
        {tab === 'color' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#00E5D1]">
                {t.colorAdjustTitle}
              </span>
              <button
                type="button"
                onClick={() => updateColorAdjust({ ...DEFAULT_COLOR_ADJUST })}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[11px] text-zinc-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t.resetColor}</span>
              </button>
            </div>

            <div className="space-y-3">
              {colorSliders.map((cs) => (
                <div key={cs.key} className="space-y-1">
                  <div className="flex justify-between text-xs text-zinc-300">
                    <span>{cs.label}</span>
                    <span className="font-mono-tabular text-[#00E5D1]">
                      {cs.val > 0 && cs.min < 0 ? `+${cs.val}` : cs.val}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={cs.min}
                    max={cs.max}
                    value={cs.val}
                    onChange={(e) =>
                      updateColorAdjust({ [cs.key]: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-white/[0.07] space-y-2">
              <label className="block text-xs font-semibold text-zinc-200">
                {t.colorFilterTitle}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_FILTERS.map((cf) => (
                  <button
                    key={cf.id}
                    type="button"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, (l) => ({
                        ...l,
                        colorFilter: cf.id,
                      }))
                    }
                    className={`px-2.5 py-1.5 rounded text-[11px] font-medium text-left transition-colors cursor-pointer ${
                      (selectedLayer.colorFilter || 'none') === cf.id
                        ? 'bg-[#00C2CB] text-[#091214] font-bold'
                        : 'bg-[#1C1C21] text-zinc-300 hover:bg-[#25252C]'
                    }`}
                  >
                    {cf.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ANIMATE TAB: CapCut In/Out + 1-Click Keyframes + Speed Graph */}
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
              <div className="text-[11px] font-medium text-zinc-400">
                {t.keyframePresetsTitle}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'zoomIn', label: 'Zoom In' },
                    { id: 'zoomOut', label: 'Zoom Out' },
                    { id: 'slideReveal', label: 'Slide Reveal' },
                    { id: 'spinPop', label: 'Spin Pop' },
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
                {(['x', 'y', 'scale', 'rotation', 'opacity'] as AnimatableProperty[]).map(
                  (prop) => {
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
                  }
                )}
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
