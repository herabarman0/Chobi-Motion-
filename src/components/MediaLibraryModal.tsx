import React, { useRef, useState } from 'react';
import { X, Upload, Music, Plus, Zap, Volume2 } from 'lucide-react';
import { BUILTIN_BACKDROPS } from '../data/templates';
import { Language, MusicPresetId, SfxPresetId } from '../types/editor';
import {
  previewSfxOnce,
  SYNTH_AUDIO_PRESETS,
  SYNTH_SFX_PRESETS,
} from '../utils/audioSynth';
import { TRANSLATIONS } from '../utils/i18n';

interface MediaLibraryModalProps {
  lang: Language;
  initialTab?: 'sfx' | 'music' | 'backdrops';
  onClose: () => void;
  onAddBackdropImage: (src: string, name: string) => void;
  onAddSynthAudio: (presetId: MusicPresetId) => void;
  onAddSfx: (sfxId: SfxPresetId) => void;
  onUploadFiles: (files: FileList) => void;
}

export const MediaLibraryModal: React.FC<MediaLibraryModalProps> = ({
  lang,
  initialTab = 'sfx',
  onClose,
  onAddBackdropImage,
  onAddSynthAudio,
  onAddSfx,
  onUploadFiles,
}) => {
  const t = TRANSLATIONS[lang];
  const uploadRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'sfx' | 'music' | 'backdrops'>(initialTab);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#141417] border border-white/[0.08] rounded-xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-zinc-100">{t.mediaTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-white/[0.06] flex items-center gap-2">
          {(
            [
              { id: 'sfx', label: t.builtinSfx },
              { id: 'music', label: t.builtinAudio },
              { id: 'backdrops', label: t.builtinBackdrops },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#00C2CB] text-[#091214]'
                  : 'bg-[#1C1C21] text-zinc-300 hover:bg-[#24242B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {tab === 'sfx' && (
            <div className="space-y-2.5">
              {SYNTH_SFX_PRESETS.map((sfx) => (
                <div
                  key={sfx.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1C1C21] border border-white/[0.06]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Zap className="w-4 h-4 text-[#00E5D1] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 truncate">
                        {lang === 'bn' ? sfx.nameBn : sfx.nameEn}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-zinc-400">
                        {(sfx.durationMs / 1000).toFixed(2)}s
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void previewSfxOnce(sfx.id)}
                      className="px-2.5 py-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{t.previewAudio}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onAddSfx(sfx.id);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-md bg-[#00C2CB] hover:bg-[#00D6DF] text-xs font-bold text-[#091214] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t.useAsAudio}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'music' && (
            <div className="space-y-2.5">
              {SYNTH_AUDIO_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1C1C21] border border-white/[0.06]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Music className="w-4 h-4 text-[#00E5D1] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 truncate">
                        {lang === 'bn' ? preset.nameBn : preset.nameEn}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-zinc-400">
                        {preset.bpm} BPM · {preset.durationMs / 1000}s
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onAddSynthAudio(preset.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-md bg-[#00C2CB] hover:bg-[#00D6DF] text-xs font-bold text-[#091214] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.useAsAudio}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'backdrops' && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="w-full py-5 px-4 rounded-xl border border-dashed border-[#00C2CB]/45 bg-[#00C2CB]/[0.05] hover:bg-[#00C2CB]/[0.1] flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Upload className="w-5 h-5 text-[#00E5D1]" />
                <span className="text-xs font-medium text-zinc-200">
                  {t.uploadFiles}
                </span>
              </button>
              <input
                ref={uploadRef}
                type="file"
                accept="image/*,video/*,audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) {
                    onUploadFiles(e.target.files);
                    onClose();
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {BUILTIN_BACKDROPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onAddBackdropImage(item.src, item.name);
                      onClose();
                    }}
                    className="group text-left bg-[#1C1C21] border border-white/[0.07] hover:border-[#00E5D1]/60 rounded-lg overflow-hidden transition-colors cursor-pointer"
                  >
                    <div className="aspect-[3/4] bg-[#0D0D0F] overflow-hidden">
                      <img
                        src={item.src}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-2 text-[11px] text-zinc-300 truncate">
                      {item.name}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
