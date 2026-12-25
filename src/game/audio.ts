import type { GhostKind } from './types';

const MUTE_STORAGE_KEY = 'swamp_ghost_muted_v1';

// Uploaded Swamp Ghost audio assets (preserved untouched in public/assets/aistudio/)
export const MENU_MAP_MUSIC_ASSET_FILENAME = 'ana_ekran_muzigi_3d17e6a5.mp3';
export const GAMEPLAY_MUSIC_ASSET_FILENAME = 'oyun_oynama_muzigi_d62e2fdc.mp3';
export const LEVEL_COMPLETE_MUSIC_ASSET_FILENAME = 'bolum_sonu_822223f4.mp3';
export const REWARD_CHEST_SOUND_ASSET_FILENAME = 'odul_sandik_sesi_6d53187c.mp3';
export const GHOST_TAP_SOUND_ASSET_FILENAME = 'tiklama_muzigi_3e6cb75a.wav';

/**
 * Relative volume scale for `tiklama_muzigi_3e6cb75a.wav` (~30% lower than 1.0)
 * so ghost destruction taps stay crisp and audible without overpowering gameplay music.
 * Applied strictly to the ghost tap sound only; other music/SFX levels are unchanged.
 */
export const GHOST_TAP_VOLUME_SCALE = 0.7;

/**
 * Relative volume scale for the Main Screen & Map Screen background music (`menu_map`)
 * (~30% lower than 1.0) without changing gameplay music, level-complete music, chest audio, or SFX.
 */
export const MENU_MAP_MUSIC_VOLUME_SCALE = 0.7;

export function computeManagedTrackEffectiveVolume(
  track: ManagedAudioTrack,
  opts: { readonly muted: boolean; readonly musicVolume: number; readonly sfxVolume: number }
): number {
  if (opts.muted) return 0;
  const raw =
    track === 'reward_chest'
      ? opts.sfxVolume
      : track === 'menu_map'
      ? opts.musicVolume * MENU_MAP_MUSIC_VOLUME_SCALE
      : opts.musicVolume;
  return Math.max(0, Math.min(1, raw));
}

export type ActiveAudioTrack =
  | 'none'
  | 'menu_map'
  | 'gameplay'
  | 'level_complete'
  | 'reward_chest';

export type ManagedAudioTrack = Exclude<ActiveAudioTrack, 'none'>;

export const MANAGED_TRACK_FILES: Record<ManagedAudioTrack, string> = {
  menu_map: MENU_MAP_MUSIC_ASSET_FILENAME,
  gameplay: GAMEPLAY_MUSIC_ASSET_FILENAME,
  level_complete: LEVEL_COMPLETE_MUSIC_ASSET_FILENAME,
  reward_chest: REWARD_CHEST_SOUND_ASSET_FILENAME,
};

// Pentatonic semitone offsets so consecutive combo catches climb musically
const COMBO_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19];

export interface MenuMapMusicContext {
  readonly introPlaying: boolean;
  readonly activeDifficultyIntro: string | null;
  readonly hudPhase: 'title' | 'playing' | 'paused' | 'gameover';
  readonly worldMapOpen: boolean;
}

export interface ActiveMusicContext extends MenuMapMusicContext {
  /** Unique completionId active during BOTH the level-complete celebration AND LevelCompleteModal */
  readonly levelCompleteKey: string | null;
  /** True while the original Level Complete MP4 video (with its own soundtrack) is playing */
  readonly levelCompleteVideoPlaying?: boolean;
  /** True while the Reward Chest screen (Sandıklar tab / chest opening overlay) is open */
  readonly rewardChestOpen: boolean;
  /** Unique key per chest screen visit or chest opening animation (prevents duplicate triggers) */
  readonly rewardChestKey: string | null;
}

export interface ActiveMusicDecision {
  readonly track: ActiveAudioTrack;
  readonly triggerKey: string | null;
  readonly loop: boolean;
}

/**
 * Pure screen-state predicate deciding whether the Main Menu & World Map
 * background music should be active.
 * - Plays continuously on Main Menu (title) AND World Map without restarting between them.
 * - Stops cleanly during opening/difficulty intro videos and during active gameplay.
 */
