import {
  AudioTrack,
  Language,
  MusicPresetId,
  SfxPresetId,
} from '../types/editor';

export interface SynthAudioPreset {
  id: MusicPresetId;
  nameBn: string;
  nameEn: string;
  bpm: number;
  durationMs: number;
}

export interface SynthSfxPreset {
  id: SfxPresetId;
  nameBn: string;
  nameEn: string;
  durationMs: number;
}

export const SYNTH_AUDIO_PRESETS: SynthAudioPreset[] = [
  {
    id: 'rainLofi',
    nameBn: 'বৃষ্টি ও লো-ফাই বিট (85 BPM)',
    nameEn: 'Rainy Lofi Rhodes (85 BPM)',
    bpm: 85,
    durationMs: 12000,
  },
  {
    id: 'goldenAcoustic',
    nameBn: 'সোনালী বিকেল অ্যাকোস্টিক (96 BPM)',
    nameEn: 'Golden Hour Warm Pluck (96 BPM)',
    bpm: 96,
    durationMs: 12000,
  },
  {
    id: 'nightPulse',
    nameBn: 'নাইট ড্রাইভ সিন্থ (118 BPM)',
    nameEn: 'Night Drive Beat Pulse (118 BPM)',
    bpm: 118,
    durationMs: 12000,
  },
  {
    id: 'sadPiano',
    nameBn: 'ইমোশনাল স্লো পিয়ানো (72 BPM)',
    nameEn: 'Emotional Slow Piano (72 BPM)',
    bpm: 72,
    durationMs: 12000,
  },
  {
    id: 'phonkBeat',
    nameBn: 'ক্যাপকাট ভেলোসিটি ফঙ্ক (130 BPM)',
    nameEn: 'Velocity Trap / Phonk (130 BPM)',
    bpm: 130,
    durationMs: 12000,
  },
];

export const SYNTH_SFX_PRESETS: SynthSfxPreset[] = [
  {
    id: 'whoosh',
    nameBn: 'ট্রানজিশন হুশ (Whoosh)',
    nameEn: 'Transition Whoosh',
    durationMs: 650,
  },
  {
    id: 'bassDrop',
    nameBn: 'সিনেমাটিক বেস ড্রপ (Boom)',
    nameEn: 'Sub Bass Drop (Boom)',
    durationMs: 1100,
  },
  {
    id: 'cameraShutter',
    nameBn: 'ক্যামেরা ক্লিক / ফ্ল্যাশ স্ন্যাপ',
    nameEn: 'Camera Shutter Snap',
    durationMs: 280,
  },
  {
    id: 'glitchZap',
    nameBn: 'ডিজিটাল গ্লিচ জ্যাপ',
    nameEn: 'Digital Glitch Zap',
    durationMs: 420,
  },
  {
    id: 'riser',
    nameBn: 'বিল্ড-আপ রাইজার (Riser)',
    nameEn: 'Cinematic Riser Sweep',
    durationMs: 1500,
  },
  {
    id: 'chime',
    nameBn: 'ম্যাজিক চাইম স্পার্কেল',
    nameEn: 'Sparkle Magic Chime',
    durationMs: 900,
  },
];

const bufferCache = new Map<string, AudioBuffer>();

export function extractWaveformPeaks(
  buffer: AudioBuffer,
  samples = 96
): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / samples));
  const peaks: number[] = [];
  for (let i = 0; i < samples; i++) {
    const start = i * blockSize;
    let max = 0;
    for (let j = 0; j < blockSize && start + j < channel.length; j += 4) {
      const val = Math.abs(channel[start + j]);
      if (val > max) max = val;
    }
    peaks.push(Math.min(1, max));
  }
  return peaks;
}

