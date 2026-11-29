import React, { useRef, useState } from 'react';
import {
  FolderOpen,
  Music,
  Type,
  Sparkles,
  Palette,
  Sticker,
  Layers,
  Upload,
  Plus,
  Volume2,
  Zap,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { BUILTIN_BACKDROPS } from '../data/templates';
import {
  ColorFilterPreset,
  EffectType,
  Language,
  Layer,
  MusicPresetId,
  OverlayKind,
  SfxPresetId,
  ShapeKind,
} from '../types/editor';
import {
  previewSfxOnce,
  SYNTH_AUDIO_PRESETS,
  SYNTH_SFX_PRESETS,
} from '../utils/audioSynth';
import { TRANSLATIONS } from '../utils/i18n';

export type CapCutRailTab =
  | 'media'
  | 'audio'
  | 'text'
  | 'effects'
  | 'filters'
  | 'overlays'
  | 'layers';

interface CapCutLeftPanelProps {
  lang: Language;
  layers: Layer[];
  selectedLayerId: string | null;
  onSelectLayer: (id: string) => void;
  onAddUploadMedia: (files: FileList) => void;
  onAddBackdropImage: (src: string, name: string) => void;
  onAddSynthAudio: (presetId: MusicPresetId) => void;
  onAddSfx: (sfxId: SfxPresetId) => void;
  onAddTextWithStyle: (
    style: 'clean' | 'neon' | 'cinema' | 'gold' | 'impact' | 'glass'
  ) => void;
  onAddShape: (kind: ShapeKind) => void;
  onAddOverlay: (kind: OverlayKind) => void;
  onApplyEffectToSelected: (effectType: EffectType) => void;
  onApplyFilterToSelected: (filter: ColorFilterPreset) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
}

const EFFECT_CARDS: {
  type: EffectType;
  labelBn: string;
  labelEn: string;
  gradient: string;
}[] = [
  { type: 'flash', labelBn: 'বিট ফ্ল্যাশ', labelEn: 'Beat Flash', gradient: 'from-zinc-200/30 to-zinc-700/40' },
  { type: 'shake', labelBn: 'ক্যামেরা শেক', labelEn: 'Camera Shake', gradient: 'from-cyan-500/30 to-blue-900/50' },
  { type: 'glitch', labelBn: 'সাইবার গ্লিচ', labelEn: 'Cyber Glitch', gradient: 'from-rose-500/35 to-cyan-500/35' },
  { type: 'zoomBlur', labelBn: 'জুম ব্লার', labelEn: 'Velocity Zoom', gradient: 'from-amber-500/30 to-stone-800/60' },
  { type: 'rgbSplit', labelBn: 'RGB স্প্লিট', labelEn: 'Chromatic Split', gradient: 'from-fuchsia-500/30 to-teal-500/30' },
  { type: 'pulse', labelBn: 'বিট পালস', labelEn: 'Beat Pulse', gradient: 'from-emerald-500/30 to-teal-900/50' },
  { type: 'vhs', labelBn: 'রেট্রো VHS', labelEn: 'Retro VHS', gradient: 'from-orange-500/30 to-amber-900/50' },
  { type: 'cinemaBars', labelBn: 'সিনেমা বার', labelEn: 'Cinema Bars', gradient: 'from-zinc-900 to-zinc-700' },
  { type: 'glow', labelBn: 'নিয়ন গ্লো', labelEn: 'Neon Glow', gradient: 'from-teal-400/35 to-indigo-900/50' },
  { type: 'blur', labelBn: 'ড্রিম ব্লার', labelEn: 'Dream Blur', gradient: 'from-sky-400/30 to-slate-800/60' },
  { type: 'mirror', labelBn: 'মিরর স্প্লিট', labelEn: 'Mirror Split', gradient: 'from-indigo-500/30 to-cyan-900/50' },
  { type: 'vignettePulse', labelBn: 'ভিনিয়েট পালস', labelEn: 'Heartbeat Vignette', gradient: 'from-stone-800 to-black' },
  { type: 'swing', labelBn: 'সুইং মোশন', labelEn: 'Pendulum Swing', gradient: 'from-teal-500/25 to-slate-900' },
];

const FILTER_CARDS: {
  id: ColorFilterPreset;
  label: string;
  swatch: string;
}[] = [
  { id: 'none', label: 'Original', swatch: 'from-zinc-500 to-zinc-700' },
  { id: 'tealOrange', label: 'Teal & Orange', swatch: 'from-cyan-500 to-amber-500' },
  { id: 'warmSunset', label: 'Warm Sunset', swatch: 'from-amber-400 to-rose-500' },
  { id: 'goldenFilm', label: 'Golden Film', swatch: 'from-yellow-500 to-stone-700' },
  { id: 'emeraldNight', label: 'Emerald Night', swatch: 'from-emerald-500 to-slate-900' },
  { id: 'cyberCool', label: 'Cyber Cool', swatch: 'from-sky-400 to-indigo-600' },
  { id: 'roseVintage', label: 'Rose Vintage', swatch: 'from-rose-400 to-stone-700' },
  { id: 'vividPop', label: 'Vivid Pop', swatch: 'from-teal-400 to-orange-500' },
  { id: 'noir', label: 'Moody Noir', swatch: 'from-zinc-300 to-zinc-950' },
];

export const CapCutLeftPanel: React.FC<CapCutLeftPanelProps> = ({
  lang,
  layers,
  selectedLayerId,
  onSelectLayer,
  onAddUploadMedia,
  onAddBackdropImage,
  onAddSynthAudio,
  onAddSfx,
  onAddTextWithStyle,
  onAddShape,
  onAddOverlay,
  onApplyEffectToSelected,
  onApplyFilterToSelected,
  onToggleVisible,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayer,
}) => {
  const t = TRANSLATIONS[lang];
  const [rail, setRail] = useState<CapCutRailTab>('media');
  const [audioSub, setAudioSub] = useState<'music' | 'sfx'>('music');
  const uploadRef = useRef<HTMLInputElement>(null);

  const railItems: { id: CapCutRailTab; label: string; Icon: React.ElementType }[] = [
    { id: 'media', label: t.railMedia, Icon: FolderOpen },
    { id: 'audio', label: t.railAudio, Icon: Music },
    { id: 'text', label: t.railText, Icon: Type },
    { id: 'effects', label: t.railEffects, Icon: Sparkles },
    { id: 'filters', label: t.railFilters, Icon: Palette },
    { id: 'overlays', label: t.railStickers, Icon: Sticker },
    { id: 'layers', label: t.railLayers, Icon: Layers },
  ];

  const displayLayers = [...layers].reverse();

  return (
    <aside className="bg-[#151518] border-r border-white/[0.07] flex min-h-0 h-full overflow-hidden">
      {/* CapCut Far-Left Vertical Icon Rail */}
      <div className="w-[62px] bg-[#121215] border-r border-white/[0.06] py-2 flex flex-col items-center gap-1 shrink-0 overflow-y-auto">
        {railItems.map(({ id, label, Icon }) => {
          const active = rail === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRail(id)}
              className={`w-[52px] py-2 px-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#00C2CB]/15 text-[#00E5D1]'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-tight truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Resource Drawer Content */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">
        <div className="h-9 px-3 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <span className="text-xs font-semibold text-zinc-200">
            {railItems.find((r) => r.id === rail)?.label}
          </span>
          {rail === 'layers' && (
            <span className="text-[11px] font-mono-tabular text-zinc-500">
              {layers.length}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
          {/* MEDIA */}
          {rail === 'media' && (
            <>
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="w-full py-4 px-3 rounded-xl border border-dashed border-[#00C2CB]/40 bg-[#00C2CB]/[0.06] hover:bg-[#00C2CB]/[0.12] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#00E5D1]" />
                <span className="text-[11px] font-medium text-zinc-200 text-center">
                  {t.uploadFiles}
                </span>
              </button>
              <input
                ref={uploadRef}
                type="file"
                accept="image/*,video/*,audio/*"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) onAddUploadMedia(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div className="text-[11px] font-medium text-zinc-400 pt-1">
                {t.builtinBackdrops}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {BUILTIN_BACKDROPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onAddBackdropImage(item.src, item.name)}
                    className="group text-left bg-[#1C1C21] border border-white/[0.06] hover:border-[#00C2CB]/60 rounded-lg overflow-hidden transition-colors cursor-pointer relative"
                  >
                    <div className="aspect-[3/4] bg-black overflow-hidden">
                      <img
                        src={item.src}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-1.5 text-[10px] text-zinc-300 truncate">
                      {item.name}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* AUDIO & SFX */}
          {rail === 'audio' && (
            <>
              <div className="grid grid-cols-2 gap-1 bg-[#101012] p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setAudioSub('music')}
                  className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                    audioSub === 'music'
                      ? 'bg-[#00C2CB] text-[#091214] font-bold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.builtinAudio}
                </button>
                <button
                  type="button"
                  onClick={() => setAudioSub('sfx')}
                  className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                    audioSub === 'sfx'
                      ? 'bg-[#00C2CB] text-[#091214] font-bold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  SFX
                </button>
              </div>

              {audioSub === 'music' ? (
                <div className="space-y-2">
                  {SYNTH_AUDIO_PRESETS.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-lg bg-[#1C1C21] border border-white/[0.06] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-zinc-100 truncate">
                          {lang === 'bn' ? p.nameBn : p.nameEn}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-zinc-400">
                          {p.bpm} BPM
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddSynthAudio(p.id)}
                        className="p-1.5 rounded bg-[#00C2CB] hover:bg-[#00D6DF] text-[#091214] shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {SYNTH_SFX_PRESETS.map((sfx) => (
                    <div
                      key={sfx.id}
                      className="p-2.5 rounded-lg bg-[#1C1C21] border border-white/[0.06] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-zinc-100 truncate">
                            {lang === 'bn' ? sfx.nameBn : sfx.nameEn}
                          </div>
                          <div className="text-[10px] font-mono-tabular text-zinc-400">
                            {(sfx.durationMs / 1000).toFixed(2)}s
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void previewSfxOnce(sfx.id)}
                          className="p-1.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-zinc-200 cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddSfx(sfx.id)}
                          className="p-1.5 rounded bg-[#00C2CB] hover:bg-[#00D6DF] text-[#091214] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* TEXT TEMPLATES */}
          {rail === 'text' && (
            <div className="space-y-2">
              {(
                [
                  { id: 'clean', title: 'Clean Lyric', preview: 'আলো ছায়া', style: 'text-white font-semibold' },
                  { id: 'neon', title: 'Neon Cyan', preview: 'রাতের শহর', style: 'text-[#00E5D1] font-bold drop-shadow-[0_0_8px_rgba(0,229,209,0.7)]' },
                  { id: 'cinema', title: 'Cinema Sub', preview: 'সিনেমা লাইন', style: 'text-amber-200 bg-black/70 px-2 py-0.5 rounded' },
                  { id: 'gold', title: 'Gold Serif', preview: 'Golden Hour', style: 'text-amber-200 font-serif italic font-semibold' },
                  { id: 'impact', title: 'Bold Impact', preview: 'VELOCITY', style: 'text-white font-bold tracking-wider uppercase' },
                  { id: 'glass', title: 'Glass Card', preview: 'মনের কথা', style: 'text-zinc-100 bg-slate-800/80 px-2.5 py-1 rounded-md' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onAddTextWithStyle(item.id)}
                  className="w-full p-3 rounded-lg bg-[#1C1C21] hover:bg-[#232329] border border-white/[0.06] hover:border-[#00C2CB]/50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="text-left min-w-0">
                    <div className={`text-sm truncate ${item.style}`}>
                      {item.preview}
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-1">
                      {item.title}
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-[#00E5D1] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* VIDEO EFFECTS GRID */}
          {rail === 'effects' && (
            <div className="grid grid-cols-2 gap-2">
              {EFFECT_CARDS.map((ef) => (
                <button
                  key={ef.type}
                  type="button"
                  onClick={() => onApplyEffectToSelected(ef.type)}
                  className="group text-left rounded-lg bg-[#1C1C21] border border-white/[0.06] hover:border-[#00C2CB]/60 overflow-hidden transition-colors cursor-pointer"
                >
                  <div
                    className={`h-14 bg-gradient-to-br ${ef.gradient} flex items-center justify-center relative`}
                  >
                    <Sparkles className="w-4 h-4 text-white/80 group-hover:scale-110 transition-transform" />
                  </div>
                  <div className="p-2 text-[11px] font-medium text-zinc-200 truncate">
                    {lang === 'bn' ? ef.labelBn : ef.labelEn}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* COLOR FILTERS / LUTS */}
          {rail === 'filters' && (
            <div className="grid grid-cols-2 gap-2">
              {FILTER_CARDS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onApplyFilterToSelected(f.id)}
                  className="group text-left rounded-lg bg-[#1C1C21] border border-white/[0.06] hover:border-[#00C2CB]/60 overflow-hidden transition-colors cursor-pointer"
                >
                  <div className={`h-12 bg-gradient-to-br ${f.swatch}`} />
                  <div className="p-2 text-[11px] font-medium text-zinc-200 truncate">
                    {f.label}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* STICKERS / SHAPES / OVERLAYS */}
          {rail === 'overlays' && (
            <div className="space-y-3">
              <div className="text-[11px] font-medium text-zinc-400">
                {t.addOverlay}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'bokeh', label: 'Bokeh Glow' },
                    { id: 'rain', label: 'Rain Streaks' },
                    { id: 'snow', label: 'Snowfall' },
                    { id: 'stars', label: 'Starlight' },
                    { id: 'vignette', label: 'Vignette' },
                    { id: 'grain', label: 'Film Grain' },
                  ] as const
                ).map((ov) => (
                  <button
                    key={ov.id}
                    type="button"
                    onClick={() => onAddOverlay(ov.id)}
                    className="py-2 px-2.5 rounded-lg bg-[#1C1C21] hover:bg-[#24242B] border border-white/[0.06] text-[11px] text-zinc-200 text-left cursor-pointer"
                  >
                    {ov.label}
                  </button>
                ))}
              </div>

              <div className="text-[11px] font-medium text-zinc-400 pt-1">
                {t.addShape}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'rect', label: 'Card Frame' },
                    { id: 'circle', label: 'Circle' },
                    { id: 'ring', label: 'Ring Accent' },
                    { id: 'star', label: 'Star' },
                    { id: 'heart', label: 'Heart' },
                  ] as const
                ).map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => onAddShape(sh.id)}
                    className="py-2 px-2.5 rounded-lg bg-[#1C1C21] hover:bg-[#24242B] border border-white/[0.06] text-[11px] text-zinc-200 text-left cursor-pointer"
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* LAYER STACK */}
          {rail === 'layers' && (
            <div className="space-y-1.5">
              {displayLayers.length === 0 ? (
                <div className="py-10 px-2 text-center">
                  <p className="text-xs font-medium text-zinc-400">
                    {t.noLayers}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    {t.addFirstHint}
                  </p>
                </div>
              ) : (
                displayLayers.map((layer) => {
                  const isSelected = layer.id === selectedLayerId;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => onSelectLayer(layer.id)}
                      className={`rounded-lg px-2.5 py-2 border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#00C2CB]/12 border-[#00C2CB]/50'
                          : 'bg-[#1C1C21] border-transparent hover:border-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-medium text-zinc-200 truncate">
                          {layer.name}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleVisible(layer.id);
                            }}
                            className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                          >
                            {layer.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleLock(layer.id);
                            }}
                            className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                          >
                            {layer.locked ? (
                              <Lock className="w-3.5 h-3.5 text-amber-400" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="mt-2 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                          <span className="text-[10px] font-mono-tabular text-zinc-400">
                            {(layer.startTimeMs / 1000).toFixed(1)}s –{' '}
                            {((layer.startTimeMs + layer.durationMs) / 1000).toFixed(
                              1
                            )}
                            s
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveLayer(layer.id, 'up');
                              }}
                              className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveLayer(layer.id, 'down');
                              }}
                              className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDuplicateLayer(layer.id);
                              }}
                              className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteLayer(layer.id);
                              }}
                              className="p-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
