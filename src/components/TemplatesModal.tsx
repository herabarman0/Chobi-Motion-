import React, { useState } from 'react';
import { X, Play } from 'lucide-react';
import { STATUS_TEMPLATES, StatusTemplateMeta } from '../data/templates';
import { Language, Project } from '../types/editor';
import { TRANSLATIONS } from '../utils/i18n';

interface TemplatesModalProps {
  lang: Language;
  onClose: () => void;
  onLoadProject: (proj: Project) => void;
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  lang,
  onClose,
  onLoadProject,
}) => {
  const t = TRANSLATIONS[lang];
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleUse = async (tpl: StatusTemplateMeta) => {
    setLoadingId(tpl.id);
    try {
      const proj = await tpl.buildProject(lang);
      onLoadProject(proj);
      onClose();
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#141417] border border-white/[0.08] rounded-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-zinc-100">
              {t.templatesTitle}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">{t.templatesDesc}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STATUS_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-[#1C1C21] border border-white/[0.07] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[9/14] bg-[#0D0D0F] relative overflow-hidden">
                <img
                  src={tpl.previewImage}
                  alt={lang === 'bn' ? tpl.titleBn : tpl.titleEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <div className="text-[11px] font-mono-tabular text-[#00E5D1]">
                    {tpl.aspectRatio} · {tpl.durationSec}s
                  </div>
                  <h3 className="text-sm font-semibold text-white mt-0.5 leading-snug">
                    {lang === 'bn' ? tpl.titleBn : tpl.titleEn}
                  </h3>
                </div>
              </div>

              <div className="p-3 flex-1 flex flex-col justify-between gap-3">
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {lang === 'bn' ? tpl.subtitleBn : tpl.subtitleEn}
                </p>
                <button
                  type="button"
                  disabled={loadingId === tpl.id}
                  onClick={() => void handleUse(tpl)}
                  className="w-full py-2 px-3 rounded-lg bg-[#00C2CB] hover:bg-[#00D6DF] disabled:opacity-50 text-xs font-bold text-[#091214] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{t.useTemplate}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