export async function generateSfxBuffer(
  sfxId: SfxPresetId
): Promise<AudioBuffer> {
  const cacheKey = `sfx:${sfxId}`;
  const cached = bufferCache.get(cacheKey);
  if (cached) return cached;

  const meta =
    SYNTH_SFX_PRESETS.find((s) => s.id === sfxId) || SYNTH_SFX_PRESETS[0];
  const sampleRate = 44100;
  const totalSec = meta.durationMs / 1000;
  const length = Math.ceil(totalSec * sampleRate);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.85;
  master.connect(offline.destination);

  if (sfxId === 'whoosh') {
    const noiseBuf = offline.createBuffer(1, length, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;

    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(180, 0);
    filter.frequency.exponentialRampToValueAtTime(2400, totalSec * 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, totalSec);

    const g = offline.createGain();
    g.gain.setValueAtTime(0.01, 0);
    g.gain.linearRampToValueAtTime(0.75, totalSec * 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, totalSec);

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(0);
  } else if (sfxId === 'bassDrop') {
    const osc = offline.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, 0);
    osc.frequency.exponentialRampToValueAtTime(34, 0.38);
    osc.frequency.exponentialRampToValueAtTime(28, totalSec);

    const g = offline.createGain();
    g.gain.setValueAtTime(0.95, 0);
    g.gain.exponentialRampToValueAtTime(0.001, totalSec);

    osc.connect(g);
    g.connect(master);
    osc.start(0);
    osc.stop(totalSec);

    // Subtle punch transient
    const click = offline.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(420, 0);
    click.frequency.exponentialRampToValueAtTime(60, 0.06);
    const cg = offline.createGain();
    cg.gain.setValueAtTime(0.5, 0);
    cg.gain.exponentialRampToValueAtTime(0.001, 0.07);
    click.connect(cg);
    cg.connect(master);
    click.start(0);
    click.stop(0.07);
  } else if (sfxId === 'cameraShutter') {
    const noiseBuf = offline.createBuffer(1, length, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;

    const g = offline.createGain();
    g.gain.setValueAtTime(0.85, 0);
    g.gain.exponentialRampToValueAtTime(0.02, 0.045);
    g.gain.setValueAtTime(0.6, 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, 0.17);

    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(0);
  } else if (sfxId === 'glitchZap') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, 0);
    osc.frequency.setValueAtTime(240, 0.07);
    osc.frequency.setValueAtTime(1400, 0.14);
    osc.frequency.setValueAtTime(160, 0.22);
    osc.frequency.exponentialRampToValueAtTime(65, totalSec);

    const g = offline.createGain();
    g.gain.setValueAtTime(0.5, 0);
    g.gain.exponentialRampToValueAtTime(0.001, totalSec);

    osc.connect(g);
    g.connect(master);
    osc.start(0);
    osc.stop(totalSec);
  } else if (sfxId === 'riser') {
    const osc = offline.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, 0);
    osc.frequency.exponentialRampToValueAtTime(880, totalSec);

    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, 0);
    lp.frequency.exponentialRampToValueAtTime(4200, totalSec);

    const g = offline.createGain();
    g.gain.setValueAtTime(0.01, 0);
    g.gain.exponentialRampToValueAtTime(0.62, totalSec * 0.92);
    g.gain.linearRampToValueAtTime(0.001, totalSec);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(0);
    osc.stop(totalSec);
  } else if (sfxId === 'chime') {
    const notes = [880, 1174.66, 1318.51, 1760];
    notes.forEach((freq, idx) => {
      const onset = idx * 0.08;
      const osc = offline.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, onset);
      const g = offline.createGain();
      g.gain.setValueAtTime(0.001, onset);
      g.gain.linearRampToValueAtTime(0.32, onset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, totalSec);
      osc.connect(g);
      g.connect(master);
      osc.start(onset);
      osc.stop(totalSec);
    });
  }

  const rendered = await offline.startRendering();
  bufferCache.set(cacheKey, rendered);
  return rendered;
}

