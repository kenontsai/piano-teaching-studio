import type { InstrumentPreset } from '../data/songs/types';
import { midiToFrequency } from '../utils/musicTheory';

interface ActiveVoice {
  stop: (fadeSeconds?: number) => void;
}

class PianoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices = new Map<string, ActiveVoice>();
  private volume = 0.8;
  private muted = false;
  private preset: InstrumentPreset = 'piano';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.82;

      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.24;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createImpulseResponse(this.ctx, 1.5, 2.8);

      this.dryGain.connect(compressor);
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 0.3);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return impulse;
  }

  private createNoiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setPreset(preset: InstrumentPreset): void {
    this.preset = preset;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  /**
   * Plays a piano or harpsichord note with pitch-scaled decay, stereo image, and harmonic richness.
   */
  public playNote(
    midi: number,
    options?: {
      durationSec?: number;
      velocity?: number;
      staccato?: boolean;
      voiceId?: string;
      presetOverride?: InstrumentPreset;
    }
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const vel = Math.max(0.1, Math.min(1, options?.velocity ?? 0.8));
    const mode = options?.presetOverride ?? this.preset;
    const isStaccato = options?.staccato ?? false;

    // Register-aware natural decay (lower notes ring longer, upper notes crisp & fast)
    const registerFactor = Math.max(0.45, Math.min(1.6, (84 - midi) / 28 + 0.6));
    const requestedDur = options?.durationSec ?? (isStaccato ? 0.16 : 0.7);
    const holdDur = isStaccato ? Math.min(requestedDur, 0.14) : requestedDur;
    const releaseTail = mode === 'harpsichord' ? 0.14 : isStaccato ? 0.22 : 0.45 * registerFactor;

    // Gentle stereo panning from left (bass) to right (treble)
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.55, Math.min(0.55, ((midi - 60) / 36) * 0.55));

    const voiceGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const oscNodes: OscillatorNode[] = [];
    const peakGain = vel * (mode === 'harpsichord' ? 0.2 : 0.28);

    if (mode === 'harpsichord') {
      // Bright plucked harpsichord timbre (Vic Mizzy's authentic Addams Family vibe!)
      filter.frequency.setValueAtTime(Math.min(11000, freq * 12), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 3.5), now + holdDur + 0.18);
      filter.Q.value = 1.6;

      const partials: Array<{ ratio: number; type: OscillatorType; gain: number; detune?: number }> = [
        { ratio: 1, type: 'sawtooth', gain: 0.52 },
        { ratio: 2, type: 'sawtooth', gain: 0.3, detune: 3 },
        { ratio: 3, type: 'triangle', gain: 0.16 },
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(freq * p.ratio, now);
        if (p.detune) osc.detune.value = p.detune;
        g.gain.value = p.gain;
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscNodes.push(osc);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(peakGain, now + 0.004);
      voiceGain.gain.exponentialRampToValueAtTime(peakGain * 0.45, now + Math.min(0.18, holdDur + 0.06));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + holdDur + releaseTail);
    } else {
      // Warm acoustic grand piano synthesis
      const brightness = Math.min(9500, freq * (4.2 + vel * 5.2));
      filter.frequency.setValueAtTime(brightness, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.9), now + holdDur + releaseTail * 0.8);
      filter.Q.value = 0.7;

      const partials: Array<{ ratio: number; type: OscillatorType; gain: number; detune?: number }> = [
        { ratio: 1, type: 'triangle', gain: 0.68 },
        { ratio: 1, type: 'sine', gain: 0.25, detune: 2.2 },
        { ratio: 2, type: 'sine', gain: 0.24, detune: -1.5 },
        { ratio: 3, type: 'sine', gain: 0.09 },
        { ratio: 4, type: 'sine', gain: 0.04 },
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(freq * p.ratio, now);
        if (p.detune) osc.detune.value = p.detune;
        g.gain.value = p.gain;
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscNodes.push(osc);
      });

      // Subtle hammer felt transient
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const nFilter = ctx.createBiquadFilter();
        nFilter.type = 'bandpass';
        nFilter.frequency.value = Math.min(4500, freq * 4.5);
        nFilter.Q.value = 1.2;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(vel * 0.055, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        noise.connect(nFilter);
        nFilter.connect(nGain);
        nGain.connect(panner);
        noise.start(now);
        noise.stop(now + 0.035);
      }

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(peakGain, now + 0.007);
      voiceGain.gain.exponentialRampToValueAtTime(
        Math.max(0.001, peakGain * 0.52),
        now + Math.max(0.08, holdDur * 0.65)
      );
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + holdDur + releaseTail);
    }

    filter.connect(voiceGain);
    voiceGain.connect(panner);
    panner.connect(this.dryGain);
    panner.connect(this.reverbNode);

    const stopAt = now + holdDur + releaseTail + 0.05;
    oscNodes.forEach((osc) => osc.stop(stopAt));

    const voiceId = options?.voiceId;
    if (voiceId) {
      const existing = this.activeVoices.get(voiceId);
      if (existing) existing.stop(0.03);
      this.activeVoices.set(voiceId, {
        stop: (fade = 0.08) => {
          const t = ctx.currentTime;
          try {
            voiceGain.gain.cancelScheduledValues(t);
            voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), t);
            voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
            oscNodes.forEach((o) => {
              try {
                o.stop(t + fade + 0.02);
              } catch {
                // already stopped
              }
            });
          } catch {
            // ignore
          }
          this.activeVoices.delete(voiceId);
        },
      });
    }
  }

  public stopVoice(voiceId: string): void {
    const v = this.activeVoices.get(voiceId);
    if (v) v.stop(0.09);
  }

  public stopAll(): void {
    this.activeVoices.forEach((v) => v.stop(0.05));
    this.activeVoices.clear();
  }

  /**
   * Synthesizes a crisp, authentic double-layer finger snap for The Addams Family!
   */
  public playSnap(velocity = 0.9): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.reverbNode) return;
    const now = ctx.currentTime;

    // Layer 1: High-Q bandpass noise snap crack
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.Q.value = 3.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(velocity * 0.65, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

      noise.connect(bp);
      bp.connect(g);
      g.connect(this.dryGain);
      g.connect(this.reverbNode);
      noise.start(now);
      noise.stop(now + 0.08);
    }

    // Layer 2: Woody pitched body pop (skin-on-palm transient)
    const pop = ctx.createOscillator();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(1650, now);
    pop.frequency.exponentialRampToValueAtTime(620, now + 0.026);

    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(velocity * 0.34, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    pop.connect(popGain);
    popGain.connect(this.dryGain);
    pop.start(now);
    pop.stop(now + 0.04);
  }

  /** Crisp metronome tick */
  public playMetronome(isDownbeat: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(isDownbeat ? 0.16 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(this.dryGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const pianoEngine = new PianoAudioEngine();
