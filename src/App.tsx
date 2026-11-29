import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Layers,
  Sliders,
  Film,
  FolderOpen,
  SunMedium,
} from 'lucide-react';
import { CanvasStage } from './components/CanvasStage';
import { CapCutLeftPanel, CapCutRailTab } from './components/CapCutLeftPanel';
import { ExportModal } from './components/ExportModal';
import { ActiveModal, HeaderBar } from './components/HeaderBar';
import { MediaLibraryModal } from './components/MediaLibraryModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProjectsModal } from './components/ProjectsModal';
import {
  InspectorTab,
  KeyframePresetId,
  RightInspector,
} from './components/RightInspector';
import { TemplatesModal } from './components/TemplatesModal';
import { TimelinePanel } from './components/TimelinePanel';
import { TransitionManager } from './components/TransitionManager';
import { WorkspaceToolbar } from './components/WorkspaceToolbar';
import { STATUS_TEMPLATES } from './data/templates';
import {
  ASPECT_RATIOS,
  AnimatableProperty,
  AspectRatioId,
  AudioTrack,
  ColorAdjustment,
  ColorFilterPreset,
  CubicBezierCurve,
  EffectType,
  ImageLayer,
  Keyframe,
  Language,
  Layer,
  LayerEffect,
  MusicPresetId,
  OverlayKind,
  OverlayLayer,
  Project,
  SfxPresetId,
  ShapeKind,
  ShapeLayer,
  TextLayer,
  TransitionType,
  VideoLayer,
} from './types/editor';
import { getTransitionWindow } from './utils/transitions';
import {
  AudioPlaybackController,
  createSfxAudioTrack,
  createSynthAudioTrack,
  decodePhoneAudioFile,
} from './utils/audioSynth';
import { EASING_PRESETS } from './utils/easing';
import { TRANSLATIONS } from './utils/i18n';
import { exportCurrentFramePng } from './utils/videoExporter';

const STORAGE_KEY = 'chobimotion_saved_projects_v1';

function createBlankProject(lang: Language): Project {
  return {
    id: `proj-${Date.now()}`,
    title: lang === 'bn' ? 'নতুন স্ট্যাটাস প্রজেক্ট' : 'Untitled Status Project',
    aspectRatio: '9:16',
    fps: 30,
    durationMs: 8000,
    updatedAt: Date.now(),
    background: {
      mode: 'gradient',
      color1: '#0b0e14',
      color2: '#181c26',
      angleDeg: 165,
    },
    layers: [],
    audioTracks: [],
  };
}

function isAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return /\.(mp3|m4a|wav|aac|ogg|flac|opus|wma)$/i.test(file.name);
}

function isVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  return /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(file.name);
}

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
}

function readVideoDurationMs(url: string): Promise<number> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    let settled = false;
    const done = (ms: number) => {
      if (settled) return;
      settled = true;
      vid.src = '';
      resolve(ms);
    };
    const timer = window.setTimeout(() => done(15000), 4000);
    vid.preload = 'metadata';
    vid.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(vid.duration) && vid.duration > 0
        ? Math.round(vid.duration * 1000)
        : 15000;
      done(Math.max(1000, Math.min(1800000, dur)));
    };
    vid.onerror = () => {
      window.clearTimeout(timer);
      done(15000);
    };
    vid.src = url;
  });
}