export function shouldPlayMenuMapMusic(ctx: MenuMapMusicContext): boolean {
  if (ctx.introPlaying || ctx.activeDifficultyIntro !== null) {
    return false;
  }
  return ctx.hudPhase === 'title' || ctx.worldMapOpen;
}

/**
 * Authoritative priority resolver ensuring strictly ONE background/screen audio track
 * plays at any moment (zero overlap across all screens and game states).
 *
 * Priority order:
 * 1. Opening / Difficulty intro video OR original Level Complete video playing -> 'none' (all music stopped)
 * 2. Reward Chest screen active -> 'reward_chest' (plays once per visit/opening, stops on exit)
 * 3. Level Complete celebration -> 'level_complete' (plays once per completionId)
 * 4. Main Menu / World Map -> 'menu_map' (continuous loop, seamless Title <-> Map)
 * 5. Active Gameplay (playing / mid-level pause) -> 'gameplay' (continuous loop)
 * 6. Game Over -> 'none'
 */
export function resolveActiveMusicState(ctx: ActiveMusicContext): ActiveMusicDecision {
  if (
    ctx.introPlaying ||
    ctx.activeDifficultyIntro !== null ||
    ctx.levelCompleteVideoPlaying === true
  ) {
    return { track: 'none', triggerKey: null, loop: false };
  }
  if (ctx.rewardChestOpen) {
    return {
      track: 'reward_chest',
      triggerKey: ctx.rewardChestKey ?? 'reward_chest_default',
      loop: false,
    };
  }
  if (ctx.levelCompleteKey) {
    return {
      track: 'level_complete',
      triggerKey: ctx.levelCompleteKey,
      loop: false,
    };
  }
  if (ctx.hudPhase === 'title' || ctx.worldMapOpen) {
    return { track: 'menu_map', triggerKey: null, loop: true };
  }
  if (ctx.hudPhase === 'playing' || ctx.hudPhase === 'paused') {
    return { track: 'gameplay', triggerKey: null, loop: true };
  }
  return { track: 'none', triggerKey: null, loop: false };
}

export interface ChestOpenAudioGuardInput {
  readonly isCurrentlyPlaying: boolean;
  readonly hasEnded: boolean;
  readonly isAudible: boolean;
}

/**
 * Pure lifecycle decision for Reward Chest opening audio (Sec 14):
 * - Starts ONCE on first chest open.
 * - If another chest is opened while the chest track is STILL actively playing,
 *   returns 'keep_playing' (never cuts off, restarts from 0, or layers a second copy).
 * - Once the track finishes playing (`hasEnded` or not currently playing), the next
 *   chest open returns 'start_fresh' and plays cleanly from the start.
 */
export function evaluateChestOpenAudioAction(
  input: ChestOpenAudioGuardInput
): 'ignore_muted' | 'keep_playing' | 'start_fresh' {
  if (!input.isAudible) return 'ignore_muted';
  if (input.isCurrentlyPlaying && !input.hasEnded) {
    return 'keep_playing';
  }
  return 'start_fresh';
}

/**
 * Resolves a public/assets/aistudio/<filename> URL cleanly across root dev server,
 * AI Studio subpath previews, and Capacitor Android WebView builds.
 */
export function getAudioAssetUrl(filename: string, baseUrlOverride?: string): string {
  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : (import.meta as unknown as { env?: { BASE_URL?: string } })?.env?.BASE_URL ?? '/';
  const normalizedBase =
    typeof rawBase === 'string' && rawBase.length > 0
      ? rawBase.endsWith('/')
        ? rawBase
        : `${rawBase}/`
      : '/';
  return `${normalizedBase}assets/aistudio/${filename}`;
}

export function getAudioAssetCandidateUrls(
  filename: string,
  baseUrlOverride?: string
): string[] {
  const primary = getAudioAssetUrl(filename, baseUrlOverride);
  const candidates = [
    primary,
    `./assets/aistudio/${filename}`,
    `/assets/aistudio/${filename}`,
  ];
  return Array.from(new Set(candidates));
}

/**
 * Deduplicates ghost-kill tap sound triggers so every destroyed ghost plays
 * the tap sound strictly ONCE (never twice on the same ghost).
 */
export class GhostTapSoundTracker {
  private readonly triggeredKeys = new Set<string>();

