export type Language = 'bn' | 'en';

export type AspectRatioId = '9:16' | '1:1' | '4:5' | '16:9';

export interface AspectRatioSpec {
  id: AspectRatioId;
  label: string;
  width: number;
  height: number;
}

export const ASPECT_RATIOS: Record<AspectRatioId, AspectRatioSpec> = {
  '9:16': { id: '9:16', label: '9:16', width: 1080, height: 1920 },
  '1:1': { id: '1:1', label: '1:1', width: 1080, height: 1080 },
  '4:5': { id: '4:5', label: '4:5', width: 1080, height: 1350 },
  '16:9': { id: '16:9', label: '16:9', width: 1920, height: 1080 },
};

export type EasingPresetId =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'alightSnap'
  | 'overshoot'
  | 'slowFastSlow';

export interface CubicBezierCurve {
  preset?: EasingPresetId;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Keyframe {
  id: string;
  /** Time in milliseconds relative to layer startTimeMs */
  timeMs: number;
  value: number;
  /** Curve applied from THIS keyframe to the NEXT keyframe */
  easing: CubicBezierCurve;
}

export type AnimatableProperty =
  | 'x'
  | 'y'
  | 'scale'
  | 'rotation'
  | 'opacity'
  | 'blur';

export type BlendMode =
  | 'source-over'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'lighter';

export type LayerType = 'image' | 'video' | 'text' | 'shape' | 'overlay';

export type ShapeKind = 'rect' | 'circle' | 'star' | 'heart' | 'ring';

export type OverlayKind =
  | 'bokeh'
  | 'rain'
  | 'snow'
  | 'stars'
  | 'vignette'
  | 'grain';

export type TextAnimationPreset =
  | 'none'
  | 'fadeUp'
  | 'typewriter'
  | 'wordPop'
  | 'scaleIn'
  | 'slideLeft';

export type ClipAnimationIn =
  | 'none'
  | 'fadeIn'
  | 'zoomIn'
  | 'zoomOut'
  | 'slideUp'
  | 'slideDown'
  | 'slideLeft'
  | 'popBounce'
  | 'spinIn'
  | 'wipeRight';

export type ClipAnimationOut =
  | 'none'
  | 'fadeOut'
  | 'zoomOut'
  | 'slideDown'
  | 'spinOut';

export type TransitionType =
  | 'none'
  | 'crossFade'
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'wipeRight'
  | 'wipeLeft'
  | 'wipeUp'
  | 'wipeDown'
  | 'zoomIn'
  | 'flashCut';

export interface ClipTransition {
  id: string;
  fromLayerId: string;
  toLayerId: string;
  type: TransitionType;
  durationMs: number;
}

export type ColorFilterPreset =
  | 'none'
  | 'tealOrange'
  | 'warmSunset'
  | 'noir'
  | 'goldenFilm'
  | 'emeraldNight'
  | 'vividPop'
  | 'cyberCool'
  | 'roseVintage';

export type HslChannelId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'purple';

export interface HslShift {
  /** -50 to +50 */
  h: number;
  /** -50 to +50 */
  s: number;
  /** -50 to +50 */
  l: number;
}

export interface ColorAdjustment {
  /** -50 to +50 (default 0) */
  exposure?: number;
  /** -50 to +50 (default 0) */
  brightness: number;
  /** -50 to +50 (default 0) */
  contrast: number;
  /** -50 to +50 (default 0) */
  highlights?: number;
  /** -50 to +50 (default 0) */
  shadows?: number;
  /** -100 to +100 (default 0) */
  saturation: number;
  /** -100 to +100 (default 0) */
  vibrance?: number;
  /** -50 (cool) to +50 (warm) */
  temperature: number;
  /** -50 (green) to +50 (magenta) */
  tint: number;
  /** -180 to +180 (default 0) */
  hue?: number;
  /** 0 to 100 (default 0) */
  sharpen?: number;
  /** 0 to 100 matte fade */
  fade: number;
  /** 0 to 100 edge vignette */
  vignette: number;
  /** 0 to 100 film grain */
  grain?: number;
  /** Split toning shadow color */
  shadowTintColor?: string;
  /** 0 to 100 */
  shadowTintStrength?: number;
  /** Split toning highlight color */
  highlightTintColor?: string;
  /** 0 to 100 */
  highlightTintStrength?: number;
  /** Per-channel HSL mixer */
  hsl?: Partial<Record<HslChannelId, HslShift>>;
}

export const DEFAULT_COLOR_ADJUST: ColorAdjustment = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  hue: 0,
  sharpen: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
  shadowTintColor: '#0f2d4a',
  shadowTintStrength: 0,
  highlightTintColor: '#ffd29d',
  highlightTintStrength: 0,
  hsl: {},
};

