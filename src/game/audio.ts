import type { GhostKind } from './types';

const MUTE_STORAGE_KEY = 'swamp_ghost_muted_v1';

// Pentatonic semitone offsets so consecutive combo catches climb musically
const COMBO_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19];

function readStoredMute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredMute(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage restrictions
  }
}

/**
 * Cute-yet-spooky procedural Web Audio synthesizer for Swamp Ghost.
 * Covers all 6 core soundscapes with zero external audio assets and mobile-friendly node counts:
 * 1. Swamp bubble (pre-rise & soft ambient bog bloop)
 * 2. Ghost emergence (species-tuned ghostly glide + parting whoosh)
 * 3. Ghost catch (jelly squash + musical combo-climbing chime)
 * 4. Ghost sinking / splashdown (wet fall-back plunge & eerie uncaught sink)
 * 5. Level transition (warm haunted celesta fanfare)
 * 6. Game over (atmospheric descending twilight cadence)
 */
class SwampAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private muted: boolean = readStoredMute();
  private sfxVolume = 0.85;
  private musicVolume = 0.65;
  private lastAmbientBubbleMs = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    writeStoredMute(muted);
    this.syncBusGains();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(volume01: number): void {
    const clamped = Number.isFinite(volume01) ? Math.max(0, Math.min(1, volume01)) : 0.85;
    this.sfxVolume = clamped;
    this.syncBusGains();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicVolume(volume01: number): void {
    const clamped = Number.isFinite(volume01) ? Math.max(0, Math.min(1, volume01)) : 0.65;
    this.musicVolume = clamped;
    this.syncBusGains();
  }

  private syncBusGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, now, 0.015);
    }
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.muted ? 0 : this.musicVolume, now, 0.02);
    }
  }

  private getSfxDestination(ctx: AudioContext): AudioNode {
    if (!this.sfxBus) {
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.muted ? 0 : this.sfxVolume;
      this.sfxBus.connect(ctx.destination);
    }
    return this.sfxBus;
  }

  private getMusicDestination(ctx: AudioContext): AudioNode {
    if (!this.musicBus) {
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.muted ? 0 : this.musicVolume;
      this.musicBus.connect(ctx.destination);
    }
    return this.musicBus;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    writeStoredMute(this.muted);
    this.syncBusGains();
    if (!this.muted) {
      this.unlock();
      this.playBubble();
    }
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  /**
   * 1a. Pre-emergence thick swamp bubble bloop-pop.
   */
  public playBubble(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchVar = 0.9 + Math.random() * 0.22;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(360 * pitchVar, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(520 * pitchVar, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);

    osc.connect(gain);
    gain.connect(this.getSfxDestination(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * 1b. Very soft, throttled ambient swamp bubble pop for living bog atmosphere.
   */
  public playAmbientBubblePop(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastAmbientBubbleMs < 1800) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    this.lastAmbientBubbleMs = nowMs;

    const now = ctx.currentTime;
    const pitchVar = 0.85 + Math.random() * 0.3;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190 * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(420 * pitchVar, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.024, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    if (this.musicVolume <= 0.001) return;
    osc.connect(gain);
    gain.connect(this.getMusicDestination(ctx));
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * 2. Cute-spooky ghost emergence glide ("ooo-woop!") tailored to each species.
   */
  public playGhostEmerge(kind: GhostKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchVar = 0.95 + Math.random() * 0.1;

    const profile: Record<GhostKind, { start: number; peak: number; dur: number; type: OscillatorType }> = {
      normal: { start: 260, peak: 440, dur: 0.22, type: 'sine' },
      small: { start: 390, peak: 690, dur: 0.17, type: 'sine' },
      tall: { start: 210, peak: 340, dur: 0.28, type: 'triangle' },
      fat: { start: 135, peak: 245, dur: 0.26, type: 'sine' },
      approacher: { start: 300, peak: 720, dur: 0.2, type: 'triangle' },
      rare: { start: 392, peak: 659.25, dur: 0.3, type: 'triangle' },
      giant: { start: 96, peak: 172, dur: 0.34, type: 'sine' },
      scary: { start: 185, peak: 330, dur: 0.24, type: 'sawtooth' },
      scholar: { start: 320, peak: 520, dur: 0.24, type: 'triangle' },
      fiery: { start: 360, peak: 680, dur: 0.19, type: 'sawtooth' },
      prankster: { start: 440, peak: 760, dur: 0.16, type: 'sine' },
      wealthy: { start: 523.25, peak: 880, dur: 0.26, type: 'triangle' },
      angry_boss: { start: 165, peak: 310, dur: 0.34, type: 'sawtooth' },
      poison_balloon: { start: 210, peak: 420, dur: 0.32, type: 'triangle' },
      swamp_monster: { start: 78, peak: 148, dur: 0.42, type: 'sine' },
    };
    const p = profile[kind] ?? profile.normal;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = p.type;
    osc.frequency.setValueAtTime(p.start * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(p.peak * pitchVar, now + p.dur * 0.72);
    osc.frequency.exponentialRampToValueAtTime(p.peak * 0.92 * pitchVar, now + p.dur);

    // Gentle ghostly vibrato for cute-spooky charm
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(kind === 'approacher' ? 15 : 9, now);
    lfoGain.gain.setValueAtTime(kind === 'fat' ? 8 : 14, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(kind === 'rare' ? 0.068 : 0.052, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur + 0.04);

    osc.connect(gain);
    gain.connect(this.getSfxDestination(ctx));
    osc.start(now);
    lfo.start(now);
    osc.stop(now + p.dur + 0.05);
    lfo.stop(now + p.dur + 0.05);

    // Extra twinkling sparkle when the Rare King Ghost appears
    if (kind === 'rare') {
      const spark = ctx.createOscillator();
      const sparkGain = ctx.createGain();
      spark.type = 'sine';
      spark.frequency.setValueAtTime(880, now + 0.06);
      spark.frequency.exponentialRampToValueAtTime(1174.66, now + 0.24);
      sparkGain.gain.setValueAtTime(0.001, now + 0.06);
      sparkGain.gain.linearRampToValueAtTime(0.05, now + 0.09);
      sparkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      spark.connect(sparkGain);
      sparkGain.connect(this.getSfxDestination(ctx));
      spark.start(now + 0.06);
      spark.stop(now + 0.29);
    }
  }

  /**
   * 3. Tactile jelly-squash + musical combo-escalating catch chime.
   */
  public playGhostCatch(kind: GhostKind, combo = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const semitone =
      COMBO_SEMITONES[Math.min(COMBO_SEMITONES.length - 1, Math.max(0, combo - 1))];
    const comboMult = Math.pow(2, semitone / 12);

    const freqMap: Record<GhostKind, number> = {
      normal: 420,
      small: 540,
      tall: 350,
      fat: 270,
      approacher: 570,
      rare: 523.25,
      giant: 196,
      scary: 311,
      scholar: 494,
      fiery: 587,
      prankster: 659,
      wealthy: 784,
      angry_boss: 262,
      poison_balloon: 311,
      swamp_monster: 165,
    };
    const baseFreq = (freqMap[kind] ?? 420) * comboMult;

    // Layer A: Squishy jelly "boing-squelch" impact
    const squish = ctx.createOscillator();
    const squishGain = ctx.createGain();
    squish.type = 'sine';
    squish.frequency.setValueAtTime(kind === 'fat' ? 210 : 290, now);
    squish.frequency.exponentialRampToValueAtTime(kind === 'fat' ? 92 : 135, now + 0.055);
    squish.frequency.exponentialRampToValueAtTime(kind === 'fat' ? 170 : 240, now + 0.095);
    squishGain.gain.setValueAtTime(0.001, now);
    squishGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    squishGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    squish.connect(squishGain);
    squishGain.connect(this.getSfxDestination(ctx));
    squish.start(now);
    squish.stop(now + 0.12);

    // Layer B: Crisp cute-spooky harmonic pop chime climbing with combo
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'fat' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(
      baseFreq * (kind === 'approacher' || kind === 'small' ? 1.48 : 1.33),
      now + 0.065
    );
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.135, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.getSfxDestination(ctx));
    osc.start(now);
    osc.stop(now + 0.25);

    // Layer C: Extra harmonic overtone ping on 3x+ COMBO streaks or Rare Ghost
    if (combo >= 3 || kind === 'rare') {
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'triangle';
      const startFreq = kind === 'rare' ? 783.99 * Math.min(1.5, comboMult) : baseFreq * 1.5;
      shimmer.frequency.setValueAtTime(startFreq, now + 0.045);
      shimmer.frequency.exponentialRampToValueAtTime(startFreq * 1.25, now + 0.19);
      shimmerGain.gain.setValueAtTime(0.001, now + 0.045);
      shimmerGain.gain.linearRampToValueAtTime(kind === 'rare' ? 0.1 : 0.07, now + 0.068);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(this.getSfxDestination(ctx));
      shimmer.start(now + 0.045);
      shimmer.stop(now + 0.28);
    }
  }

  /**
   * 3b. Soft ectoplasm pop right as the squashed ghost bursts.
   */
  public playGhostBurst(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchVar = 0.92 + Math.random() * 0.16;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(480 * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.1);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.getSfxDestination(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * 4a. Wet swamp splashdown + suction blub when a squashed ghost falls back into the bog.
   */
  public playGhostSplashdown(kind: GhostKind): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const isHeavy = kind === 'fat' || kind === 'rare';

    // Low wet plunge thump
    const plop = ctx.createOscillator();
    const plopGain = ctx.createGain();
    plop.type = 'sine';
    plop.frequency.setValueAtTime(isHeavy ? 175 : 230, now);
    plop.frequency.exponentialRampToValueAtTime(isHeavy ? 58 : 82, now + 0.14);
    plop.frequency.exponentialRampToValueAtTime(isHeavy ? 120 : 155, now + 0.2);

    plopGain.gain.setValueAtTime(0.001, now);
    plopGain.gain.linearRampToValueAtTime(isHeavy ? 0.12 : 0.085, now + 0.018);
    plopGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    plop.connect(plopGain);
    plopGain.connect(this.getSfxDestination(ctx));
    plop.start(now);
    plop.stop(now + 0.23);
  }

  /**
   * 4b. Eerie hollow descending "wooo-glub" when an uncaught ghost sinks back into the swamp.
   */
  public playGhostSink(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(128, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(86, now + 0.3);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(this.getSfxDestination(ctx));
    osc.start(now);
    osc.stop(now + 0.33);
  }

  /**
   * Subtle water ripple tap when tapping empty swamp surface.
   */
  public playWaterMiss(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.getSfxDestination(ctx));
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playStart(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [329.63, 440, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.072, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.getSfxDestination(ctx));
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }

  /**
   * 5. Cute-spooky ascending celesta/chime fanfare for level transitions.
   */
  public playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.07;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      harm.type = 'sine';
      harm.frequency.setValueAtTime(freq * 2, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.095 : 0.075, start + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (idx === notes.length - 1 ? 0.42 : 0.26));

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.22, start);

      osc.connect(gain);
      harm.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(this.getSfxDestination(ctx));

      osc.start(start);
      harm.start(start);
      osc.stop(start + 0.44);
      harm.stop(start + 0.44);
    });
  }

  /**
   * 6. Atmospheric, mildly spooky yet warm descending cadence for Game Over.
   */
  public playRoundEnd(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [440, 392.0, 329.63, 261.63];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.11;
      const dur = idx === notes.length - 1 ? 0.55 : 0.28;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.082, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.35, start);

      osc.connect(gain);
      sub.connect(subGain);
      subGain.connect(gain);
      gain.connect(this.getSfxDestination(ctx));

      osc.start(start);
      sub.start(start);
      osc.stop(start + dur + 0.03);
      sub.stop(start + dur + 0.03);
    });
  }

  /**
   * 7. Deep resonant Swamp King arrival rumble + royal chime when a Boss emerges from afar.
   */
  public playBossEmerge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(115, now);
    bass.frequency.exponentialRampToValueAtTime(72, now + 0.48);
    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(0.11, now + 0.06);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    bass.connect(bassGain);
    bassGain.connect(this.getSfxDestination(ctx));
    bass.start(now);
    bass.stop(now + 0.58);

    const horn = ctx.createOscillator();
    const hornGain = ctx.createGain();
    horn.type = 'sine';
    horn.frequency.setValueAtTime(220, now + 0.08);
    horn.frequency.exponentialRampToValueAtTime(293.66, now + 0.36);
    hornGain.gain.setValueAtTime(0.001, now + 0.08);
    hornGain.gain.linearRampToValueAtTime(0.075, now + 0.14);
    hornGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    horn.connect(hornGain);
    hornGain.connect(this.getSfxDestination(ctx));
    horn.start(now + 0.08);
    horn.stop(now + 0.54);
  }

  /**
   * 8. Punchy tactile impact thump + tension-climbing chime on each non-lethal Boss hit.
   */
  public playBossHit(hpRemaining: number, maxHp: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dmgFrac = 1 - Math.max(0, Math.min(1, hpRemaining / Math.max(1, maxHp)));

    // Heavy bass impact thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(195 + dmgFrac * 55, now);
    thud.frequency.exponentialRampToValueAtTime(72, now + 0.11);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thud.connect(thudGain);
    thudGain.connect(this.getSfxDestination(ctx));
    thud.start(now);
    thud.stop(now + 0.15);

    // Crisp harmonic hit confirmation climbing in pitch as Boss HP gets closer to 0
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    const baseFreq = 330 * Math.pow(2, (dmgFrac * 9) / 12);
    ping.frequency.setValueAtTime(baseFreq, now + 0.01);
    ping.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.085);
    pingGain.gain.setValueAtTime(0.001, now + 0.01);
    pingGain.gain.linearRampToValueAtTime(0.1, now + 0.024);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    ping.connect(pingGain);
    pingGain.connect(this.getSfxDestination(ctx));
    ping.start(now + 0.01);
    ping.stop(now + 0.2);
  }

  /**
   * 9. Triumphant Boss Defeated fanfare + deep swamp splashdown resonance.
   */
  public playBossDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [329.63, 392.0, 493.88, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.068;
      const dur = idx === notes.length - 1 ? 0.56 : 0.26;
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.11 : 0.085, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(this.getSfxDestination(ctx));
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });
  }

  /**
   * 10. Crisp metallic gold coin chime when tapping a swamp Gold Drop.
   */
  public playCollectGold(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [987.77, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.getSfxDestination(ctx));
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  /**
   * 11. Warm radiant heart-chime arpeggio when collecting a very rare +1 Life drop.
   */
  public playCollectLife(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.062;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.115, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(this.getSfxDestination(ctx));
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  /**
   * 12. Uplifting second-chance revive chord after confirmed rewarded ad or extra-life revive.
   */
  public playRevive(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.05;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.095, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
      osc.connect(gain);
      gain.connect(this.getSfxDestination(ctx));
      osc.start(start);
      osc.stop(start + 0.4);
    });
  }
}

export const swampAudio = new SwampAudioEngine();