  public claim(runCounter: number, ghostKey: string | number): boolean {
    const key = `${runCounter}:${ghostKey}`;
    if (this.triggeredKeys.has(key)) {
      return false;
    }
    this.triggeredKeys.add(key);
    return true;
  }

  public has(runCounter: number, ghostKey: string | number): boolean {
    return this.triggeredKeys.has(`${runCounter}:${ghostKey}`);
  }

  public clear(): void {
    this.triggeredKeys.clear();
  }
}

export interface ManagedTrackDiagnostics {
  readonly playing: boolean;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly loop: boolean;
  readonly currentTime: number;
  readonly volume: number;
  readonly muted: boolean;
  readonly instanceCount: number;
  readonly startCount: number;
  readonly src: string;
}

export interface SwampAudioDiagnostics {
  readonly activeTrack: ActiveAudioTrack;
  readonly activeTriggerKey: string | null;
  readonly concurrentPlayingTracks: number;
  readonly tracks: Record<ManagedAudioTrack, ManagedTrackDiagnostics>;
  readonly menuMusicDesired: boolean;
  readonly menuMusicPlaying: boolean;
  readonly menuMusicPaused: boolean;
  readonly menuMusicLoop: boolean;
  readonly menuMusicCurrentTime: number;
  readonly menuMusicVolume: number;
  readonly menuMusicMuted: boolean;
  readonly menuMusicInstanceCount: number;
  readonly menuMusicStartCount: number;
  readonly menuMusicPendingGesture: boolean;
  readonly menuMusicSrc: string;
  readonly ghostTapBufferLoaded: boolean;
  readonly ghostTapPlayCount: number;
  readonly activeGhostTapVoices: number;
  readonly ghostTapVolumeScale: number;
  readonly menuMapMusicVolumeScale: number;
  readonly muted: boolean;
  readonly musicVolume: number;
  readonly sfxVolume: number;
}

interface ManagedTrackSlot {
  el: HTMLAudioElement | null;
  candidateIndex: number;
  instanceCount: number;
  startCount: number;
  endedForCurrentTrigger: boolean;
}

function createEmptyTrackSlot(): ManagedTrackSlot {
  return {
    el: null,
    candidateIndex: 0,
    instanceCount: 0,
    startCount: 0,
    endedForCurrentTrigger: false,
  };
}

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
 * Hybrid audio engine for Swamp Ghost:
 * - Mutually exclusive singleton HTMLAudio tracks with strict priority:
 *   1. Main Menu & World Map (`ana_ekran_muzigi_3d17e6a5.mp3`, seamless loop)
 *   2. Active Gameplay (`oyun_oynama_muzigi_d62e2fdc.mp3`, seamless loop)
 *   3. Level Complete (`bolum_sonu_822223f4.mp3`, single trigger per level completion)
 *   4. Reward Chest (`odul_sandik_sesi_6d53187c.mp3`, single trigger per chest visit/opening)
 * - Independent zero-latency polyphonic Web Audio (+ HTMLAudio fallback) ghost tap sound
 *   (`tiklama_muzigi_3e6cb75a.wav`, balanced at 70% / -30% gain)
 * - All existing procedural Web Audio SFX preserved intact.
 */
class SwampAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private muted: boolean = readStoredMute();
  private sfxVolume = 0.85;
  private musicVolume = 0.65;
  private lastAmbientBubbleMs = 0;

  // Mutually exclusive managed HTMLAudio track slots (at most 1 instance per track)
  private readonly trackSlots: Record<ManagedAudioTrack, ManagedTrackSlot> = {
    menu_map: createEmptyTrackSlot(),
    gameplay: createEmptyTrackSlot(),
    level_complete: createEmptyTrackSlot(),
    reward_chest: createEmptyTrackSlot(),
  };
  private activeTrack: ActiveAudioTrack = 'none';
  private activeTrackLoop = false;
  private activeTriggerKey: string | null = null;
  private pendingGestureTrack: ManagedAudioTrack | null = null;
  private gestureUnlockBound = false;
  private visibilityBound = false;

  // Polyphonic Ghost Tap WAV sound state (`tiklama_muzigi_3e6cb75a.wav`)
  private ghostTapRawData: ArrayBuffer | null = null;
  private ghostTapFetchPromise: Promise<ArrayBuffer | null> | null = null;
  private ghostTapBuffer: AudioBuffer | null = null;
  private ghostTapDecoding = false;
  private ghostTapFallbackUrl: string = getAudioAssetUrl(GHOST_TAP_SOUND_ASSET_FILENAME);
  private ghostTapPlayCount = 0;
  private activeGhostTapVoices = 0;
  private readonly activeFallbackTapEls = new Set<HTMLAudioElement>();

  private getEffectiveTrackVolume(track: ManagedAudioTrack): number {
    return computeManagedTrackEffectiveVolume(track, {
      muted: this.muted,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
    });
  }

  private isTrackAudible(track: ManagedAudioTrack): boolean {
    return this.getEffectiveTrackVolume(track) > 0.001;
  }

  private readonly handleGestureUnlock = (): void => {
    this.unlock();
    const track = this.activeTrack;
    if (track !== 'none' && this.isTrackAudible(track)) {
      const slot = this.trackSlots[track];
      if (!slot.endedForCurrentTrigger) {
        this.pendingGestureTrack = null;
        this.tryPlayTrack(track, this.activeTrackLoop);
      }
    }
    if (this.pendingGestureTrack === null) {
      this.unbindGestureUnlock();
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      for (const key of Object.keys(this.trackSlots) as ManagedAudioTrack[]) {
        const el = this.trackSlots[key].el;
        if (el && !el.paused) {
          el.pause();
        }
      }
      return;
    }

    const track = this.activeTrack;
    if (track !== 'none' && this.isTrackAudible(track)) {
      const slot = this.trackSlots[track];
      if (!slot.endedForCurrentTrigger) {
        this.tryPlayTrack(track, this.activeTrackLoop);
      }
    }
  };

  private bindGestureUnlock(): void {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = true;
    window.addEventListener('pointerdown', this.handleGestureUnlock, { passive: true, capture: true });
    window.addEventListener('touchstart', this.handleGestureUnlock, { passive: true, capture: true });
    window.addEventListener('keydown', this.handleGestureUnlock, { passive: true, capture: true });
  }

  private unbindGestureUnlock(): void {
    if (!this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = false;
    window.removeEventListener('pointerdown', this.handleGestureUnlock, true);
    window.removeEventListener('touchstart', this.handleGestureUnlock, true);
    window.removeEventListener('keydown', this.handleGestureUnlock, true);
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private ensureTrackElement(track: ManagedAudioTrack, loop: boolean): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    const slot = this.trackSlots[track];
    if (!slot.el) {
      const filename = MANAGED_TRACK_FILES[track];
      const candidates = getAudioAssetCandidateUrls(filename);
      slot.candidateIndex = 0;
      const el = new Audio(candidates[0]);
      el.loop = loop;
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      const vol = this.getEffectiveTrackVolume(track);
      el.volume = vol;
      el.muted = vol <= 0.001;
      el.addEventListener('ended', () => {
        if (!el.loop && (this.activeTrack === track || track === 'reward_chest')) {
          slot.endedForCurrentTrigger = true;
        }
      });
      el.addEventListener('error', () => {
        const nextIdx = slot.candidateIndex + 1;
        if (nextIdx < candidates.length) {
          slot.candidateIndex = nextIdx;
          el.src = candidates[nextIdx];
          el.load();
          if (
            this.activeTrack === track &&
            !slot.endedForCurrentTrigger &&
            this.isTrackAudible(track)
          ) {
            this.tryPlayTrack(track, this.activeTrackLoop);
          }
        }
      });
      slot.el = el;
      slot.instanceCount = 1;
      this.bindVisibilityListener();
    } else {
      slot.el.loop = loop;
    }
    return slot.el;
  }

  private stopTrack(track: ManagedAudioTrack): void {
    const slot = this.trackSlots[track];
    slot.endedForCurrentTrigger = false;
    if (this.pendingGestureTrack === track) {
      this.pendingGestureTrack = null;
    }
    const el = slot.el;
    if (!el) return;
    if (!el.paused) {
      el.pause();
    }
    try {
      el.currentTime = 0;
    } catch {
      // Ignore seek errors on unloaded media
    }
  }

  private stopAllTracksExcept(keepTrack: ActiveAudioTrack): void {
    for (const key of Object.keys(this.trackSlots) as ManagedAudioTrack[]) {
      // Keep reward_chest independent when Main Menu / World Map music stays active
      if (key === 'reward_chest' && keepTrack === 'menu_map') {
        continue;
      }
      if (key !== keepTrack) {
        this.stopTrack(key);
      }
    }
  }

  private syncActiveTrackVolume(): void {
    for (const key of Object.keys(this.trackSlots) as ManagedAudioTrack[]) {
      const slot = this.trackSlots[key];
      const el = slot.el;
      if (!el) continue;

      // Independent reward_chest overlay channel: sync SFX volume without stopping it during menu_map
      if (key === 'reward_chest' && this.activeTrack !== 'reward_chest') {
        const chestVol = this.getEffectiveTrackVolume('reward_chest');
        const chestAudible = chestVol > 0.001;
        el.volume = chestAudible ? chestVol : 0;
        el.muted = !chestAudible;
        if (!chestAudible && !el.paused) {
          el.pause();
        }
        continue;
      }

      if (key !== this.activeTrack) {
        if (!el.paused) {
          el.pause();
        }
        el.muted = true;
        el.volume = 0;
        continue;
      }

      const vol = this.getEffectiveTrackVolume(key);
      const audible = vol > 0.001;
      el.volume = audible ? vol : 0;
      el.muted = !audible;

      if (!audible) {
        if (!el.paused) {
          el.pause();
        }
      } else if (
        el.paused &&
        !slot.endedForCurrentTrigger &&
        (typeof document === 'undefined' || !document.hidden)
      ) {
        this.tryPlayTrack(key, this.activeTrackLoop);
      }
    }
  }

  private syncFallbackTapVolumes(): void {
    const audible = !this.muted && this.sfxVolume > 0.001;
    const tapVolume = audible
      ? Math.max(0, Math.min(1, this.sfxVolume * GHOST_TAP_VOLUME_SCALE))
      : 0;
    for (const el of this.activeFallbackTapEls) {
      el.volume = tapVolume;
      el.muted = !audible;
    }
  }

  private tryPlayTrack(track: ManagedAudioTrack, loop: boolean): void {
    if (this.activeTrack !== track) return;
    const slot = this.trackSlots[track];
    if (slot.endedForCurrentTrigger) return;
    const vol = this.getEffectiveTrackVolume(track);
    if (vol <= 0.001) return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const el = this.ensureTrackElement(track, loop);
    if (!el || !el.paused) return;

    el.loop = loop;
    el.volume = vol;
    el.muted = false;

    const capturedTriggerKey = this.activeTriggerKey;
    try {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (
              this.activeTrack !== track ||
              this.activeTriggerKey !== capturedTriggerKey ||
              !this.isTrackAudible(track)
            ) {
              el.pause();
              if (this.activeTrack !== track) {
                try {
                  el.currentTime = 0;
                } catch {
                  // Ignore seek errors
                }
              }
              return;
            }
            if (this.pendingGestureTrack === track) {
              this.pendingGestureTrack = null;
              this.unbindGestureUnlock();
            }
          })
          .catch(() => {
            if (this.activeTrack === track && !slot.endedForCurrentTrigger) {
              this.pendingGestureTrack = track;
              this.bindGestureUnlock();
            }
          });
      }
    } catch {
      if (this.activeTrack === track && !slot.endedForCurrentTrigger) {
        this.pendingGestureTrack = track;
        this.bindGestureUnlock();
      }
    }
  }

  /**
   * Synchronizes the single active screen/game audio track with strict mutual exclusion.
   * - Stops every non-active track immediately so tracks can never overlap.
   * - Preserves seamless playback position when staying on the same looping track
   *   (e.g. Title <-> World Map, or tapping ghosts during active gameplay).
   * - Guarantees strictly once-per-trigger playback for one-shot tracks
   *   ('level_complete' and 'reward_chest') keyed by `decision.triggerKey`.
   */
  public syncMusicState(decision: ActiveMusicDecision): void {
    const nextTrack = decision.track;

    if (nextTrack === 'none') {
      this.activeTrack = 'none';
      this.activeTrackLoop = false;
      this.activeTriggerKey = null;
      this.pendingGestureTrack = null;
      this.unbindGestureUnlock();
      this.stopAllTracksExcept('none');
      return;
    }

    // Stop any other tracks immediately to prevent overlap
    this.stopAllTracksExcept(nextTrack);

    const isSameTrack = this.activeTrack === nextTrack;
    const isSameTrigger = decision.loop
      ? isSameTrack
      : isSameTrack && this.activeTriggerKey === decision.triggerKey;

    if (isSameTrigger) {
      // Already active for this screen / completion / chest opening: never restart or duplicate
      this.activeTrackLoop = decision.loop;
      this.syncActiveTrackVolume();
      return;
    }

    // Starting a new track or a fresh one-shot trigger (new level completion / new chest open)
    const slot = this.trackSlots[nextTrack];
    this.activeTrack = nextTrack;
    this.activeTrackLoop = decision.loop;
    this.activeTriggerKey = decision.triggerKey;
    slot.endedForCurrentTrigger = false;
    slot.startCount += 1;

    const el = this.ensureTrackElement(nextTrack, decision.loop);
    if (el) {
      if (!el.paused) {
        el.pause();
      }
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors on unloaded media
      }
      const vol = this.getEffectiveTrackVolume(nextTrack);
      el.loop = decision.loop;
      el.volume = vol;
      el.muted = vol <= 0.001;
      if (vol > 0.001) {
        this.tryPlayTrack(nextTrack, decision.loop);
      }
    }
  }

  /**
   * Independent Reward Chest opening music trigger (Sec 14):
   * - Starts ONCE on first chest open (`odul_sandik_sesi_6d53187c.mp3`).
   * - While still actively playing, consecutive chest opens do NOT cut off, restart from 0,
   *   or stack a second audio instance.
   * - Once finished, the next chest open starts cleanly from 0.
   * - Completely independent of Main Menu / World Map music (`menu_map` never pauses,
   *   restarts, or changes volume).
   */
  public triggerChestOpenMusic(_triggerKey?: string): boolean {
    const slot = this.trackSlots.reward_chest;
    const existingEl = slot.el;
    const isCurrentlyPlaying = Boolean(
      existingEl && !existingEl.paused && !existingEl.ended && !slot.endedForCurrentTrigger
    );
    const hasEnded = Boolean(slot.endedForCurrentTrigger || existingEl?.ended);
    const vol = this.getEffectiveTrackVolume('reward_chest');
    const action = evaluateChestOpenAudioAction({
      isCurrentlyPlaying,
      hasEnded,
      isAudible: vol > 0.001,
    });
    if (action !== 'start_fresh') {
      return false;
    }

    const el = this.ensureTrackElement('reward_chest', false);
    if (!el) return false;
    slot.endedForCurrentTrigger = false;
    slot.startCount += 1;
    el.loop = false;
    el.volume = vol;
    el.muted = false;
    try {
      el.currentTime = 0;
    } catch {
      // Ignore seek errors on unloaded media
    }
    try {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Ignore autoplay restriction; gesture triggered chest open
        });
      }
    } catch {
      // Ignore playback exception safely
    }
    return true;
  }

  /**
   * Stops ONLY the independent chest opening track cleanly when leaving the Chest screen.
   * Never pauses, restarts, or alters volume of Main Menu / World Map music.
   */
  public stopChestOpenMusic(): void {
    this.stopTrack('reward_chest');
  }

  /**
   * Backward-compatible helper for activating/stopping Main Menu & World Map music.
   */
  public setMenuMusicActive(active: boolean): void {
    if (active) {
      this.syncMusicState({ track: 'menu_map', triggerKey: null, loop: true });
    } else if (this.activeTrack === 'menu_map') {
      this.syncMusicState({ track: 'none', triggerKey: null, loop: false });
    }
  }

  /**
   * Preloads `tiklama_muzigi_3e6cb75a.wav` into memory so the very first ghost tap
   * starts immediately with zero network delay.
   */
  public preloadGhostTapSound(): void {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    if (this.ghostTapRawData) {
      this.decodeGhostTapBufferIfPossible();
      return;
    }
    if (this.ghostTapFetchPromise) return;

    const candidates = getAudioAssetCandidateUrls(GHOST_TAP_SOUND_ASSET_FILENAME);
    this.ghostTapFetchPromise = (async () => {
      for (const url of candidates) {
        try {
          const resp = await fetch(url);
          if (!resp.ok) continue;
          const buf = await resp.arrayBuffer();
          if (buf && buf.byteLength > 0) {
            this.ghostTapRawData = buf;
            this.ghostTapFallbackUrl = url;
            this.decodeGhostTapBufferIfPossible();
            return buf;
          }
        } catch {
          // Try next candidate URL
        }
      }
      return null;
    })();
  }

  private decodeGhostTapBufferIfPossible(): void {
    if (this.ghostTapBuffer || this.ghostTapDecoding || !this.ghostTapRawData || !this.ctx) {
      return;
    }
    this.ghostTapDecoding = true;
    const copy = this.ghostTapRawData.slice(0);
    this.ctx
      .decodeAudioData(copy)
      .then((decoded) => {
        this.ghostTapBuffer = decoded;
      })
      .catch(() => {
        // Fallback HTMLAudio path handles playback if Web Audio decoding fails
      })
      .finally(() => {
        this.ghostTapDecoding = false;
      });
  }

  /**
   * Plays `tiklama_muzigi_3e6cb75a.wav` cleanly once per destroyed ghost,
   * independently of background gameplay music (never interrupts or restarts music).
   * Scaled by `GHOST_TAP_VOLUME_SCALE` (0.7, ~30% quieter) so it stays crisp
   * without overpowering the background gameplay track.
   */
  public playGhostTapSound(): void {
    if (this.muted || this.sfxVolume <= 0.001) {
      return;
    }

    this.ghostTapPlayCount += 1;
    this.preloadGhostTapSound();

    const ctx = this.ensureContext();
    if (ctx) {
      if (this.ghostTapBuffer) {
        try {
          const source = ctx.createBufferSource();
          const voiceGain = ctx.createGain();
          source.buffer = this.ghostTapBuffer;
          // 30% quieter baseline (`GHOST_TAP_VOLUME_SCALE = 0.7`), with gentle burst headroom
          const voiceLevel =
            this.activeGhostTapVoices >= 6
              ? GHOST_TAP_VOLUME_SCALE * 0.8
              : GHOST_TAP_VOLUME_SCALE;
          voiceGain.gain.setValueAtTime(voiceLevel, ctx.currentTime);
          source.connect(voiceGain);
          voiceGain.connect(this.getSfxDestination(ctx));
          this.activeGhostTapVoices += 1;
          source.onended = () => {
            this.activeGhostTapVoices = Math.max(0, this.activeGhostTapVoices - 1);
            try {
              source.disconnect();
              voiceGain.disconnect();
            } catch {
              // Ignore already-disconnected nodes
            }
          };
          source.start(0);
          return;
        } catch {
          // Fall through to HTMLAudio pool fallback
        }
      } else {
        this.decodeGhostTapBufferIfPossible();
      }
    }

    // Bounded polyphonic HTMLAudioElement fallback (plays full clip, self-cleans on end)
    if (typeof Audio !== 'undefined') {
      if (this.activeFallbackTapEls.size >= 8) {
        const oldest = this.activeFallbackTapEls.values().next().value;
        if (oldest) {
          oldest.pause();
          this.activeFallbackTapEls.delete(oldest);
        }
      }
      const el = new Audio(this.ghostTapFallbackUrl);
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      el.volume = Math.max(0, Math.min(1, this.sfxVolume * GHOST_TAP_VOLUME_SCALE));
      el.muted = false;
      this.activeFallbackTapEls.add(el);
      this.activeGhostTapVoices += 1;

      const cleanup = () => {
        if (this.activeFallbackTapEls.delete(el)) {
          this.activeGhostTapVoices = Math.max(0, this.activeGhostTapVoices - 1);
        }
      };
      el.addEventListener('ended', cleanup, { once: true });
      el.addEventListener('error', cleanup, { once: true });

      try {
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(cleanup);
        }
      } catch {
        cleanup();
      }
    }
  }

  private buildTrackDiagnostics(track: ManagedAudioTrack): ManagedTrackDiagnostics {
    const slot = this.trackSlots[track];
    const el = slot.el;
    return {
      playing: Boolean(el && !el.paused && !el.ended),
      paused: el ? el.paused : true,
      ended: el ? el.ended : false,
      loop: el ? el.loop : false,
      currentTime: el ? Number(el.currentTime.toFixed(3)) : 0,
      volume: el ? Number(el.volume.toFixed(3)) : 0,
      muted: el ? el.muted : this.muted,
      instanceCount: slot.instanceCount,
      startCount: slot.startCount,
      src: el ? el.src : '',
    };
  }

  public getDiagnostics(): SwampAudioDiagnostics {
    const tracks: Record<ManagedAudioTrack, ManagedTrackDiagnostics> = {
      menu_map: this.buildTrackDiagnostics('menu_map'),
      gameplay: this.buildTrackDiagnostics('gameplay'),
      level_complete: this.buildTrackDiagnostics('level_complete'),
      reward_chest: this.buildTrackDiagnostics('reward_chest'),
    };
    const concurrentPlayingTracks = (Object.values(tracks) as ManagedTrackDiagnostics[]).filter(
      (t) => t.playing
    ).length;
    const menu = tracks.menu_map;

    return {
      activeTrack: this.activeTrack,
      activeTriggerKey: this.activeTriggerKey,
      concurrentPlayingTracks,
      tracks,
      menuMusicDesired: this.activeTrack === 'menu_map',
      menuMusicPlaying: menu.playing,
      menuMusicPaused: menu.paused,
      menuMusicLoop: menu.loop,
      menuMusicCurrentTime: menu.currentTime,
      menuMusicVolume: menu.volume,
      menuMusicMuted: menu.muted,
      menuMusicInstanceCount: menu.instanceCount,
      menuMusicStartCount: menu.startCount,
      menuMusicPendingGesture: this.pendingGestureTrack === 'menu_map',
      menuMusicSrc: menu.src,
      ghostTapBufferLoaded: Boolean(this.ghostTapBuffer),
      ghostTapPlayCount: this.ghostTapPlayCount,
      activeGhostTapVoices: this.activeGhostTapVoices,
      ghostTapVolumeScale: GHOST_TAP_VOLUME_SCALE,
      menuMapMusicVolumeScale: MENU_MAP_MUSIC_VOLUME_SCALE,
      muted: this.muted,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
    };
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    writeStoredMute(muted);
    this.syncBusGains();
    this.syncActiveTrackVolume();
    this.syncFallbackTapVolumes();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(volume01: number): void {
    const clamped = Number.isFinite(volume01) ? Math.max(0, Math.min(1, volume01)) : 0.85;
    this.sfxVolume = clamped;
    this.syncBusGains();
    this.syncActiveTrackVolume();
    this.syncFallbackTapVolumes();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicVolume(volume01: number): void {
    const clamped = Number.isFinite(volume01) ? Math.max(0, Math.min(1, volume01)) : 0.65;
    this.musicVolume = clamped;
    this.syncBusGains();
    this.syncActiveTrackVolume();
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
    this.syncActiveTrackVolume();
    this.syncFallbackTapVolumes();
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
    this.decodeGhostTapBufferIfPossible();
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
    this.preloadGhostTapSound();
    const track = this.activeTrack;
    if (track !== 'none' && this.isTrackAudible(track)) {
      const slot = this.trackSlots[track];
      if (!slot.endedForCurrentTrigger) {
        this.tryPlayTrack(track, this.activeTrackLoop);
      }
    }
  }

  private lastBubbleSfxMs = 0;
  private lastGhostEmergeSfxMs = 0;
  private lastGhostBurstSfxMs = 0;

  /**
   * 1a. Pre-emergence thick swamp bubble bloop-pop.
   */
  public playBubble(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastBubbleSfxMs < 35) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lastBubbleSfxMs = nowMs;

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
    const nowMs = Date.now();
    if (kind !== 'rare' && nowMs - this.lastGhostEmergeSfxMs < 35) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lastGhostEmergeSfxMs = nowMs;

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
    const nowMs = Date.now();
    if (nowMs - this.lastGhostBurstSfxMs < 35) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lastGhostBurstSfxMs = nowMs;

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
