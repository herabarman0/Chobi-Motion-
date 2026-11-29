import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CopyCheck,
  Magnet,
  Play,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ClipTransition,
  Language,
  Project,
  TransitionType,
} from '../types/editor';
import { formatTimecode, TRANSLATIONS } from '../utils/i18n';
import {
  findConsecutiveVideoPairs,
  getTransitionWindow,
  TRANSITION_PRESETS,
  TransitionCategory,
} from '../utils/transitions';

interface TransitionManagerProps {
  lang: Language;
  project: Project;
  initialPairId?: string | null;
  canSplitVideoAtPlayhead: boolean;
  onClose: () => void;
  onSetTransition: (
    fromLayerId: string,
    toLayerId: string,
    type: TransitionType,
    durationMs: number
  ) => void;
  onApplyToAll: (type: TransitionType, durationMs: number) => void;
  onSnapPairTogether: (fromLayerId: string, toLayerId: string) => void;
  onPreviewTransition: (
    fromLayerId: string,
    toLayerId: string,
    durationMs: number
  ) => void;
  onSplitVideoAtPlayhead: () => void;
}

const TransitionGlyph: React.FC<{ type: TransitionType }> = ({ type }) => {
  if (type === 'none') {
    return (
      <svg viewBox="0 0 36 24" className="w-8 h-5">
        <rect x="2" y="3" width="14" height="18" rx="2" fill="#334155" />
        <rect x="20" y="3" width="14" height="18" rx="2" fill="#0f766e" />
        <line x1="18" y1="2" x2="18" y2="22" stroke="#94a3b8" strokeWidth="1.5" />
      </svg>
    );
  }
  if (type === 'crossFade') {
    return (
      <svg viewBox="0 0 36 24" className="w-8 h-5">
        <rect x="2" y="3" width="18" height="18" rx="2" fill="#38bdf8" fillOpacity="0.45" />
        <rect x="16" y="3" width="18" height="18" rx="2" fill="#00e5d1" fillOpacity="0.65" />
      </svg>
    );
  }
  if (type.startsWith('slide')) {
    const dir =
      type === 'slideLeft'
        ? '←'
        : type === 'slideRight'
          ? '→'
          : type === 'slideUp'
            ? '↑'
            : '↓';
    return (
      <svg viewBox="0 0 36 24" className="w-8 h-5">
        <rect x="2" y="3" width="14" height="18" rx="2" fill="#1e293b" stroke="#475569" />
        <rect x="20" y="3" width="14" height="18" rx="2" fill="#00c2cb" fillOpacity="0.75" />
        <text x="18" y="15" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">
          {dir}
        </text>
      </svg>
    );
  }
  if (type.startsWith('wipe')) {
    const xLine =
      type === 'wipeRight' ? 22 : type === 'wipeLeft' ? 14 : 18;
    const isVert = type === 'wipeUp' || type === 'wipeDown';
    return (
      <svg viewBox="0 0 36 24" className="w-8 h-5">
        <rect x="2" y="3" width="32" height="18" rx="2" fill="#1e293b" />
        {isVert ? (
          <rect
            x="2"
            y={type === 'wipeDown' ? 3 : 11}
            width="32"
            height="10"
            rx="1"
            fill="#00e5d1"
            fillOpacity="0.75"
          />
        ) : (
          <rect
            x={type === 'wipeRight' ? 2 : xLine}
            y="3"
            width="18"
            height="18"
            rx="1"
            fill="#00e5d1"
            fillOpacity="0.75"
          />
        )}
        {isVert ? (
          <line x1="2" y1="12" x2="34" y2="12" stroke="#ffffff" strokeWidth="1.8" />
        ) : (
          <line x1={xLine} y1="3" x2={xLine} y2="21" stroke="#ffffff" strokeWidth="1.8" />
        )}
      </svg>
    );
  }
  if (type === 'zoomIn') {
    return (
      <svg viewBox="0 0 36 24" className="w-8 h-5">
        <rect x="3" y="3" width="30" height="18" rx="2" fill="#1e293b" />
        <rect x="9" y="6" width="18" height="12" rx="1.5" fill="none" stroke="#00e5d1" strokeWidth="2" />
        <circle cx="18" cy="12" r="2.2" fill="#00e5d1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 24" className="w-8 h-5">
      <rect x="2" y="3" width="14" height="18" rx="2" fill="#334155" />
      <rect x="20" y="3" width="14" height="18" rx="2" fill="#00c2cb" fillOpacity="0.7" />
      <polygon points="18,2 21,11 16,13 19,22" fill="#fde047" />
    </svg>
  );
};

export const TransitionManager: React.FC<TransitionManagerProps> = ({
  lang,
  project,
  initialPairId,
  canSplitVideoAtPlayhead,
  onClose,
  onSetTransition,
  onApplyToAll,
  onSnapPairTogether,
  onPreviewTransition,
  onSplitVideoAtPlayhead,
}) => {
  const t = TRANSLATIONS[lang];
  const pairs = useMemo(
    () => findConsecutiveVideoPairs(project.layers),
    [project.layers]
  );

  const [selectedPairId, setSelectedPairId] = useState<string | null>(
    () => initialPairId || pairs[0]?.id || null
  );
  const [category, setCategory] = useState<'all' | TransitionCategory>('all');

  const activePair =
    pairs.find((p) => p.id === selectedPairId) || pairs[0] || null;

  const existingTr: ClipTransition | undefined = activePair
    ? (project.transitions || []).find(
        (tr) =>
          tr.fromLayerId === activePair.fromLayer.id &&
          tr.toLayerId === activePair.toLayer.id
      )
    : undefined;

  const activeType: TransitionType = existingTr?.type || 'none';
  const maxSafeDurMs = activePair
    ? Math.max(
        300,
        Math.min(
          2500,
          Math.floor(
            Math.min(
              activePair.fromLayer.durationMs,
              activePair.toLayer.durationMs
            ) * 0.85
          )
        )
      )
    : 2000;
  const activeDurationMs = Math.min(
    maxSafeDurMs,
    Math.max(200, existingTr?.durationMs || 650)
  );

  const filteredPresets =
    category === 'all'
      ? TRANSITION_PRESETS
      : TRANSITION_PRESETS.filter((p) => p.category === category);

  const activeWin =
    activePair && existingTr
      ? getTransitionWindow(activePair.fromLayer, activePair.toLayer, existingTr)
      : null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 lg:inset-auto lg:bottom-4 lg:left-1/2 lg:-translate-x-1/2 lg:w-[700px] bg-[#16161B]/95 backdrop-blur-md border-t lg:border border-white/[0.12] rounded-t-2xl lg:rounded-2xl shadow-2xl flex flex-col max-h-[60vh] lg:max-h-[540px] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#00C2CB]/15 text-[#00E5D1] flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-white truncate">
              {t.transitionsTitle}
            </h2>
            <p className="text-[10px] text-zinc-400 truncate hidden sm:block">
              {t.transitionsDesc}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 min-h-0">
        {!activePair ? (
          <div className="py-6 px-4 text-center space-y-3 bg-[#101013] rounded-xl border border-dashed border-white/[0.12]">
            <Sparkles className="w-6 h-6 text-[#00E5D1] mx-auto" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-zinc-100">
                {t.transitionNoPairs}
              </p>
              <p className="text-[11px] text-zinc-400">
                {t.transitionNoPairsHint}
              </p>
            </div>
            {canSplitVideoAtPlayhead && (
              <button
                type="button"
                onClick={onSplitVideoAtPlayhead}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#00C2CB] hover:bg-[#00D6DF] text-[#091214] text-xs font-bold cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>{t.transitionSplitNow}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Consecutive Video Junction Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-300">
                  {t.transitionJunction} ({pairs.length})
                </span>
                {activePair.gapMs > 80 && (
                  <button
                    type="button"
                    onClick={() =>
                      onSnapPairTogether(
                        activePair.fromLayer.id,
                        activePair.toLayer.id
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-semibold hover:bg-amber-500/30 cursor-pointer"
                  >
                    <Magnet className="w-3 h-3" />
                    <span>{t.transitionSnapClips}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {pairs.map((pair, idx) => {
                  const tr = (project.transitions || []).find(
                    (item) =>
                      item.fromLayerId === pair.fromLayer.id &&
                      item.toLayerId === pair.toLayer.id
                  );
                  const isSel = pair.id === activePair.id;
                  const meta = TRANSITION_PRESETS.find((m) => m.type === tr?.type);
                  return (
                    <button
                      key={pair.id}
                      type="button"
                      onClick={() => setSelectedPairId(pair.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-left shrink-0 transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#00C2CB]/15 border-[#00C2CB] text-white'
                          : 'bg-[#101013] border-white/[0.08] text-zinc-300 hover:border-white/[0.2]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                        <span className="text-[#00E5D1]">#{idx + 1}</span>
                        <span className="truncate max-w-[95px]">
                          {pair.fromLayer.name}
                        </span>
                        <span className="text-zinc-500">→</span>
                        <span className="truncate max-w-[95px]">
                          {pair.toLayer.name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5 text-[9px] text-zinc-400">
                        <span className="font-mono-tabular">
                          @ {formatTimecode(pair.cutTimeMs)}
                        </span>
                        <span
                          className={
                            meta ? 'text-[#00E5D1] font-semibold' : 'text-zinc-500'
                          }
                        >
                          {meta
                            ? lang === 'bn'
                              ? meta.labelBn
                              : meta.labelEn
                            : t.transitionNone}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1 bg-[#101013] p-1 rounded-lg">
              {(
                [
                  { id: 'all', label: lang === 'bn' ? 'সব' : 'All' },
                  { id: 'fade', label: lang === 'bn' ? 'ফেড' : 'Cross-Fade' },
                  { id: 'slide', label: lang === 'bn' ? 'স্লাইড' : 'Slide' },
                  { id: 'wipe', label: lang === 'bn' ? 'ওয়াইপ' : 'Wipe' },
                  { id: 'dynamic', label: lang === 'bn' ? 'ডাইনামিক' : 'Dynamic' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex-1 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-[#00C2CB] text-[#091214]'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Transition Presets Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() =>
                  onSetTransition(
                    activePair.fromLayer.id,
                    activePair.toLayer.id,
                    'none',
                    activeDurationMs
                  )
                }
                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                  activeType === 'none'
                    ? 'bg-white/[0.1] border-white/60 text-white'
                    : 'bg-[#101013] border-white/[0.07] text-zinc-400 hover:border-white/[0.2]'
                }`}
              >
                <TransitionGlyph type="none" />
                <span className="text-[10px] font-medium truncate max-w-full">
                  {t.transitionNone}
                </span>
              </button>

              {filteredPresets.map((preset) => {
                const isSelected = activeType === preset.type;
                return (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() =>
                      onSetTransition(
                        activePair.fromLayer.id,
                        activePair.toLayer.id,
                        preset.type,
                        activeDurationMs
                      )
                    }
                    className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#00C2CB]/20 border-[#00E5D1] text-white shadow-sm'
                        : 'bg-[#101013] border-white/[0.07] text-zinc-300 hover:border-white/[0.22]'
                    }`}
                  >
                    <TransitionGlyph type={preset.type} />
                    <span className="text-[10px] font-semibold truncate max-w-full">
                      {lang === 'bn' ? preset.labelBn : preset.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Smooth Duration Control */}
            <div className="bg-[#101013] border border-white/[0.07] rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-300">
                  {t.transitionDuration}
                </span>
                <div className="flex items-center gap-1.5">
                  {[300, 650, 1000, 1500]
                    .filter((d) => d <= maxSafeDurMs)
                    .map((d) => (
                      <button
                        key={d}
                        type="button"
                        disabled={activeType === 'none'}
                        onClick={() =>
                          onSetTransition(
                            activePair.fromLayer.id,
                            activePair.toLayer.id,
                            activeType,
                            d
                          )
                        }
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular cursor-pointer disabled:opacity-35 ${
                          Math.abs(activeDurationMs - d) < 40
                            ? 'bg-[#00C2CB] text-[#091214] font-bold'
                            : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]'
                        }`}
                      >
                        {(d / 1000).toFixed(1)}s
                      </button>
                    ))}
                  <span className="text-xs font-mono-tabular text-[#00E5D1] ml-1">
                    {(activeDurationMs / 1000).toFixed(2)}s
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={200}
                max={maxSafeDurMs}
                step={50}
                disabled={activeType === 'none'}
                value={activeDurationMs}
                onInput={(e) =>
                  onSetTransition(
                    activePair.fromLayer.id,
                    activePair.toLayer.id,
                    activeType,
                    Number((e.target as HTMLInputElement).value)
                  )
                }
                onChange={(e) =>
                  onSetTransition(
                    activePair.fromLayer.id,
                    activePair.toLayer.id,
                    activeType,
                    Number(e.target.value)
                  )
                }
                className="w-full studio-slider disabled:opacity-40"
              />
            </div>
          </>
        )}
      </div>

      {/* Footer Actions */}
      {activePair && (
        <div className="px-4 py-2.5 bg-[#121216] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={activeType === 'none' || !activeWin}
              onClick={() =>
                onPreviewTransition(
                  activePair.fromLayer.id,
                  activePair.toLayer.id,
                  activeDurationMs
                )
              }
              className="px-3 py-1.5 rounded-lg bg-[#00C2CB] hover:bg-[#00D6DF] disabled:opacity-35 text-[#091214] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:pointer-events-none"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{t.transitionPreview}</span>
            </button>

            {pairs.length > 1 && activeType !== 'none' && (
              <button
                type="button"
                onClick={() => onApplyToAll(activeType, activeDurationMs)}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <CopyCheck className="w-3.5 h-3.5 text-[#00E5D1]" />
                <span>{t.transitionApplyAll}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {activeType !== 'none' && (
              <button
                type="button"
                onClick={() =>
                  onSetTransition(
                    activePair.fromLayer.id,
                    activePair.toLayer.id,
                    'none',
                    activeDurationMs
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>{t.transitionRemove}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 text-[#00E5D1]" />
              <span>OK</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
