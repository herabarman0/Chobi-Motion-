import React, { useRef } from 'react';
import { Save, Upload, FileJson, Maximize2 } from 'lucide-react';
import {
  ASPECT_RATIOS,
  AspectRatioId,
  Language,
  Project,
} from '../types/editor';
import { formatDurationShort, TRANSLATIONS } from '../utils/i18n';

interface WorkspaceToolbarProps {
  lang: Language;
  onToggleLang: () => void;
  project: Project;
  onChangeTitle: (title: string) => void;
  onChangeRatio: (ratio: AspectRatioId) => void;
  onChangeDuration: (durationMs: number) => void;
  onFitDurationToClips: () => void;
  onSaveLocal: () => void;
  onExportJson: () => void;
  onImportJson: (proj: Project) => void;
  saveStatusText: string | null;
}

const DURATION_PRESETS_MS = [
  5000,
  8000,
  10000,
  15000,
  30000,
  60000,
  120000,
  180000,
  300000,
];

export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = ({
  lang,
  onToggleLang,
  project,
  onChangeTitle,
  onChangeRatio,
  onChangeDuration,
  onFitDurationToClips,
  onSaveLocal,
  onExportJson,
  onImportJson,
  saveStatusText,
}) => {
  const t = TRANSLATIONS[lang];
  const fileRef = useRef<HTMLInputElement>(null);
  const spec = ASPECT_RATIOS[project.aspectRatio];

  const handleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Project;
        if (parsed && Array.isArray(parsed.layers) && parsed.aspectRatio) {
          onImportJson(parsed);
        }
      } catch {
        // Invalid JSON ignored
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const hasExactPreset = DURATION_PRESETS_MS.includes(project.durationMs);
  const durationOptions = hasExactPreset
    ? DURATION_PRESETS_MS
    : [...DURATION_PRESETS_MS, project.durationMs].sort((a, b) => a - b);

  return (
    <div className="h-[40px] bg-[#18181C] border-b border-white/[0.06] px-3 lg:px-5 flex items-center justify-between gap-3 overflow-x-auto shrink-0">
      <div className="flex items-center gap-2.5 shrink-0">
        <input
          type="text"
          value={project.title}
          onChange={(e) => onChangeTitle(e.target.value)}
          className="bg-transparent text-xs font-medium text-zinc-200 focus:outline-none border-b border-transparent focus:border-[#00C2CB] w-32 sm:w-48 truncate"
        />

        {/* Aspect ratio segmented control */}
        <div className="flex items-center gap-0.5 bg-[#101012] p-0.5 rounded-md border border-white/[0.06]">
          {(Object.keys(ASPECT_RATIOS) as AspectRatioId[]).map((ratioId) => (
            <button
              key={ratioId}
              type="button"
              onClick={() => onChangeRatio(ratioId)}
              className={`px-2 py-0.5 text-[11px] font-mono-tabular font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                project.aspectRatio === ratioId
                  ? 'bg-[#00C2CB] text-[#091214] font-bold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {ratioId}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <span className="text-[11px] text-zinc-400 whitespace-nowrap hidden sm:inline">
            {t.duration}:
          </span>
          <select
            value={project.durationMs}
            onChange={(e) => onChangeDuration(Number(e.target.value))}
            aria-label={t.duration}
            className="bg-[#101012] border border-white/[0.08] rounded px-2 py-0.5 text-[11px] font-mono-tabular text-[#00E5D1] focus:outline-none focus:border-[#00C2CB] cursor-pointer"
          >
            {durationOptions.map((ms) => (
              <option key={ms} value={ms}>
                {formatDurationShort(ms)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onFitDurationToClips}
            title={t.fitToVideo}
            className="h-6 px-1.5 rounded bg-white/[0.06] hover:bg-[#00C2CB]/20 text-[10px] text-zinc-300 hover:text-[#00E5D1] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-2.5 h-2.5" />
            <span className="hidden md:inline">{t.fitToVideo}</span>
          </button>
        </div>

        <span className="hidden xl:inline text-[11px] font-mono-tabular text-zinc-500 whitespace-nowrap">
          {spec.width}×{spec.height} · {project.fps}fps
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onSaveLocal}
          className="h-7 px-2.5 rounded text-xs font-medium text-zinc-300 hover:bg-white/[0.07] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5 text-[#00D2CC]" />
          <span>{saveStatusText || t.saveProject}</span>
        </button>

        <button
          type="button"
          onClick={onExportJson}
          className="h-7 px-2 rounded text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.07] hidden sm:inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileJson className="w-3.5 h-3.5" />
          <span>{t.exportJson}</span>
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="h-7 px-2 rounded text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.07] hidden sm:inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{t.importJson}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleJsonUpload}
          className="hidden"
        />

        <button
          type="button"
          onClick={onToggleLang}
          className="h-7 px-2.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.langSwitch}
        </button>
      </div>
    </div>
  );
};
