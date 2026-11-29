import { ASPECT_RATIOS, Project } from '../types/editor';
import { decodeAudioSrcToBuffer } from './audioSynth';
import { renderProjectFrame, syncVideoElements } from './canvasRenderer';

export interface ExportOptions {
  resolutionScale: 1 | 0.67; // 1 = 1080p, 0.67 = 720p
  fps: 30 | 60;
  onProgress: (percent: number, frame: number, totalFrames: number) => void;
  signal: AbortSignal;
}

export function exportCurrentFramePng(project: Project, timeMs: number) {
  const spec = ASPECT_RATIOS[project.aspectRatio];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  renderProjectFrame(ctx, project, timeMs, { showGizmo: false });

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/\s+/g, '_')}_frame.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}

export async function renderAndExportVideo(
  project: Project,
  options: ExportOptions
): Promise<Blob> {
  const spec = ASPECT_RATIOS[project.aspectRatio];
  const width = Math.round(spec.width * options.resolutionScale);
  const height = Math.round(spec.height * options.resolutionScale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const canvasStream = canvas.captureStream(options.fps);
  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const scheduledNodes: {
    src: AudioBufferSourceNode;
    gain: GainNode;
    startOffset: number;
    mediaOffsetSec: number;
    dur: number;
    targetVol: number;
    fadeInSec: number;
    fadeOutSec: number;
  }[] = [];

  for (const track of project.audioTracks) {
    const buffer = await decodeAudioSrcToBuffer(track, audioCtx);
    if (!buffer) continue;
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!track.synthPreset;
    const gain = audioCtx.createGain();
    const targetVol = Math.max(0.0001, Math.min(1, track.volume / 100));
    src.connect(gain);
    gain.connect(dest);
    scheduledNodes.push({
      src,
      gain,
      startOffset: track.startTimeMs / 1000,
      mediaOffsetSec: Math.max(
        0,
        ((track.mediaOffsetMs || 0) / 1000) % Math.max(0.1, buffer.duration)
      ),
      dur: track.durationMs / 1000,
      targetVol,
      fadeInSec: (track.fadeInMs || 0) / 1000,
      fadeOutSec: (track.fadeOutMs || 0) / 1000,
    });
  }

  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...(scheduledNodes.length > 0 ? dest.stream.getAudioTracks() : []),
  ]);

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  const mimeType =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: options.resolutionScale === 1 ? 8_000_000 : 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const totalFrames = Math.max(
    1,
    Math.ceil((project.durationMs / 1000) * options.fps)
  );
  const frameIntervalMs = 1000 / options.fps;

  return new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => {
      reject(new Error('MediaRecorder encoding failed'));
    };

    recorder.onstop = () => {
      scheduledNodes.forEach((n) => {
        try {
          n.src.stop();
        } catch {
          // ignore
        }
      });
      void audioCtx.close();
      if (options.signal.aborted) {
        reject(new Error('Export cancelled'));
        return;
      }
      resolve(new Blob(chunks, { type: mimeType }));
    };

    recorder.start(100);
    const now = audioCtx.currentTime;
    scheduledNodes.forEach((n) => {
      const startT = now + n.startOffset;
      if (n.fadeInSec > 0.02) {
        n.gain.gain.setValueAtTime(0.001, startT);
        n.gain.gain.linearRampToValueAtTime(
          n.targetVol,
          startT + Math.min(n.dur * 0.45, n.fadeInSec)
        );
      } else {
        n.gain.gain.setValueAtTime(n.targetVol, startT);
      }
      if (n.fadeOutSec > 0.02) {
        const outStart = Math.max(startT, startT + n.dur - n.fadeOutSec);
        n.gain.gain.setValueAtTime(n.targetVol, outStart);
        n.gain.gain.linearRampToValueAtTime(0.0001, startT + n.dur);
      }
      n.src.start(startT, n.mediaOffsetSec, n.dur);
    });

    const startWall = performance.now();
    let frameIndex = 0;

    const tick = () => {
      if (options.signal.aborted) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }

      const elapsedMs = performance.now() - startWall;
      const targetTimeMs = Math.min(project.durationMs, elapsedMs);

      syncVideoElements(project, targetTimeMs, true);

      ctx.save();
      ctx.scale(options.resolutionScale, options.resolutionScale);
      renderProjectFrame(ctx, project, targetTimeMs, {
        showGizmo: false,
        isExport: true,
      });
      ctx.restore();

      frameIndex = Math.min(
        totalFrames,
        Math.floor(targetTimeMs / frameIntervalMs)
      );
      options.onProgress(
        Math.min(99, Math.round((targetTimeMs / project.durationMs) * 100)),
        frameIndex,
        totalFrames
      );

      if (targetTimeMs >= project.durationMs) {
        options.onProgress(100, totalFrames, totalFrames);
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });
}