export async function generateSynthAudioBuffer(
  presetId: MusicPresetId,
  durationMs = 12000
): Promise<AudioBuffer> {
  const cacheKey = `synth:${presetId}:${durationMs}`;
  const cached = bufferCache.get(cacheKey);
  if (cached) return cached;

  const sampleRate = 44100;
  const length = Math.ceil((durationMs / 1000) * sampleRate);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.65;
  master.connect(offline.destination);

  const preset =
    SYNTH_AUDIO_PRESETS.find((p) => p.id === presetId) || SYNTH_AUDIO_PRESETS[0];
  const beatSec = 60 / preset.bpm;
  const totalSec = durationMs / 1000;

  const chordsMap: Record<MusicPresetId, number[][]> = {
    rainLofi: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
      [164.81, 196.0, 246.94, 293.66],
    ],
    goldenAcoustic: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ],
    nightPulse: [
      [146.83, 220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63, 349.23],
      [130.81, 196.0, 246.94, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    sadPiano: [
      [220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ],
    phonkBeat: [
      [130.81, 196.0, 246.94],
      [130.81, 196.0, 246.94],
      [116.54, 174.61, 220.0],
      [146.83, 220.0, 261.63],
    ],
  };

  const chords = chordsMap[presetId];
  const chordLen = beatSec * 4;
  let chordIdx = 0;
  for (let t = 0; t < totalSec; t += chordLen) {
    const notes = chords[chordIdx % chords.length];
    notes.forEach((freq, idx) => {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      const filter = offline.createBiquadFilter();

      osc.type =
        presetId === 'nightPulse' || presetId === 'phonkBeat'
          ? 'sawtooth'
          : presetId === 'sadPiano'
            ? 'sine'
            : 'triangle';
      osc.frequency.setValueAtTime(
        presetId === 'phonkBeat' ? freq * 0.5 : freq,
        t
      );

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(
        presetId === 'sadPiano' ? 1800 : 1200,
        t
      );

      const onset = t + idx * (presetId === 'sadPiano' ? 0.08 : 0.03);
      gain.gain.setValueAtTime(0.0001, onset);
      gain.gain.linearRampToValueAtTime(
        presetId === 'sadPiano' ? 0.16 : 0.11,
        onset + 0.06
      );
      gain.gain.exponentialRampToValueAtTime(
        0.03,
        Math.min(totalSec, t + chordLen - 0.08)
      );
      gain.gain.linearRampToValueAtTime(
        0.0001,
        Math.min(totalSec, t + chordLen)
      );

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(onset);
      osc.stop(Math.min(totalSec, t + chordLen + 0.05));
    });
    chordIdx++;
  }

  // Drum & groove engine
  if (presetId !== 'sadPiano') {
    let beatNum = 0;
    for (let t = 0; t < totalSec; t += beatSec * 0.5) {
      const isKick =
        presetId === 'phonkBeat'
          ? beatNum % 4 === 0 || beatNum % 4 === 3
          : beatNum % 2 === 0;
      const isSnare = beatNum % 4 === 2;

      if (isKick) {
        const osc = offline.createOscillator();
        const g = offline.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(presetId === 'phonkBeat' ? 155 : 115, t);
        osc.frequency.exponentialRampToValueAtTime(34, t + 0.16);
        g.gain.setValueAtTime(presetId === 'phonkBeat' ? 0.62 : 0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 0.26);
      }

      if (isSnare) {
        const noiseBuf = offline.createBuffer(
          1,
          Math.floor(sampleRate * 0.12),
          sampleRate
        );
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] =
            (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.03));
        }
        const noise = offline.createBufferSource();
        noise.buffer = noiseBuf;
        const bp = offline.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = presetId === 'phonkBeat' ? 2400 : 1800;
        const g = offline.createGain();
        g.gain.setValueAtTime(presetId === 'phonkBeat' ? 0.28 : 0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        noise.connect(bp);
        bp.connect(g);
        g.connect(master);
        noise.start(t);
      }

      if (presetId === 'phonkBeat' && beatNum % 2 === 1) {
        // Phonk cowbell pulse
        const osc = offline.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(540, t);
        const bp = offline.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 950;
        const g = offline.createGain();
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(bp);
        bp.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 0.15);
      } else if (presetId !== 'rainLofi' && beatNum % 2 === 1) {
        const chord = chords[Math.floor(t / chordLen) % chords.length];
        const note = chord[(beatNum + 1) % chord.length] * 2;
        const osc = offline.createOscillator();
        const g = offline.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.08, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 0.38);
      }

      beatNum++;
    }
  }

  const rendered = await offline.startRendering();
  bufferCache.set(cacheKey, rendered);
  return rendered;
}

export async function decodeAudioSrcToBuffer(
  track: AudioTrack,
  ctx: BaseAudioContext
): Promise<AudioBuffer | null> {
  if (track.sfxPreset) {
    return generateSfxBuffer(track.sfxPreset);
  }
  if (track.synthPreset) {
    return generateSynthAudioBuffer(track.synthPreset, track.durationMs);
  }
  const cached = bufferCache.get(track.src);
  if (cached) return cached;

  try {
    const res = await fetch(track.src);
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    bufferCache.set(track.src, decoded);
    return decoded;
  } catch {
    return null;
  }
}

export async function createSynthAudioTrack(
  presetId: MusicPresetId,
  lang: Language
): Promise<AudioTrack> {
  const preset =
    SYNTH_AUDIO_PRESETS.find((p) => p.id === presetId) || SYNTH_AUDIO_PRESETS[0];
  const buffer = await generateSynthAudioBuffer(preset.id, preset.durationMs);
  return {
    id: `audio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: lang === 'bn' ? preset.nameBn : preset.nameEn,
    src: `synth:${preset.id}`,
    synthPreset: preset.id,
    startTimeMs: 0,
    durationMs: preset.durationMs,
    volume: 85,
    fadeInMs: 400,
    fadeOutMs: 600,
    bpm: preset.bpm,
    waveform: extractWaveformPeaks(buffer, 96),
  };
}

export async function createSfxAudioTrack(
  sfxId: SfxPresetId,
  startTimeMs: number,
  lang: Language
): Promise<AudioTrack> {
  const preset =
    SYNTH_SFX_PRESETS.find((s) => s.id === sfxId) || SYNTH_SFX_PRESETS[0];
  const buffer = await generateSfxBuffer(preset.id);
  return {
    id: `sfx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: lang === 'bn' ? preset.nameBn : preset.nameEn,
    src: `sfx:${preset.id}`,
    sfxPreset: preset.id,
    isSfx: true,
    startTimeMs: Math.max(0, Math.round(startTimeMs)),
    durationMs: preset.durationMs,
    volume: 95,
    fadeInMs: 0,
    fadeOutMs: 0,
    bpm: 120,
    waveform: extractWaveformPeaks(buffer, 32),
  };
}