export type EffectType =
  | 'shake'
  | 'pulse'
  | 'swing'
  | 'blur'
  | 'glow'
  | 'rgbSplit'
  | 'colorAdjust'
  | 'flash'
  | 'glitch'
  | 'vignettePulse'
  | 'zoomBlur'
  | 'mirror'
  | 'vhs'
  | 'cinemaBars';

export interface LayerEffect {
  id: string;
  type: EffectType;
  enabled: boolean;
  /** Primary intensity / magnitude (0-100) */
  intensity: number;
  /** Speed / frequency (Hz or multiplier 0.2 - 8) */
  speed: number;
  /** Secondary parameter (angle, brightness, or hue) */
  paramA: number;
  /** Color for glow/shadow/flash */
  color?: string;
}

export interface LayerTransform {
  /** Normalized offset from canvas center in pixels at reference canvas size */
  x: number;
  y: number;
  /** Percentage (100 = 1.0x) */
  scale: number;
  /** Degrees */
  rotation: number;
  /** Percentage (0 - 100) */
  opacity: number;
  /** Gaussian blur px (0 - 40) */
  blur?: number;
}

export type LayerKeyframes = Partial<Record<AnimatableProperty, Keyframe[]>>;

export interface BaseLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  /** Timeline start in ms */
  startTimeMs: number;
  /** Timeline duration in ms */
  durationMs: number;
  blendMode: BlendMode;
  cornerRadius: number;
  inAnimation?: ClipAnimationIn;
  inDurationMs?: number;
  outAnimation?: ClipAnimationOut;
  outDurationMs?: number;
  colorFilter?: ColorFilterPreset;
  colorAdjust?: ColorAdjustment;
  transform: LayerTransform;
  keyframes: LayerKeyframes;
  effects: LayerEffect[];
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  src: string;
  fit: 'cover' | 'contain';
  width: number;
  height: number;
}

export interface VideoLayer extends BaseLayer {
  type: 'video';
  src: string;
  fit: 'cover' | 'contain';
  width: number;
  height: number;
  muted: boolean;
  volume: number;
  mediaOffsetMs: number;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: 400 | 600 | 700;
  color: string;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  shadowColor: string;
  boxBgColor: string;
  boxBgOpacity: number;
  boxPadding: number;
  textAnimation: TextAnimationPreset;
  maxWidth: number;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shape: ShapeKind;
  width: number;
  height: number;
  fillColor: string;
  fillGradientEnd?: string;
  strokeColor: string;
  strokeWidth: number;
}

export interface OverlayLayer extends BaseLayer {
  type: 'overlay';
  overlayKind: OverlayKind;
  density: number;
  speed: number;
  color: string;
}

export type Layer =
  | ImageLayer
  | VideoLayer
  | TextLayer
  | ShapeLayer
  | OverlayLayer;

export type MusicPresetId =
  | 'rainLofi'
  | 'goldenAcoustic'
  | 'nightPulse'
  | 'sadPiano'
  | 'phonkBeat';

export type SfxPresetId =
  | 'whoosh'
  | 'bassDrop'
  | 'cameraShutter'
  | 'glitchZap'
  | 'riser'
  | 'chime';

export interface AudioTrack {
  id: string;
  name: string;
  /** Either 'synth:<presetId>', 'sfx:<sfxId>', or blob/object URL */
  src: string;
  synthPreset?: MusicPresetId;
  sfxPreset?: SfxPresetId;
  isSfx?: boolean;
  startTimeMs: number;
  durationMs: number;
  /** Offset into the source audio (useful for trimming phone songs to chorus) */
  mediaOffsetMs?: number;
  volume: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  bpm: number;
  /** Normalized waveform peaks (0..1) for timeline rendering */
  waveform: number[];
}

export interface ProjectBackground {
  mode: 'solid' | 'gradient';
  color1: string;
  color2: string;
  angleDeg: number;
}

export interface Project {
  id: string;
  title: string;
  aspectRatio: AspectRatioId;
  fps: 30 | 60;
  durationMs: number;
  background: ProjectBackground;
  layers: Layer[];
  transitions?: ClipTransition[];
  audioTracks: AudioTrack[];
  updatedAt: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  src: string;
  durationMs?: number;
  isBuiltin?: boolean;
}
