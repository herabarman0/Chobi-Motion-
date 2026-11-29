import React, { useRef, useState } from 'react';
import { X, Download, Film, CheckCircle2 } from 'lucide-react';
import { Language, Project } from '../types/editor';
import { TRANSLATIONS } from '../utils/i18n';
import { renderAndExportVideo } from '../utils/videoExporter';

interface ExportModalProps {
  lang: Language;
  project: Project;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  lang,
  project,
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const [resolutionScale, setResolutionScale] = useState<1 | 0.67>(1);
  const [fps, setFps] = useState<30 | 60>(30);
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [frameInfo, setFrameInfo] = useState('');
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleStart = async () => {
    setIsRendering(true);
    setProgress(0);
    setErrorMsg(null);
    if (outputUrl) {
      URL.revokeObjectURL(outputUrl);
      setOutputUrl(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const blob = await renderAndExportVideo(project, {
        resolutionScale,
        fps,
        signal: controller.signal,
        onProgress: (pct, frame, total) => {
          setProgress(pct);
          setFrameInfo(`${frame} / ${total}`);
        },
      });
      const url = URL.createObjectURL(blob);
      setOutputUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      if (msg !== 'Export cancelled') {
        setErrorMsg(msg);
      }
    } finally {
      setIsRendering(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsRendering(false);
  };

  const handleClose = () => {
    if (isRendering) handleCancel();
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#141417] border border-white/[0.08] rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Film className="w-4 h-4 text-[#00E5D1]" />
            <h2 className="text-base font-bold text-zinc-100">
              {t.exportTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-zinc-400 leading-relaxed">
            {t.exportDesc}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1.5">
                {t.resolution}
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[#0D0D0F] p-1 rounded-lg">
                <button
                  type="button"
                  disabled={isRendering}
                  onClick={() => setResolutionScale(0.67)}
                  className={`py-1.5 rounded text-xs font-mono-tabular font-semibold cursor-pointer ${
                    resolutionScale === 0.67
                      ? 'bg-[#00C2CB] text-[#091214]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  720p
                </button>
                <button
                  type="button"
                  disabled={isRendering}
                  onClick={() => setResolutionScale(1)}
                  className={`py-1.5 rounded text-xs font-mono-tabular font-semibold cursor-pointer ${
                    resolutionScale === 1
                      ? 'bg-[#00C2CB] text-[#091214]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  1080p
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1.5">
                {t.fpsLabel}
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[#0D0D0F] p-1 rounded-lg">
                <button
                  type="button"
                  disabled={isRendering}
                  onClick={() => setFps(30)}
                  className={`py-1.5 rounded text-xs font-mono-tabular font-semibold cursor-pointer ${
                    fps === 30
                      ? 'bg-[#00C2CB] text-[#091214]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  30fps
                </button>
                <button
                  type="button"
                  disabled={isRendering}
                  onClick={() => setFps(60)}
                  className={`py-1.5 rounded text-xs font-mono-tabular font-semibold cursor-pointer ${
                    fps === 60
                      ? 'bg-[#00C2CB] text-[#091214]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  60fps
                </button>
              </div>
            </div>
          </div>

          {isRendering && (
            <div className="space-y-2 p-3.5 rounded-xl bg-[#0D0D0F] border border-white/[0.08]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-200 font-medium">
                  {t.renderingProgress}
                </span>
                <span className="font-mono-tabular text-[#00E5D1]">
                  {progress}% · {frameInfo}
                </span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  style={{ width: `${progress}%` }}
                  className="h-full bg-[#00C2CB] transition-all duration-150"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {outputUrl && !isRendering && (
            <div className="p-4 rounded-xl bg-[#00C2CB]/10 border border-[#00C2CB]/35 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#00E5D1]">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.downloadReady}</span>
              </div>
              <video
                src={outputUrl}
                controls
                className="w-full max-h-52 rounded-lg bg-black"
              />
              <a
                href={outputUrl}
                download={`${project.title.replace(/\s+/g, '_')}.webm`}
                className="w-full py-2.5 px-4 rounded-lg bg-[#00C2CB] hover:bg-[#00D6DF] text-[#091214] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadFile}</span>
              </a>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            {isRendering ? (
              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-2.5 px-4 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 text-xs font-semibold cursor-pointer"
              >
                {t.cancelRender}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStart()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#00C2CB] hover:bg-[#00D6DF] text-[#091214] text-xs font-semibold cursor-pointer"
              >
                {t.startExport}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
