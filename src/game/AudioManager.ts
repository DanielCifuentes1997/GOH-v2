// ============================================================================
// GOH — Guardians of the Hold — AudioManager (100% Procedural Web Audio API)
// Adaptive 5-Mood Soundtrack (Title/Day/Cave/Night/Boss) + Warm Gameplay SFX
// Zero external audio files — synthesized smoothly with low-pass warmth
// ============================================================================

import type { MusicMood } from './types';

// Musical note frequencies (Hz) in D Dorian / D Minor / D Major
const NOTE = {
  D2: 73.42,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  A5: 880.0,
} as const;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  private unlocked = false;
  private currentMood: MusicMood = 'title';
  private stepIndex = 0;
  private musicTimerId: number | null = null;
  private clockWatchdogId: number | null = null;

  private htmlAudioEl: HTMLAudioElement | null = null;
  private silentWavUrl: string | null = null;
  private htmlAudioPrimed = false;
  private needsRebuild = false;

  constructor(initialMuted = false, initialMusicMuted = false) {
    this.muted = initialMuted;
    this.musicMuted = initialMusicMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public getMusicMood(): MusicMood {
    return this.currentMood;
  }

  private static readonly MASTER_VOLUME = 0.68;
  private static readonly MUSIC_VOLUME = 0.22;
  private static readonly SFX_VOLUME = 1.65;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) {
      this.htmlAudioPrimed = false;
      this.unlock(true);
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : AudioManager.MASTER_VOLUME,
        this.ctx.currentTime,
        0.03,
      );
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (!muted) {
      this.htmlAudioPrimed = false;
      this.unlock(true);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        muted ? 0 : AudioManager.MUSIC_VOLUME,
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  public toggleMusic(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }

  /**
   * Builds a valid 100ms silent 8kHz 8-bit mono PCM WAV Blob URL once.
   * iOS standalone Home Screen WebApps reliably activate CoreAudio playback
   * routing for a proper duration PCM WAV Blob (unlike 1-sample data URIs).
   */
  private getSilentWavUrl(): string | null {
    if (this.silentWavUrl) return this.silentWavUrl;
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return null;
    }
    try {
      const sampleRate = 8000;
      const numSamples = 800; // 100ms of pure digital silence (0x80 for unsigned 8-bit PCM)
      const buffer = new ArrayBuffer(44 + numSamples);
      const view = new DataView(buffer);
      const writeStr = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i++) {
          view.setUint8(offset + i, str.charCodeAt(i));
        }
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + numSamples, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true); // PCM chunk size
      view.setUint16(20, 1, true); // PCM format
      view.setUint16(22, 1, true); // mono
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate, true); // byteRate = sampleRate * 1 * 1
      view.setUint16(32, 1, true); // blockAlign
      view.setUint16(34, 8, true); // 8 bits per sample
      writeStr(36, 'data');
      view.setUint32(40, numSamples, true);
      new Uint8Array(buffer, 44).fill(0x80);

      const blob = new Blob([buffer], { type: 'audio/wav' });
      this.silentWavUrl = URL.createObjectURL(blob);
      return this.silentWavUrl;
    } catch {
      return null;
    }
  }

  private setNavigatorAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore on browsers without navigator.audioSession
    }
  }

  /**
   * Dual-layer iOS AVAudioSession activation:
   * 1) Sets navigator.audioSession.type = 'playback' when supported.
   * 2) ALWAYS primes a real reusable HTMLAudioElement playing a valid 100ms
   *    silent PCM WAV Blob inside a user gesture, because iOS standalone
   *    Home Screen WebApps can ignore navigator.audioSession alone.
   */
  private configureAudioSession(forceHtmlReprime = false): void {
    this.setNavigatorAudioSession();

    if (typeof Audio === 'undefined') return;
    if (this.htmlAudioPrimed && !forceHtmlReprime) return;

    const wavUrl = this.getSilentWavUrl();
    if (!wavUrl) return;

    try {
      if (!this.htmlAudioEl) {
        const el = new Audio(wavUrl);
        el.preload = 'auto';
        el.muted = false;
        el.setAttribute('playsinline', 'true');
        el.setAttribute('webkit-playsinline', 'true');
        this.htmlAudioEl = el;
      }

      const el = this.htmlAudioEl;
      if (el.paused || forceHtmlReprime) {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.htmlAudioPrimed = true;
            })
            .catch(() => {
              this.htmlAudioPrimed = false;
            });
        } else {
          this.htmlAudioPrimed = true;
        }
      }
    } catch {
      this.htmlAudioPrimed = false;
    }
  }

  private primeSilentBuffer(ctx: AudioContext): void {
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Safe no-op if WebKit blocks before gesture settles
    }
  }

  private onContextStateChange = (): void => {
    const ctx = this.ctx;
    if (!ctx) return;
    const state = ctx.state as string;

    if (state === 'closed') {
      this.needsRebuild = true;
      this.htmlAudioPrimed = false;
      return;
    }

    if (state === 'interrupted' || state === 'suspended') {
      this.htmlAudioPrimed = false;
      if (this.unlocked && typeof document !== 'undefined' && !document.hidden) {
        ctx.resume().catch(() => {});
      }
      return;
    }

    if (state === 'running' && this.unlocked) {
      if (this.musicTimerId === null) {
        this.startMusicSequencer();
      }
      this.scheduleClockHealthCheck();
    }
  };

  /**
   * Detects the iOS standalone WebKit "Zombie AudioContext" bug (#263627 / #276687)
   * where ctx.state reports 'running' while ctx.currentTime remains frozen.
   * When detected, flags needsRebuild so the next user gesture cleanly rebuilds the graph.
   */
  private scheduleClockHealthCheck(): void {
    if (typeof window === 'undefined' || !this.ctx || this.muted) return;
    if (this.clockWatchdogId !== null) {
      window.clearTimeout(this.clockWatchdogId);
      this.clockWatchdogId = null;
    }

    const checkedCtx = this.ctx;
    const startClock = checkedCtx.currentTime;

    this.clockWatchdogId = window.setTimeout(() => {
      this.clockWatchdogId = null;
      if (this.ctx !== checkedCtx || this.muted) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const state = checkedCtx.state as string;
      const clockDelta = checkedCtx.currentTime - startClock;
      if (state !== 'running' || clockDelta < 0.015) {
        this.needsRebuild = true;
        this.htmlAudioPrimed = false;
        checkedCtx.resume().catch(() => {});
      }
    }, 380);
  }

  private teardownContext(): void {
    if (this.clockWatchdogId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.clockWatchdogId);
      this.clockWatchdogId = null;
    }
    const oldCtx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.noiseBuffer = null;

    if (oldCtx) {
      try {
        oldCtx.removeEventListener('statechange', this.onContextStateChange);
      } catch {
        // Ignore
      }
      if ((oldCtx.state as string) !== 'closed') {
        oldCtx.close().catch(() => {});
      }
    }
  }

  /**
   * Unlocks Web Audio on valid user gestures (touchend / pointerup / click / keydown)
   * and transparently recovers or rebuilds poisoned iOS standalone PWA audio contexts.
   */
  public unlock(forceReprime = false): void {
    this.configureAudioSession(forceReprime || this.needsRebuild);

    if (this.needsRebuild && this.ctx) {
      this.teardownContext();
      this.needsRebuild = false;
    }

    const ctx = this.ensureContext(true);
    if (!ctx) return;

    const state = ctx.state as string;
    if (state !== 'running') {
      this.primeSilentBuffer(ctx);
      ctx
        .resume()
        .then(() => {
          this.unlocked = true;
          this.primeSilentBuffer(ctx);
          if (this.musicTimerId === null) {
            this.startMusicSequencer();
          }
          this.scheduleClockHealthCheck();
        })
        .catch(() => {
          this.needsRebuild = true;
        });
    } else {
      if (!this.unlocked) {
        this.unlocked = true;
        this.primeSilentBuffer(ctx);
      }
      if (this.musicTimerId === null) {
        this.startMusicSequencer();
      }
      this.scheduleClockHealthCheck();
    }
  }

  /**
   * Called when the page returns to the foreground on mobile Safari / iOS standalone PWA.
   */
  public resumeIfUnlocked(): void {
    // Re-arm HTML audio priming for the next gesture since iOS standalone can drop
    // the AVAudioSession while backgrounded.
    this.htmlAudioPrimed = false;
    this.setNavigatorAudioSession();
    if (!this.unlocked || !this.ctx) return;

    const state = this.ctx.state as string;
    if (state === 'closed') {
      this.needsRebuild = true;
      return;
    }
    if (state !== 'running') {
      this.ctx
        .resume()
        .then(() => {
          this.scheduleClockHealthCheck();
        })
        .catch(() => {
          this.needsRebuild = true;
        });
    } else {
      this.scheduleClockHealthCheck();
    }
  }

  /**
   * Smoothly transitions the adaptive procedural score between Title, Day, Cave, Night & Boss.
   */
  public setMusicMood(mood: MusicMood): void {
    if (this.currentMood === mood) return;
    this.currentMood = mood;
    this.stepIndex = 0;
    if (this.musicFilter && this.ctx) {
      const cutoff =
        mood === 'boss' ? 2400 : mood === 'night' ? 1750 : mood === 'cave' ? 920 : 1500;
      this.musicFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.25);
    }
    if (this.unlocked) {
      this.startMusicSequencer();
    }
  }

  private getStepIntervalMs(mood: MusicMood): number {
    // 8th-note step grid per mood
    switch (mood) {
      case 'title':
        return 365; // ~82 BPM serene medieval lute
      case 'day':
        return 312; // ~96 BPM adventurous pastoral
      case 'cave':
        return 468; // ~64 BPM echoing cavern mystery
      case 'night':
        return 254; // ~118 BPM tense war drums
      case 'boss':
        return 222; // ~135 BPM heroic intense boss theme
    }
  }

  private startMusicSequencer(): void {
    if (typeof window === 'undefined') return;
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    const ms = this.getStepIntervalMs(this.currentMood);
    this.musicTimerId = window.setInterval(() => {
      this.tickMusicStep();
    }, ms);
  }

  private tickMusicStep(): void {
    if (this.muted || this.musicMuted || !this.unlocked) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.musicFilter) return;

    const s = this.stepIndex % 32;
    this.stepIndex = (this.stepIndex + 1) % 32;

    if (this.currentMood === 'title') {
      this.playTitleStep(s);
    } else if (this.currentMood === 'day') {
      this.playDayStep(s);
    } else if (this.currentMood === 'cave') {
      this.playCaveStep(s);
    } else if (this.currentMood === 'night') {
      this.playNightStep(s);
    } else {
      this.playBossStep(s);
    }
  }

  private playMusicVoice(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    attack = 0.025,
  ): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playMusicDrum(freqStart: number, freqEnd: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playTitleStep(s: number): void {
    // Warm medieval lute arpeggio over D major / Dorian fifth drone
    const bassProg = [NOTE.D3, NOTE.A2, NOTE.G2, NOTE.A2];
    const bar = Math.floor(s / 8);
    if (s % 8 === 0) {
      this.playMusicVoice(bassProg[bar], 2.5, 'sine', 0.14, 0.12);
      this.playMusicVoice(bassProg[bar] * 1.5, 2.2, 'triangle', 0.06, 0.15);
    }
    const arp: Array<number | null> = [
      NOTE.D4, NOTE.A4, NOTE.Fs4, null, NOTE.E4, NOTE.A4, NOTE.D5, null,
      NOTE.A3, NOTE.E4, NOTE.A4, null, NOTE.G4, NOTE.E4, NOTE.D4, null,
      NOTE.G3, NOTE.D4, NOTE.B4, null, NOTE.A4, NOTE.G4, NOTE.Fs4, null,
      NOTE.A3, NOTE.E4, NOTE.A4, null, NOTE.Fs4, null, NOTE.E4, null,
    ];
    const n = arp[s];
    if (n) {
      this.playMusicVoice(n, 0.72, 'triangle', 0.095, 0.012);
    }
  }

  private playDayStep(s: number): void {
    // Uplifting pastoral frontier theme: harp arpeggios + gentle airy flute phrases
    const bassProg = [NOTE.D3, NOTE.C3, NOTE.G2, NOTE.A2];
    const bar = Math.floor(s / 8);
    if (s % 8 === 0) {
      this.playMusicVoice(bassProg[bar], 2.1, 'sine', 0.13, 0.09);
    }
    const harp: Array<number | null> = [
      NOTE.D4, NOTE.A4, NOTE.F4, NOTE.A4, NOTE.D4, NOTE.G4, NOTE.A4, null,
      NOTE.C4, NOTE.G4, NOTE.E4, NOTE.G4, NOTE.C4, NOTE.E4, NOTE.G4, null,
      NOTE.G3, NOTE.D4, NOTE.B3, NOTE.D4, NOTE.G3, NOTE.D4, NOTE.G4, null,
      NOTE.A3, NOTE.E4, NOTE.A4, NOTE.E4, NOTE.A3, NOTE.G4, NOTE.E4, null,
    ];
    const h = harp[s];
    if (h) {
      this.playMusicVoice(h, 0.48, 'triangle', 0.08, 0.01);
    }
    const flute: Array<number | null> = [
      NOTE.A4, null, null, NOTE.C5, NOTE.D5, null, NOTE.A4, null,
      NOTE.G4, null, NOTE.A4, null, NOTE.E4, null, null, null,
      NOTE.G4, null, NOTE.A4, NOTE.B4, NOTE.D5, null, NOTE.C5, null,
      NOTE.A4, null, null, null, null, null, null, null,
    ];
    const f = flute[s];
    if (f) {
      this.playMusicVoice(f, 0.78, 'sine', 0.085, 0.08);
    }
  }

  private playCaveStep(s: number): void {
    // Deep mysterious cavern resonance + crystal chimes
    if (s % 16 === 0) {
      this.playMusicVoice(NOTE.D2, 4.8, 'sine', 0.16, 0.35);
      this.playMusicVoice(NOTE.A2, 4.2, 'triangle', 0.055, 0.45);
    }
    const chimes: Array<number | null> = [
      NOTE.A4, null, null, null, null, NOTE.F4, null, null,
      null, null, NOTE.E4, null, null, null, NOTE.C5, null,
      null, NOTE.D5, null, null, null, null, NOTE.A4, null,
      null, null, null, NOTE.G4, null, null, null, null,
    ];
    const c = chimes[s];
    if (c) {
      this.playMusicVoice(c, 1.35, 'sine', 0.075, 0.02);
    }
  }

  private playNightStep(s: number): void {
    // Tense fortress defense: steady war drums + driving D-minor bass ostinato
    if (s % 4 === 0) {
      this.playMusicDrum(118, 42, 0.24, 0.28);
    } else if (s % 4 === 2) {
      this.playMusicDrum(165, 78, 0.14, 0.14);
    }
    const bassOstinato = [
      NOTE.D2, NOTE.D2, NOTE.A2, NOTE.D2, NOTE.F2, NOTE.D2, NOTE.G2, NOTE.F2,
      NOTE.D2, NOTE.D2, NOTE.A2, NOTE.D2, NOTE.Bb2, NOTE.A2, NOTE.G2, NOTE.A2,
      NOTE.C3, NOTE.C3, NOTE.G2, NOTE.C3, NOTE.Bb2, NOTE.Bb2, NOTE.F2, NOTE.Bb2,
      NOTE.A2, NOTE.A2, NOTE.E3, NOTE.A2, NOTE.G2, NOTE.F2, NOTE.E3, NOTE.A2,
    ];
    this.playMusicVoice(bassOstinato[s], 0.26, 'sawtooth', 0.075, 0.012);

    const strings: Array<number | null> = [
      NOTE.D4, null, NOTE.F4, null, NOTE.A4, null, NOTE.G4, NOTE.F4,
      NOTE.E4, null, null, NOTE.F4, NOTE.D4, null, null, null,
      NOTE.C4, null, NOTE.E4, null, NOTE.G4, null, NOTE.F4, NOTE.E4,
      NOTE.A4, null, NOTE.G4, null, NOTE.E4, null, null, null,
    ];
    const st = strings[s];
    if (st) {
      this.playMusicVoice(st, 0.45, 'triangle', 0.095, 0.02);
    }
  }

  private playBossStep(s: number): void {
    // Heroic intense 3-phase Boss battle: double-time war drums + brass fifths + urgent minor lead
    if (s % 2 === 0) {
      this.playMusicDrum(s % 4 === 0 ? 128 : 175, s % 4 === 0 ? 38 : 68, 0.22, s % 4 === 0 ? 0.34 : 0.18);
    }
    if (s % 8 === 0) {
      const roots = [NOTE.D2, NOTE.Bb2, NOTE.C3, NOTE.A2];
      const root = roots[Math.floor(s / 8)];
      this.playMusicVoice(root, 1.4, 'sawtooth', 0.11, 0.03);
      this.playMusicVoice(root * 1.5, 1.3, 'sawtooth', 0.08, 0.04);
    }
    const lead: Array<number | null> = [
      NOTE.D4, NOTE.F4, NOTE.A4, NOTE.D5, NOTE.C5, NOTE.A4, NOTE.G4, NOTE.F4,
      NOTE.Bb4, NOTE.F4, NOTE.D4, NOTE.F4, NOTE.Bb4, NOTE.A4, NOTE.G4, NOTE.F4,
      NOTE.C5, NOTE.G4, NOTE.E4, NOTE.G4, NOTE.C5, NOTE.D5, NOTE.E5, NOTE.C5,
      NOTE.A4, NOTE.E4, NOTE.A4, NOTE.C5, NOTE.D5, null, NOTE.A4, null,
    ];
    const n = lead[s];
    if (n) {
      this.playMusicVoice(n, 0.26, 'triangle', 0.11, 0.01);
    }
  }

  private ensureContext(allowCreate = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && (this.ctx.state as string) === 'closed') {
      this.teardownContext();
    }
    if (!this.ctx) {
      if (!allowCreate) return null;
      this.setNavigatorAudioSession();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.ctx.addEventListener('statechange', this.onContextStateChange);

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;
      compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : AudioManager.MASTER_VOLUME;
      this.masterGain.connect(compressor);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = AudioManager.SFX_VOLUME;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : AudioManager.MUSIC_VOLUME;
      this.musicGain.connect(this.masterGain);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      const cutoff =
        this.currentMood === 'boss'
          ? 2400
          : this.currentMood === 'night'
            ? 1750
            : this.currentMood === 'cave'
              ? 920
              : 1500;
      this.musicFilter.frequency.value = cutoff;
      this.musicFilter.Q.value = 0.7;
      this.musicFilter.connect(this.musicGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if ((this.ctx.state as string) !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1024, Math.floor(ctx.sampleRate * 0.5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    // 8ms lookahead ensures iOS WebKit's audio render thread never clips ultra-short SFX attacks
    const now = ctx.currentTime + Math.max(0.008, delay);
    const dur = Math.max(0.04, duration);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }

    const attack = Math.min(0.012, dur * 0.18);
    const hold = Math.min(dur * 0.45, attack + 0.035);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.linearRampToValueAtTime(volume * 0.72, now + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.025);
  }

  private playFilteredNoise(
    duration: number,
    filterFreqStart: number,
    filterFreqEnd: number,
    volume: number,
    q = 1.0,
    delay = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;

    const now = ctx.currentTime + Math.max(0.008, delay);
    const dur = Math.max(0.04, duration);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = Math.max(0.5, q);
    filter.frequency.setValueAtTime(Math.max(120, filterFreqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, filterFreqEnd), now + dur);

    const gain = ctx.createGain();
    const attack = Math.min(0.01, dur * 0.15);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.025);
  }

  private pitchJitter(base: number, amount = 0.07): number {
    return base * (1 + (Math.random() * 2 - 1) * amount);
  }

  // --- Gameplay SFX (Tuned with clear mid/upper harmonics for phone & desktop speakers) ---

  public playSwordSlash(): void {
    // Crisp air whoosh + metallic steel shimmer + punchy swing body
    this.playFilteredNoise(0.18, this.pitchJitter(2400), 680, 0.72, 0.9);
    this.playTone(this.pitchJitter(960), 380, 0.14, 'sawtooth', 0.24);
    this.playTone(this.pitchJitter(460), 175, 0.13, 'triangle', 0.34);
  }

  public playBowShot(): void {
    // Distinct bowstring twang + high arrow whistle + fletching zip
    this.playTone(this.pitchJitter(560), 210, 0.14, 'triangle', 0.42);
    this.playTone(this.pitchJitter(1520), 760, 0.11, 'sine', 0.28, 0.01);
    this.playFilteredNoise(0.11, 3000, 1100, 0.48, 1.4);
  }

  public playArcaneCast(): void {
    // Bright arcane bolt rising + crystalline harmonic chime
    this.playTone(this.pitchJitter(520), 1080, 0.22, 'sine', 0.36);
    this.playTone(this.pitchJitter(820), 420, 0.24, 'triangle', 0.28, 0.02);
    this.playTone(this.pitchJitter(1560), 1180, 0.16, 'sine', 0.18, 0.04);
  }

  public playHitImpact(isCrit = false): void {
    // Meaty mid-range crunch audible on mobile speakers + bright steel crit ring
    const base = isCrit ? 440 : 320;
    this.playTone(this.pitchJitter(base), 120, 0.13, 'sawtooth', isCrit ? 0.42 : 0.3);
    this.playFilteredNoise(0.11, isCrit ? 1900 : 1350, 420, isCrit ? 0.65 : 0.48, 1.0);
    if (isCrit) {
      this.playTone(1040, 1580, 0.16, 'sine', 0.32);
    }
  }

  public playCannonBoom(): void {
    this.playTone(this.pitchJitter(220), 62, 0.36, 'sawtooth', 0.48);
    this.playFilteredNoise(0.34, 780, 160, 0.78, 0.7);
  }

  public playIceBeam(): void {
    this.playTone(this.pitchJitter(1120), 1720, 0.18, 'sine', 0.3);
    this.playTone(this.pitchJitter(1480), 920, 0.2, 'triangle', 0.24, 0.03);
  }

  public playDash(): void {
    this.playFilteredNoise(0.18, 950, 2600, 0.56, 1.0);
    this.playTone(340, 640, 0.14, 'triangle', 0.28);
  }

  public playSpecialAbility(): void {
    this.playTone(360, 740, 0.24, 'sawtooth', 0.36);
    this.playTone(540, 1080, 0.3, 'triangle', 0.32, 0.04);
    this.playFilteredNoise(0.26, 2200, 620, 0.62, 0.9);
  }

  public playCoinCollect(): void {
    const f = this.pitchJitter(1080, 0.05);
    this.playTone(f, f * 1.32, 0.13, 'sine', 0.34);
    this.playTone(f * 1.32, f * 1.5, 0.16, 'triangle', 0.26, 0.05);
  }

  public playBuild(): void {
    this.playTone(260, 390, 0.14, 'triangle', 0.42);
    this.playTone(520, 660, 0.18, 'sine', 0.34, 0.06);
    this.playFilteredNoise(0.1, 1400, 500, 0.38, 1.2);
  }

  public playUpgrade(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.2, 'triangle', 0.32, idx * 0.055);
    });
  }

  public playChestOpen(): void {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.24, 'triangle', 0.34, idx * 0.065);
    });
  }

  public playNightBell(): void {
    this.playTone(293.66, 288, 1.5, 'triangle', 0.46);
    this.playTone(587.33, 580, 1.1, 'sine', 0.32);
    this.playTone(880, 870, 0.7, 'sine', 0.2);
  }

  public playDawnFanfare(): void {
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((n, i) => {
      this.playTone(n, n, 0.42, 'triangle', 0.32, i * 0.085);
    });
  }

  public playBossStomp(): void {
    this.playTone(185, 58, 0.44, 'sawtooth', 0.46);
    this.playFilteredNoise(0.36, 620, 140, 0.72, 0.8);
  }

  public playVictory(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.52, 0.64];
    melody.forEach((n, i) => {
      this.playTone(n, n, i === melody.length - 1 ? 0.65 : 0.22, 'triangle', 0.36, times[i]);
    });
  }

  public playDefeat(): void {
    const notes = [392.0, 349.23, 311.13, 233.08];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.96, 0.36, 'sawtooth', 0.28, i * 0.16);
    });
  }

  public dispose(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.teardownContext();
    if (this.htmlAudioEl) {
      try {
        this.htmlAudioEl.pause();
        this.htmlAudioEl.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.htmlAudioEl = null;
    }
    if (this.silentWavUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this.silentWavUrl);
      this.silentWavUrl = null;
    }
  }
}