export async function previewSfxOnce(sfxId: SfxPresetId) {
  const ctx = new AudioContext();
  const buffer = await generateSfxBuffer(sfxId);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.onended = () => {
    void ctx.close();
  };
  src.start(0);
}

export class AudioPlaybackController {
  private ctx: AudioContext | null = null;
  private activeSources: AudioBufferSourceNode[] = [];

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  stopAll() {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped source
      }
    }
    this.activeSources = [];
  }

  async startAt(tracks: AudioTrack[], playheadMs: number) {
    this.stopAll();
    if (tracks.length === 0) return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    for (const track of tracks) {
      const endMs = track.startTimeMs + track.durationMs;
      if (playheadMs >= endMs) continue;

      const buffer = await decodeAudioSrcToBuffer(track, ctx);
      if (!buffer) continue;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = !!track.synthPreset;

      const targetVol = Math.max(0.0001, Math.min(1, track.volume / 100));
      const gain = ctx.createGain();

      const fadeInSec = (track.fadeInMs || 0) / 1000;
      const fadeOutSec = (track.fadeOutMs || 0) / 1000;

      if (playheadMs < track.startTimeMs) {
        const delaySec = (track.startTimeMs - playheadMs) / 1000;
        const durSec = track.durationMs / 1000;
        const startT = now + delaySec;
        const mediaOffsetSec = Math.max(
          0,
          ((track.mediaOffsetMs || 0) / 1000) % Math.max(0.1, buffer.duration)
        );

        if (fadeInSec > 0.02) {
          gain.gain.setValueAtTime(0.001, startT);
          gain.gain.linearRampToValueAtTime(
            targetVol,
            startT + Math.min(durSec * 0.45, fadeInSec)
          );
        } else {
          gain.gain.setValueAtTime(targetVol, startT);
        }

        if (fadeOutSec > 0.02) {
          const outStart = Math.max(startT, startT + durSec - fadeOutSec);
          gain.gain.setValueAtTime(targetVol, outStart);
          gain.gain.linearRampToValueAtTime(0.0001, startT + durSec);
        }

        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(startT, mediaOffsetSec, durSec);
      } else {
        const mediaOffsetSec = (track.mediaOffsetMs || 0) / 1000;
        const offsetSec =
          (mediaOffsetSec + (playheadMs - track.startTimeMs) / 1000) %
          Math.max(0.1, buffer.duration);
        const remainingSec = (endMs - playheadMs) / 1000;
        gain.gain.setValueAtTime(targetVol, now);

        if (fadeOutSec > 0.02 && remainingSec > 0.05) {
          const outStart = Math.max(now, now + remainingSec - fadeOutSec);
          gain.gain.setValueAtTime(targetVol, outStart);
          gain.gain.linearRampToValueAtTime(0.0001, now + remainingSec);
        }

        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(now, offsetSec, Math.max(0.01, remainingSec));
      }

      this.activeSources.push(source);
    }
  }
}

export async function decodePhoneAudioFile(
  file: File,
  objectUrl: string
): Promise<{ durationMs: number; waveform: number[] }> {
  try {
    const arr = await file.arrayBuffer();
    const ctx = new AudioContext();
    const decoded = await ctx.decodeAudioData(arr);
    const peaks = extractWaveformPeaks(decoded, 96);
    const durMs = Math.max(1000, Math.round(decoded.duration * 1000));
    void ctx.close();
    return { durationMs: durMs, waveform: peaks };
  } catch {
    // Fallback metadata read via HTMLAudioElement for exotic mobile audio containers
    const durMs = await new Promise<number>((resolve) => {
      const audio = document.createElement('audio');
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        const d = Number.isFinite(audio.duration) ? audio.duration * 1000 : 12000;
        resolve(Math.max(1500, Math.round(d)));
      };
      audio.onerror = () => resolve(12000);
      audio.src = objectUrl;
    });
    const fallbackPeaks = Array.from({ length: 96 }, (_, i) =>
      0.28 + 0.55 * Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.17))
    );
    return { durationMs: durMs, waveform: fallbackPeaks };
  }
}