export default function App() {
  const [lang, setLang] = useState<Language>('bn');
  const [project, setProject] = useState<Project>(() => createBlankProject('bn'));
  const [historyPast, setHistoryPast] = useState<Project[]>([]);
  const [historyFuture, setHistoryFuture] = useState<Project[]>([]);

  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [snapEnabled, setSnapEnabled] = useState(true);
  const [beatGridEnabled, setBeatGridEnabled] = useState(true);
  const [autoKeyframe, setAutoKeyframe] = useState(false);
  const [loopSelectedClip, setLoopSelectedClip] = useState(false);
  const [compareOriginal, setCompareOriginal] = useState(false);

  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [mobilePane, setMobilePane] = useState<'timeline' | 'media' | 'edit'>(
    'timeline'
  );
  const [leftRail, setLeftRail] = useState<CapCutRailTab>('media');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('basic');

  const [savedProjects, setSavedProjects] = useState<Project[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Project[]) : [];
    } catch {
      return [];
    }
  });
  const [saveStatusText, setSaveStatusText] = useState<string | null>(null);
  const [transitionPairId, setTransitionPairId] = useState<string | null>(null);

  const audioCtrlRef = useRef<AudioPlaybackController | null>(null);
  const playheadRef = useRef(playheadMs);
  playheadRef.current = playheadMs;

  useEffect(() => {
    let active = true;
    STATUS_TEMPLATES[0].buildProject('bn').then((tplProject) => {
      if (!active) return;
      setProject(tplProject);
      setSelectedLayerId(tplProject.layers[0]?.id || null);
    });
    return () => {
      active = false;
    };
  }, []);

  const commitProject = useCallback(
    (updater: (prev: Project) => Project, recordHistory = true) => {
      setProject((prev) => {
        const next = updater(prev);
        if (recordHistory) {
          setHistoryPast((past) => [...past.slice(-24), prev]);
          setHistoryFuture([]);
        }
        return { ...next, updatedAt: Date.now() };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((fut) => [project, ...fut.slice(0, 24)]);
      setProject(previous);
      return past.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setHistoryPast((past) => [...past.slice(-24), project]);
      setProject(next);
      return fut.slice(1);
    });
  }, [project]);

  const selectedLayer =
    project.layers.find((l) => l.id === selectedLayerId) || null;

  useEffect(() => {
    if (!audioCtrlRef.current) {
      audioCtrlRef.current = new AudioPlaybackController();
    }
    const audioCtrl = audioCtrlRef.current;

    if (!isPlaying) {
      audioCtrl.stopAll();
      return;
    }

    const loopStart =
      loopSelectedClip && selectedLayer ? selectedLayer.startTimeMs : 0;
    const loopEnd =
      loopSelectedClip && selectedLayer
        ? Math.min(
            project.durationMs,
            selectedLayer.startTimeMs + selectedLayer.durationMs
          )
        : project.durationMs;

    let startPos = playheadRef.current;
    if (startPos < loopStart || startPos >= loopEnd) {
      startPos = loopStart;
      playheadRef.current = loopStart;
      setPlayheadMs(loopStart);
    }

    void audioCtrl.startAt(project.audioTracks, startPos);

    let raf = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      setPlayheadMs((prev) => {
        const next = prev + dt;
        if (next >= loopEnd) {
          void audioCtrl.startAt(project.audioTracks, loopStart);
          return loopStart;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      audioCtrl.stopAll();
    };
  }, [
    isPlaying,
    project.audioTracks,
    project.durationMs,
    loopSelectedClip,
    selectedLayer?.id,
    selectedLayer?.startTimeMs,
    selectedLayer?.durationMs,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const handleSeek = (ms: number) => {
    setIsPlaying(false);
    setPlayheadMs(Math.max(0, Math.min(project.durationMs, ms)));
  };

  const handlePlayFrom = (ms: number) => {
    const clamped = Math.max(0, Math.min(project.durationMs - 50, ms));
    playheadRef.current = clamped;
    setPlayheadMs(clamped);
    if (isPlaying) {
      void audioCtrlRef.current?.startAt(project.audioTracks, clamped);
    } else {
      setIsPlaying(true);
    }
  };

  const handleSelectLayerAndFocus = (id: string | null) => {
    setSelectedLayerId(id);
    if (!id) return;
    const target = project.layers.find((l) => l.id === id);
    if (
      target &&
      (playheadRef.current < target.startTimeMs ||
        playheadRef.current > target.startTimeMs + target.durationMs)
    ) {
      setIsPlaying(false);
      setPlayheadMs(target.startTimeMs);
    }
  };

  const handlePlayFromLayer = (layer: Layer) => {
    setSelectedLayerId(layer.id);
    handlePlayFrom(layer.startTimeMs);
  };

  const handleLoadProject = (nextProj: Project) => {
    setIsPlaying(false);
    setPlayheadMs(0);
    setHistoryPast([]);
    setHistoryFuture([]);
    setProject(nextProj);
    setSelectedLayerId(nextProj.layers[0]?.id || null);
  };

  const handleSaveLocal = () => {
    const updated = { ...project, updatedAt: Date.now() };
    const nextList = [
      updated,
      ...savedProjects.filter((p) => p.id !== updated.id),
    ].slice(0, 15);
    setSavedProjects(nextList);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore quota errors
    }
    setSaveStatusText(lang === 'bn' ? 'সেভ হয়েছে' : 'Saved');
    setTimeout(() => setSaveStatusText(null), 1800);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/\s+/g, '_')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleAddImageLayer = (src: string, name: string) => {
    const spec = ASPECT_RATIOS[project.aspectRatio];
    const layer: ImageLayer = {
      id: `img-${Date.now()}`,
      name,
      type: 'image',
      src,
      fit: 'cover',
      width: Math.round(spec.width * 0.85),
      height: Math.round(spec.height * 0.65),
      visible: true,
      locked: false,
      startTimeMs: 0,
      durationMs: project.durationMs,
      blendMode: 'source-over',
      cornerRadius: 24,
      transform: { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, blur: 0 },
      keyframes: {},
      effects: [],
    };
    commitProject((p) => ({ ...p, layers: [...p.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const importPhoneAudioFiles = async (files: FileList) => {
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      const { durationMs, waveform } = await decodePhoneAudioFile(file, url);
      const track: AudioTrack = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        src: url,
        startTimeMs: 0,
        durationMs,
        mediaOffsetMs: 0,
        volume: 92,
        fadeInMs: 250,
        fadeOutMs: 500,
        bpm: 96,
        waveform,
      };
      commitProject((p) => ({
        ...p,
        audioTracks: [...p.audioTracks, track],
      }));
      setSaveStatusText(
        lang === 'bn' ? 'মিউজিক যোগ হয়েছে' : 'Music imported'
      );
      setTimeout(() => setSaveStatusText(null), 2000);
    }
  };

  const handleUploadMediaFiles = async (files: FileList) => {
    const spec = ASPECT_RATIOS[project.aspectRatio];
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      if (isImageFile(file)) {
        handleAddImageLayer(url, file.name.replace(/\.[^.]+$/, ''));
      } else if (isVideoFile(file)) {
        const videoDurMs = await readVideoDurationMs(url);
        const layerId = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const baseName = file.name.replace(/\.[^.]+$/, '');
        commitProject((p) => {
          const existingVideos = p.layers.filter((l) => l.type === 'video');
          const appendStartMs =
            existingVideos.length > 0
              ? Math.min(
                  1798000,
                  existingVideos.reduce(
                    (max, v) => Math.max(max, v.startTimeMs + v.durationMs),
                    0
                  )
                )
              : 0;
          const layer: VideoLayer = {
            id: layerId,
            name: baseName,
            type: 'video',
            src: url,
            fit: 'cover',
            width: spec.width,
            height: spec.height,
            muted: false,
            volume: 90,
            mediaOffsetMs: 0,
            visible: true,
            locked: false,
            startTimeMs: appendStartMs,
            durationMs: videoDurMs,
            blendMode: 'source-over',
            cornerRadius: 0,
            transform: { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, blur: 0 },
            keyframes: {},
            effects: [],
          };
          const nextEndMs = appendStartMs + videoDurMs;
          return {
            ...p,
            durationMs:
              p.layers.length === 0
                ? videoDurMs
                : Math.min(1800000, Math.max(p.durationMs, nextEndMs)),
            layers: [...p.layers, layer],
          };
        });
        setSelectedLayerId(layerId);
      } else if (isAudioFile(file)) {
        const { durationMs, waveform } = await decodePhoneAudioFile(file, url);
        const track: AudioTrack = {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: file.name.replace(/\.[^.]+$/, ''),
          src: url,
          startTimeMs: 0,
          durationMs,
          mediaOffsetMs: 0,
          volume: 92,
          fadeInMs: 250,
          fadeOutMs: 500,
          bpm: 96,
          waveform,
        };
        commitProject((p) => ({
          ...p,
          audioTracks: [...p.audioTracks, track],
        }));
      }
    }
  };

  const handleAddTextWithStyle = (
    style: 'clean' | 'neon' | 'cinema' | 'gold' | 'impact' | 'glass'
  ) => {
    const base: TextLayer = {
      id: `txt-${Date.now()}`,
      name: lang === 'bn' ? 'নতুন টেক্সট' : 'New Text',
      type: 'text',
      text:
        lang === 'bn'
          ? 'নতুন স্ট্যাটাস লাইন লিখুন'
          : 'Write your status lyric here',
      fontFamily: 'Hind Siliguri',
      fontSize: 56,
      fontWeight: 600,
      color: '#ffffff',
      align: 'center',
      lineHeight: 1.38,
      letterSpacing: 0,
      strokeColor: '#000000',
      strokeWidth: 0,
      shadowBlur: 20,
      shadowColor: 'rgba(0,0,0,0.8)',
      boxBgColor: '#0b0d11',
      boxBgOpacity: 0,
      boxPadding: 20,
      textAnimation: 'fadeUp',
      maxWidth: 820,
      visible: true,
      locked: false,
      startTimeMs: Math.min(playheadMs, Math.max(0, project.durationMs - 1500)),
      durationMs: Math.min(4000, project.durationMs),
      blendMode: 'source-over',
      cornerRadius: 16,
      inAnimation: 'fadeIn',
      inDurationMs: 550,
      transform: { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, blur: 0 },
      keyframes: {},
      effects: [],
    };

    if (style === 'neon') {
      base.fontWeight = 700;
      base.color = '#ecfeff';
      base.shadowBlur = 32;
      base.shadowColor = '#00e5d1';
    } else if (style === 'cinema') {
      base.color = '#fef08a';
      base.strokeWidth = 2;
      base.boxBgColor = '#000000';
      base.boxBgOpacity = 58;
    } else if (style === 'gold') {
      base.fontFamily = 'Playfair Display';
      base.fontWeight = 700;
      base.color = '#fde68a';
    } else if (style === 'impact') {
      base.fontFamily = 'Oswald';
      base.fontWeight = 700;
      base.strokeWidth = 4;
    } else if (style === 'glass') {
      base.boxBgColor = '#111827';
      base.boxBgOpacity = 65;
      base.cornerRadius = 22;
    }

    commitProject((p) => ({ ...p, layers: [...p.layers, base] }));
    setSelectedLayerId(base.id);
    setInspectorTab('basic');
  };

  const handleAddShape = (kind: ShapeKind) => {
    const layer: ShapeLayer = {
      id: `shp-${Date.now()}`,
      name: lang === 'bn' ? 'ভেক্টর শেপ' : 'Vector Shape',
      type: 'shape',
      shape: kind,
      width: 360,
      height: 360,
      fillColor: '#00C2CB',
      fillGradientEnd: '#38bdf8',
      strokeColor: '#ffffff',
      strokeWidth: 0,
      visible: true,
      locked: false,
      startTimeMs: 0,
      durationMs: project.durationMs,
      blendMode: 'source-over',
      cornerRadius: 36,
      transform: { x: 0, y: 0, scale: 100, rotation: 0, opacity: 90, blur: 0 },
      keyframes: {},
      effects: [],
    };
    commitProject((p) => ({ ...p, layers: [...p.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleAddOverlay = (kind: OverlayKind) => {
    const layer: OverlayLayer = {
      id: `ovl-${Date.now()}`,
      name:
        kind === 'bokeh'
          ? lang === 'bn'
            ? 'বোকেহ পার্টিকেল'
            : 'Golden Bokeh'
          : `${kind.toUpperCase()} Overlay`,
      type: 'overlay',
      overlayKind: kind,
      density: 36,
      speed: 1.2,
      color: '#fde68a',
      visible: true,
      locked: false,
      startTimeMs: 0,
      durationMs: project.durationMs,
      blendMode: 'screen',
      cornerRadius: 0,
      transform: { x: 0, y: 0, scale: 100, rotation: 0, opacity: 80, blur: 0 },
      keyframes: {},
      effects: [],
    };
    commitProject((p) => ({ ...p, layers: [...p.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleAddSynthAudio = async (presetId: MusicPresetId) => {
    const track = await createSynthAudioTrack(presetId, lang);
    commitProject((p) => ({
      ...p,
      audioTracks: [...p.audioTracks, track],
    }));
  };

  const handleAddSfx = async (sfxId: SfxPresetId) => {
    const track = await createSfxAudioTrack(sfxId, playheadMs, lang);
    commitProject((p) => ({
      ...p,
      audioTracks: [...p.audioTracks, track],
    }));
  };

  const updateLayerById = (
    layerId: string,
    updater: (l: Layer) => Layer,
    recordHistory = true
  ) => {
    commitProject(
      (p) => ({
        ...p,
        layers: p.layers.map((l) => (l.id === layerId ? updater(l) : l)),
      }),
      recordHistory
    );
  };

  const handleApplyColorToAll = (
    adj: ColorAdjustment,
    filter?: ColorFilterPreset
  ) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) =>
        l.type === 'image' || l.type === 'video'
          ? {
              ...l,
              colorFilter: filter,
              colorAdjust: JSON.parse(JSON.stringify(adj)) as ColorAdjustment,
            }
          : l
      ),
    }));
    setSaveStatusText(
      lang === 'bn' ? 'সব ক্লিপে কালার যোগ হয়েছে' : 'Applied to all clips'
    );
    setTimeout(() => setSaveStatusText(null), 1800);
  };

  const handleApplyEffectToSelected = (effType: EffectType) => {
    const targetId = selectedLayerId || project.layers[0]?.id;
    if (!targetId) return;
    setSelectedLayerId(targetId);
    const newEff: LayerEffect = {
      id: `eff-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: effType,
      enabled: true,
      intensity:
        effType === 'shake'
          ? 24
          : effType === 'cinemaBars'
            ? 70
            : effType === 'flash'
              ? 65
              : 40,
      speed: effType === 'flash' ? 2 : 1.5,
      paramA: 30,
      color: '#00e5d1',
    };
    updateLayerById(targetId, (l) => ({
      ...l,
      effects: [...l.effects, newEff],
    }));
  };

  const findPreferredColorLayerId = () => {
    if (
      selectedLayer &&
      (selectedLayer.type === 'video' || selectedLayer.type === 'image')
    ) {
      return selectedLayer.id;
    }
    const activeVideo = project.layers.find(
      (l) =>
        l.type === 'video' &&
        playheadMs >= l.startTimeMs &&
        playheadMs <= l.startTimeMs + l.durationMs
    );
    if (activeVideo) return activeVideo.id;
    const anyVideo = project.layers.find((l) => l.type === 'video');
    if (anyVideo) return anyVideo.id;
    const anyImage = [...project.layers]
      .reverse()
      .find((l) => l.type === 'image');
    return anyImage?.id || project.layers[0]?.id || null;
  };

  const handleApplyFilterToSelected = (filter: ColorFilterPreset) => {
    const targetId = findPreferredColorLayerId();
    if (!targetId) return;
    setSelectedLayerId(targetId);
    updateLayerById(targetId, (l) => ({
      ...l,
      colorFilter: filter,
    }));
  };

  const handleToggleKeyframe = (layerId: string, prop: AnimatableProperty) => {
    const layer = project.layers.find((l) => l.id === layerId);
    if (!layer) return;
    const localTime = Math.max(
      0,
      Math.min(layer.durationMs, Math.round(playheadMs - layer.startTimeMs))
    );
    const existing = layer.keyframes[prop] || [];
    const nearIdx = existing.findIndex((k) => Math.abs(k.timeMs - localTime) <= 45);

    if (nearIdx >= 0) {
      const nextList = existing.filter((_, i) => i !== nearIdx);
      updateLayerById(layerId, (l) => ({
        ...l,
        keyframes: { ...l.keyframes, [prop]: nextList },
      }));
    } else {
      const currentVal =
        prop === 'blur' ? (layer.transform.blur ?? 0) : layer.transform[prop];
      const newKf: Keyframe = {
        id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timeMs: localTime,
        value: currentVal,
        easing: { ...EASING_PRESETS.alightSnap.curve },
      };
      const nextList = [...existing, newKf].sort((a, b) => a.timeMs - b.timeMs);
      updateLayerById(layerId, (l) => ({
        ...l,
        keyframes: { ...l.keyframes, [prop]: nextList },
      }));
    }
  };

  const handleMoveKeyframeTime = (
    layerId: string,
    prop: AnimatableProperty,
    keyframeId: string,
    newLocalTimeMs: number
  ) => {
    updateLayerById(layerId, (l) => {
      const list = l.keyframes[prop] || [];
      const clamped = Math.max(0, Math.min(l.durationMs, Math.round(newLocalTimeMs)));
      const nextList = list
        .map((k) => (k.id === keyframeId ? { ...k, timeMs: clamped } : k))
        .sort((a, b) => a.timeMs - b.timeMs);
      return {
        ...l,
        keyframes: { ...l.keyframes, [prop]: nextList },
      };
    });
  };

  const handleClearLayerKeyframes = (layerId: string) => {
    updateLayerById(layerId, (l) => ({
      ...l,
      keyframes: {},
    }));
  };

  const handleApplyKeyframePreset = (
    layerId: string,
    preset: KeyframePresetId
  ) => {
    const layer = project.layers.find((l) => l.id === layerId);
    if (!layer) return;
    const dur = layer.durationMs;
    const uid = () =>
      `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    updateLayerById(layerId, (l) => {
      if (preset === 'zoomIn') {
        return {
          ...l,
          keyframes: {
            ...l.keyframes,
            scale: [
              { id: uid(), timeMs: 0, value: 92, easing: EASING_PRESETS.slowFastSlow.curve },
              { id: uid(), timeMs: dur, value: 122, easing: EASING_PRESETS.linear.curve },
            ],
          },
        };
      }
      if (preset === 'zoomOut') {
        return {
          ...l,
          keyframes: {
            ...l.keyframes,
            scale: [
              { id: uid(), timeMs: 0, value: 126, easing: EASING_PRESETS.alightSnap.curve },
              { id: uid(), timeMs: dur, value: 100, easing: EASING_PRESETS.linear.curve },
            ],
          },
        };
      }
      if (preset === 'slideReveal') {
        return {
          ...l,
          keyframes: {
            ...l.keyframes,
            x: [
              { id: uid(), timeMs: 0, value: -260, easing: EASING_PRESETS.alightSnap.curve },
              { id: uid(), timeMs: Math.min(900, dur), value: 0, easing: EASING_PRESETS.linear.curve },
            ],
            opacity: [
              { id: uid(), timeMs: 0, value: 0, easing: EASING_PRESETS.easeOut.curve },
              { id: uid(), timeMs: Math.min(600, dur), value: 100, easing: EASING_PRESETS.linear.curve },
            ],
          },
        };
      }
      if (preset === 'whipPan') {
        return {
          ...l,
          keyframes: {
            ...l.keyframes,
            x: [
              { id: uid(), timeMs: 0, value: 420, easing: EASING_PRESETS.slowFastSlow.curve },
              { id: uid(), timeMs: Math.min(650, dur), value: 0, easing: EASING_PRESETS.linear.curve },
            ],
            blur: [
              { id: uid(), timeMs: 0, value: 18, easing: EASING_PRESETS.easeOut.curve },
              { id: uid(), timeMs: Math.min(650, dur), value: 0, easing: EASING_PRESETS.linear.curve },
            ],
          },
        };
      }
      if (preset === 'focusPull') {
        return {
          ...l,
          keyframes: {
            ...l.keyframes,
            blur: [
              { id: uid(), timeMs: 0, value: 24, easing: EASING_PRESETS.alightSnap.curve },
              { id: uid(), timeMs: Math.min(1100, dur), value: 0, easing: EASING_PRESETS.linear.curve },
            ],
            scale: [
              { id: uid(), timeMs: 0, value: 112, easing: EASING_PRESETS.alightSnap.curve },
              { id: uid(), timeMs: Math.min(1100, dur), value: 100, easing: EASING_PRESETS.linear.curve },
            ],
          },
        };
      }
      return {
        ...l,
        keyframes: {
          ...l.keyframes,
          scale: [
            { id: uid(), timeMs: 0, value: 65, easing: EASING_PRESETS.overshoot.curve },
            { id: uid(), timeMs: Math.min(1000, dur), value: 105, easing: EASING_PRESETS.linear.curve },
          ],
          rotation: [
            { id: uid(), timeMs: 0, value: -14, easing: EASING_PRESETS.alightSnap.curve },
            { id: uid(), timeMs: Math.min(1000, dur), value: 0, easing: EASING_PRESETS.linear.curve },
          ],
        },
      };
    });
  };

  const handleJumpKeyframe = (layerId: string, dir: 'prev' | 'next') => {
    const layer = project.layers.find((l) => l.id === layerId);
    if (!layer) return;
    const set = new Set<number>();
    Object.values(layer.keyframes).forEach((arr) => {
      arr?.forEach((k) => set.add(layer.startTimeMs + k.timeMs));
    });
    const sorted = Array.from(set).sort((a, b) => a - b);
    if (sorted.length === 0) return;

    if (dir === 'prev') {
      const prevs = sorted.filter((t) => t < playheadMs - 25);
      handleSeek(prevs.length > 0 ? prevs[prevs.length - 1] : sorted[0]);
    } else {
      const nexts = sorted.filter((t) => t > playheadMs + 25);
      handleSeek(nexts.length > 0 ? nexts[0] : sorted[sorted.length - 1]);
    }
  };

  const handleUpdateTransformProps = (
    layerId: string,
    updates: Partial<Record<AnimatableProperty, number>>,
    recordHistory = true
  ) => {
    commitProject(
      (p) => ({
        ...p,
        layers: p.layers.map((l) => {
          if (l.id !== layerId) return l;
          const localTime = Math.max(
            0,
            Math.min(l.durationMs, Math.round(playheadMs - l.startTimeMs))
          );
          const nextTransform = { ...l.transform };
          const nextKeyframes = { ...l.keyframes };

          (Object.keys(updates) as AnimatableProperty[]).forEach((prop) => {
            const val = updates[prop];
            if (val === undefined) return;
            const kfs = nextKeyframes[prop] || [];
            if (kfs.length > 0 || autoKeyframe) {
              const nearIdx = kfs.findIndex(
                (k) => Math.abs(k.timeMs - localTime) <= 45
              );
              if (nearIdx >= 0) {
                nextKeyframes[prop] = kfs.map((k, idx) =>
                  idx === nearIdx ? { ...k, value: val } : k
                );
              } else {
                const added: Keyframe = {
                  id: `kf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  timeMs: localTime,
                  value: val,
                  easing: { ...EASING_PRESETS.alightSnap.curve },
                };
                nextKeyframes[prop] = [...kfs, added].sort(
                  (a, b) => a.timeMs - b.timeMs
                );
              }
            } else {
              nextTransform[prop] = val;
            }
          });

          return {
            ...l,
            transform: nextTransform,
            keyframes: nextKeyframes,
          };
        }),
      }),
      recordHistory
    );
  };

  const handleUpdateSegmentCurve = (
    layerId: string,
    prop: AnimatableProperty,
    keyframeId: string,
    curve: CubicBezierCurve
  ) => {
    updateLayerById(layerId, (l) => ({
      ...l,
      keyframes: {
        ...l.keyframes,
        [prop]: (l.keyframes[prop] || []).map((k) =>
          k.id === keyframeId ? { ...k, easing: curve } : k
        ),
      },
    }));
  };

  const handleMoveLayerOrder = (id: string, direction: 'up' | 'down') => {
    commitProject((p) => {
      const idx = p.layers.findIndex((l) => l.id === id);
      if (idx < 0) return p;
      const target = direction === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= p.layers.length) return p;
      const copy = [...p.layers];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...p, layers: copy };
    });
  };

  const handleReorderLayer = (fromId: string, toId: string) => {
    commitProject((p) => {
      const fromIdx = p.layers.findIndex((l) => l.id === fromId);
      const toIdx = p.layers.findIndex((l) => l.id === toId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return p;
      const copy = [...p.layers];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return { ...p, layers: copy };
    });
  };

  const handleDuplicateLayer = (id: string) => {
    const src = project.layers.find((l) => l.id === id);
    if (!src) return;
    const clone: Layer = {
      ...JSON.parse(JSON.stringify(src)),
      id: `copy-${Date.now()}`,
      name: `${src.name} (Copy)`,
      transform: {
        ...src.transform,
        x: src.transform.x + 28,
        y: src.transform.y + 28,
      },
    };
    commitProject((p) => ({ ...p, layers: [...p.layers, clone] }));
    setSelectedLayerId(clone.id);
  };

  const handleDeleteLayer = (id: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.filter((l) => l.id !== id),
      transitions: (p.transitions || []).filter(
        (tr) => tr.fromLayerId !== id && tr.toLayerId !== id
      ),
    }));
    if (selectedLayerId === id) setSelectedLayerId(null);
  };

  const splitLayerById = (layerId: string) => {
    const layer = project.layers.find((l) => l.id === layerId);
    if (!layer) return;
    const splitPoint = Math.round(playheadMs);
    if (
      splitPoint <= layer.startTimeMs + 250 ||
      splitPoint >= layer.startTimeMs + layer.durationMs - 250
    ) {
      return;
    }

    const firstDur = splitPoint - layer.startTimeMs;
    const secondDur = layer.durationMs - firstDur;

    const firstHalf: Layer = {
      ...layer,
      durationMs: firstDur,
    };
    const secondHalf: Layer = {
      ...(JSON.parse(JSON.stringify(layer)) as Layer),
      id: `split-${Date.now()}`,
      name: `${layer.name} (2)`,
      startTimeMs: splitPoint,
      durationMs: secondDur,
      ...(layer.type === 'video'
        ? { mediaOffsetMs: layer.mediaOffsetMs + firstDur }
        : {}),
    };

    commitProject((p) => ({
      ...p,
      layers: p.layers.flatMap((l) =>
        l.id === layer.id ? [firstHalf, secondHalf] : [l]
      ),
      transitions: (p.transitions || []).map((tr) =>
        tr.fromLayerId === layer.id ? { ...tr, fromLayerId: secondHalf.id } : tr
      ),
    }));
    setSelectedLayerId(secondHalf.id);
  };

  const handleSplitSelectedLayer = () => {
    if (!selectedLayerId) return;
    splitLayerById(selectedLayerId);
  };

  const activeSplittableVideoLayer =
    project.layers.find(
      (l) =>
        l.type === 'video' &&
        (selectedLayerId ? l.id === selectedLayerId : true) &&
        playheadMs > l.startTimeMs + 250 &&
        playheadMs < l.startTimeMs + l.durationMs - 250
    ) ||
    project.layers.find(
      (l) =>
        l.type === 'video' &&
        playheadMs > l.startTimeMs + 250 &&
        playheadMs < l.startTimeMs + l.durationMs - 250
    ) ||
    null;

  const handleSetTransition = (
    fromLayerId: string,
    toLayerId: string,
    type: TransitionType,
    durationMs: number
  ) => {
    commitProject((p) => {
      const prev = p.transitions || [];
      const filtered = prev.filter(
        (tr) =>
          !(tr.fromLayerId === fromLayerId && tr.toLayerId === toLayerId)
      );
      if (type === 'none') {
        return { ...p, transitions: filtered };
      }
      return {
        ...p,
        transitions: [
          ...filtered,
          {
            id: `tr-${fromLayerId}-${toLayerId}`,
            fromLayerId,
            toLayerId,
            type,
            durationMs,
          },
        ],
      };
    });
  };

  const handleApplyTransitionToAll = (
    type: TransitionType,
    durationMs: number
  ) => {
    const videos = project.layers
      .filter((l): l is VideoLayer => l.type === 'video' && l.visible)
      .sort((a, b) => a.startTimeMs - b.startTimeMs);
    commitProject((p) => {
      const nextTransitions = [];
      for (let i = 0; i < videos.length - 1; i++) {
        const a = videos[i];
        const b = videos[i + 1];
        if (b.startTimeMs - (a.startTimeMs + a.durationMs) <= 1500) {
          nextTransitions.push({
            id: `tr-${a.id}-${b.id}`,
            fromLayerId: a.id,
            toLayerId: b.id,
            type,
            durationMs,
          });
        }
      }
      return { ...p, transitions: nextTransitions };
    });
  };

  const handleSnapVideoPair = (fromLayerId: string, toLayerId: string) => {
    commitProject((p) => {
      const fromL = p.layers.find((l) => l.id === fromLayerId);
      if (!fromL) return p;
      const targetStart = fromL.startTimeMs + fromL.durationMs;
      return {
        ...p,
        layers: p.layers.map((l) =>
          l.id === toLayerId ? { ...l, startTimeMs: targetStart } : l
        ),
      };
    });
  };

  const handlePreviewTransition = (
    fromLayerId: string,
    toLayerId: string,
    durationMs: number
  ) => {
    const fromL = project.layers.find((l) => l.id === fromLayerId);
    const toL = project.layers.find((l) => l.id === toLayerId);
    if (!fromL || !toL || fromL.type !== 'video' || toL.type !== 'video') {
      return;
    }
    const existing = (project.transitions || []).find(
      (tr) => tr.fromLayerId === fromLayerId && tr.toLayerId === toLayerId
    );
    const win = getTransitionWindow(fromL, toL, {
      id: 'preview',
      fromLayerId,
      toLayerId,
      type: existing?.type || 'crossFade',
      durationMs,
    });
    const startAt = win
      ? Math.max(0, Math.round(win.tStart - 450))
      : Math.max(0, fromL.startTimeMs + fromL.durationMs - 700);
    handlePlayFrom(startAt);
  };

  const handleFitDurationToClips = () => {
    const maxLayerEnd = project.layers.reduce(
      (max, l) => Math.max(max, l.startTimeMs + l.durationMs),
      0
    );
    const maxAudioEnd = project.audioTracks.reduce(
      (max, a) => Math.max(max, a.startTimeMs + a.durationMs),
      0
    );
    const targetMs = Math.max(2000, maxLayerEnd || maxAudioEnd || project.durationMs);
    commitProject((p) => ({ ...p, durationMs: Math.min(1800000, targetMs) }));
    setPlayheadMs((prev) => Math.min(prev, targetMs));
  };

  const t = TRANSLATIONS[lang];

  return (
    <div className="h-screen w-screen flex flex-col bg-[#101012] text-zinc-100 overflow-hidden">
      <HeaderBar
        lang={lang}
        activeView={activeModal}
        onSelectView={setActiveModal}
      />

      <WorkspaceToolbar
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'bn' ? 'en' : 'bn'))}
        project={project}
        onChangeTitle={(title) => commitProject((p) => ({ ...p, title }), false)}
        onChangeRatio={(ratio: AspectRatioId) =>
          commitProject((p) => ({ ...p, aspectRatio: ratio }))
        }
        onChangeDuration={(durationMs) =>
          commitProject((p) => ({ ...p, durationMs }))
        }
        onFitDurationToClips={handleFitDurationToClips}
        onSaveLocal={handleSaveLocal}
        onExportJson={handleExportJson}
        onImportJson={handleLoadProject}
        saveStatusText={saveStatusText}
      />

      {/* CapCut 4-Panel Workstation (Mobile always keeps live Canvas visible at top!) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          className={`${
            mobilePane === 'timeline'
              ? 'h-[41vh] min-h-[215px] shrink-0 lg:h-auto lg:flex-1'
              : 'flex-1 min-h-0'
          } flex flex-col lg:grid lg:grid-cols-[310px_1fr_325px] overflow-hidden`}
        >
          <div
            className={`${
              mobilePane === 'media' ? 'flex-1 min-h-0 order-2' : 'hidden'
            } lg:block lg:order-1 lg:min-h-0 overflow-hidden`}
          >
            <CapCutLeftPanel
              lang={lang}
              layers={project.layers}
              selectedLayerId={selectedLayerId}
              selectedLayer={selectedLayer}
              activeRail={leftRail}
              onChangeRail={setLeftRail}
              onSelectLayer={handleSelectLayerAndFocus}
              onPlayFromLayer={handlePlayFromLayer}
              onUpdateLayer={updateLayerById}
              onAddUploadMedia={(files) => void handleUploadMediaFiles(files)}
              onAddPhoneAudio={(files) => void importPhoneAudioFiles(files)}
              onAddBackdropImage={handleAddImageLayer}
              onAddSynthAudio={(preset) => void handleAddSynthAudio(preset)}
              onAddSfx={(sfxId) => void handleAddSfx(sfxId)}
              onAddTextWithStyle={handleAddTextWithStyle}
              onAddShape={handleAddShape}
              onAddOverlay={handleAddOverlay}
              onApplyEffectToSelected={handleApplyEffectToSelected}
              onApplyFilterToSelected={handleApplyFilterToSelected}
              onToggleVisible={(id) =>
                updateLayerById(id, (l) => ({ ...l, visible: !l.visible }))
              }
              onToggleLock={(id) =>
                updateLayerById(id, (l) => ({ ...l, locked: !l.locked }))
              }
              onDuplicateLayer={handleDuplicateLayer}
              onDeleteLayer={handleDeleteLayer}
              onMoveLayer={handleMoveLayerOrder}
              onReorderLayer={handleReorderLayer}
            />
          </div>

          <div
            className={`${
              mobilePane === 'timeline'
                ? 'flex-1 min-h-0'
                : 'h-[39vh] min-h-[210px] shrink-0 order-1'
            } lg:h-auto lg:flex-none lg:block lg:order-2 lg:min-h-0 overflow-hidden`}
          >
            <CanvasStage
              lang={lang}
              project={project}
              playheadMs={playheadMs}
              isPlaying={isPlaying}
              selectedLayerId={selectedLayerId}
              snapEnabled={snapEnabled}
              loopSelectedClip={loopSelectedClip}
              compareOriginalLayerId={compareOriginal ? selectedLayerId : null}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onToggleLoopClip={() => setLoopSelectedClip((v) => !v)}
              onJumpStart={() => handleSeek(0)}
              onSelectLayer={setSelectedLayerId}
              onUpdateTransformAtPlayhead={handleUpdateTransformProps}
              onUpdateLayerText={(id, text) =>
                updateLayerById(id, (l) =>
                  l.type === 'text' ? { ...l, text } : l
                )
              }
              onSnapshotPng={() => exportCurrentFramePng(project, playheadMs)}
              onOpenTemplates={() => setActiveModal('templates')}
            />
          </div>

          <div
            className={`${
              mobilePane === 'edit' ? 'flex-1 min-h-0 order-2' : 'hidden'
            } lg:block lg:order-3 lg:min-h-0 overflow-hidden`}
          >
            <RightInspector
              lang={lang}
              project={project}
              selectedLayer={selectedLayer}
              playheadMs={playheadMs}
              autoKeyframe={autoKeyframe}
              compareOriginal={compareOriginal}
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              onToggleAutoKeyframe={() => setAutoKeyframe((a) => !a)}
              onToggleCompareOriginal={() => setCompareOriginal((c) => !c)}
              onSelectLayer={setSelectedLayerId}
              onUpdateProjectBackground={(bg) =>
                commitProject((p) => ({ ...p, background: bg }))
              }
              onUpdateLayer={updateLayerById}
              onApplyColorToAll={handleApplyColorToAll}
              onToggleKeyframe={handleToggleKeyframe}
              onApplyKeyframePreset={handleApplyKeyframePreset}
              onClearLayerKeyframes={handleClearLayerKeyframes}
              onJumpKeyframe={handleJumpKeyframe}
              onUpdateTransformProp={(id, prop, value, recordHistory = true) =>
                handleUpdateTransformProps(id, { [prop]: value }, recordHistory)
              }
              onUpdateSegmentCurve={handleUpdateSegmentCurve}
            />
          </div>
        </div>

        {/* CapCut Magnetic Multi-Track Timeline */}
        <TimelinePanel
          className={
            mobilePane === 'timeline'
              ? 'flex-1 min-h-0 flex lg:flex-none lg:h-[280px]'
              : 'hidden lg:flex lg:h-[280px]'
          }
          lang={lang}
          project={project}
          playheadMs={playheadMs}
          selectedLayerId={selectedLayerId}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          snapEnabled={snapEnabled}
          beatGridEnabled={beatGridEnabled}
          autoKeyframe={autoKeyframe}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onToggleSnap={() => setSnapEnabled((s) => !s)}
          onToggleBeatGrid={() => setBeatGridEnabled((b) => !b)}
          onToggleAutoKeyframe={() => setAutoKeyframe((a) => !a)}
          onSeek={handleSeek}
          onPlayFrom={handlePlayFrom}
          onSelectLayer={handleSelectLayerAndFocus}
          onToggleVisible={(id) =>
            updateLayerById(id, (l) => ({ ...l, visible: !l.visible }))
          }
          onToggleLock={(id) =>
            updateLayerById(id, (l) => ({ ...l, locked: !l.locked }))
          }
          onMoveLayer={handleMoveLayerOrder}
          onDuplicateSelectedLayer={() =>
            selectedLayerId && handleDuplicateLayer(selectedLayerId)
          }
          onDeleteSelectedLayer={() =>
            selectedLayerId && handleDeleteLayer(selectedLayerId)
          }
          onUpdateLayerTiming={(id, startTimeMs, durationMs) =>
            commitProject(
              (p) => ({
                ...p,
                durationMs: Math.max(p.durationMs, startTimeMs + durationMs),
                layers: p.layers.map((l) =>
                  l.id === id ? { ...l, startTimeMs, durationMs } : l
                ),
              }),
              false
            )
          }
          onSplitSelectedLayer={handleSplitSelectedLayer}
          onJumpKeyframe={handleJumpKeyframe}
          onToggleKeyframe={handleToggleKeyframe}
          onMoveKeyframeTime={handleMoveKeyframeTime}
          onAddPhoneAudio={(files) => void importPhoneAudioFiles(files)}
          onUpdateAudioStart={(id, startTimeMs) =>
            commitProject(
              (p) => ({
                ...p,
                audioTracks: p.audioTracks.map((a) =>
                  a.id === id ? { ...a, startTimeMs } : a
                ),
              }),
              false
            )
          }
          onUpdateAudioOffset={(id, mediaOffsetMs) =>
            commitProject((p) => ({
              ...p,
              audioTracks: p.audioTracks.map((a) =>
                a.id === id ? { ...a, mediaOffsetMs } : a
              ),
            }))
          }
          onUpdateAudioVolume={(id, volume) =>
            commitProject((p) => ({
              ...p,
              audioTracks: p.audioTracks.map((a) =>
                a.id === id ? { ...a, volume } : a
              ),
            }))
          }
          onDeleteAudioTrack={(id) =>
            commitProject((p) => ({
              ...p,
              audioTracks: p.audioTracks.filter((a) => a.id !== id),
            }))
          }
          onOpenTransitionManager={(pairId) => {
            setTransitionPairId(pairId || null);
            setActiveModal('transitions');
          }}
        />

        {/* CapCut Mobile Bottom Bar (Live Video stays visible in all modes!) */}
        <div className="lg:hidden h-12 bg-[#141417] border-t border-white/[0.08] grid grid-cols-5 items-center shrink-0">
          <button
            type="button"
            onClick={() => setMobilePane('timeline')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              mobilePane === 'timeline' ? 'text-[#00E5D1]' : 'text-zinc-400'
            }`}
          >
            <Film className="w-4 h-4" />
            <span>{t.mobTimeline}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftRail('media');
              setMobilePane('media');
            }}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              mobilePane === 'media' && leftRail !== 'layers'
                ? 'text-[#00E5D1]'
                : 'text-zinc-400'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>{t.railMedia}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInspectorTab('basic');
              setMobilePane('edit');
            }}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              mobilePane === 'edit' && inspectorTab !== 'color'
                ? 'text-[#00E5D1]'
                : 'text-zinc-400'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>{t.mobEdit}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const targetId = findPreferredColorLayerId();
              if (targetId) setSelectedLayerId(targetId);
              setInspectorTab('color');
              setMobilePane('edit');
            }}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              mobilePane === 'edit' && inspectorTab === 'color'
                ? 'text-[#00E5D1]'
                : 'text-zinc-400'
            }`}
          >
            <SunMedium className="w-4 h-4" />
            <span>{t.tabColor}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftRail('layers');
              setMobilePane('media');
            }}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              mobilePane === 'media' && leftRail === 'layers'
                ? 'text-[#00E5D1]'
                : 'text-zinc-400'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{t.railLayers}</span>
          </button>
        </div>
      </div>

      {activeModal === 'templates' && (
        <TemplatesModal
          lang={lang}
          onClose={() => setActiveModal('none')}
          onLoadProject={handleLoadProject}
        />
      )}

      {activeModal === 'media' && (
        <MediaLibraryModal
          lang={lang}
          onClose={() => setActiveModal('none')}
          onAddBackdropImage={handleAddImageLayer}
          onAddSynthAudio={(preset) => void handleAddSynthAudio(preset)}
          onAddSfx={(sfxId) => void handleAddSfx(sfxId)}
          onUploadFiles={(files) => void handleUploadMediaFiles(files)}
        />
      )}

      {activeModal === 'projects' && (
        <ProjectsModal
          lang={lang}
          savedProjects={savedProjects}
          onClose={() => setActiveModal('none')}
          onNewBlank={() => handleLoadProject(createBlankProject(lang))}
          onSaveCurrent={handleSaveLocal}
          onOpenProject={handleLoadProject}
          onDeleteProject={(id) => {
            const next = savedProjects.filter((p) => p.id !== id);
            setSavedProjects(next);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            } catch {
              // ignore
            }
          }}
        />
      )}

      {activeModal === 'export' && (
        <ExportModal
          lang={lang}
          project={project}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'transitions' && (
        <TransitionManager
          lang={lang}
          project={project}
          initialPairId={transitionPairId}
          canSplitVideoAtPlayhead={!!activeSplittableVideoLayer}
          onClose={() => setActiveModal('none')}
          onSetTransition={handleSetTransition}
          onApplyToAll={handleApplyTransitionToAll}
          onSnapPairTogether={handleSnapVideoPair}
          onPreviewTransition={handlePreviewTransition}
          onSplitVideoAtPlayhead={() => {
            if (activeSplittableVideoLayer) {
              splitLayerById(activeSplittableVideoLayer.id);
            }
          }}
        />
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
}
