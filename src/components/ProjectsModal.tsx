import React from 'react';
import { X, FolderOpen, Plus, Trash2, Save } from 'lucide-react';
import { Language, Project } from '../types/editor';
import { TRANSLATIONS } from '../utils/i18n';

interface ProjectsModalProps {
  lang: Language;
  savedProjects: Project[];
  onClose: () => void;
  onNewBlank: () => void;
  onSaveCurrent: () => void;
  onOpenProject: (proj: Project) => void;
  onDeleteProject: (id: string) => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  lang,
  savedProjects,
  onClose,
  onNewBlank,
  onSaveCurrent,
  onOpenProject,
  onDeleteProject,
}) => {
  const t = TRANSLATIONS[lang];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#141417] border border-white/[0.08] rounded-xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-zinc-100">
            {t.projectsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onNewBlank();
                onClose();
              }}
              className="py-2.5 px-3 rounded-lg bg-[#1C1C21] hover:bg-[#25252C] border border-white/[0.08] text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#00E5D1]" />
              <span>{t.newBlankProject}</span>
            </button>

            <button
              type="button"
              onClick={onSaveCurrent}
              className="py-2.5 px-3 rounded-lg bg-[#00C2CB] hover:bg-[#00D6DF] text-xs font-bold text-[#091214] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{t.saveCurrentNow}</span>
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/[0.07]">
            {savedProjects.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-8">
                {t.noSavedProjects}
              </p>
            ) : (
              savedProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg bg-[#1C1C21] border border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {proj.title}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-zinc-400 mt-0.5">
                      {proj.aspectRatio} · {(proj.durationMs / 1000).toFixed(1)}s ·{' '}
                      {proj.layers.length} layers
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProject(proj);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-md bg-[#00C2CB]/15 hover:bg-[#00C2CB]/30 text-[#00E5D1] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{t.openProject}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
