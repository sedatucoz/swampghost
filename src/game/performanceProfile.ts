// ============================================================================
// Swamp Ghost Adaptive Device Performance Profile System
// ============================================================================
// Automatically detects device hardware capabilities and monitors live runtime
// frame stability to select between 3 visual performance profiles:
//   - 'high'     (Yüksek Performans): 60 FPS target, sharp DPR, full VFX
//   - 'balanced' (Dengeli):           50 FPS target, moderate DPR, tuned VFX
//   - 'eco'      (Tasarruflu):        30 FPS target, 1x DPR, lightweight VFX
//
// Design guarantees:
//   1. Strictly affects ONLY rendering, canvas resolution (DPR), particle/glow
//      density, and frame-redraw pacing. NEVER changes gameplay timers, ghost
//      speeds, Boss HP, tap requirements, score, combo, or difficulty balance.
//   2. Default settings mode is 'auto' (Otomatik).
//   3. Selecting a manual profile ('high' | 'balanced' | 'eco') locks the active
//      profile and disables automatic runtime downgrades/upgrades until the
//      player explicitly switches back to 'auto'.
//   4. Hysteresis & cooldown timers prevent rapid profile oscillation/flicker.
// ============================================================================

export type PerformanceProfileId = 'high' | 'balanced' | 'eco';
export type PerformanceProfileMode = 'auto' | PerformanceProfileId;

export interface PerformanceProfileSpec {
  readonly id: PerformanceProfileId;
  readonly label: string;
  readonly shortDescription: string;
  /** Target visual redraw frame rate */
  readonly targetFps: number;
  /** Minimum ms between canvas redraws (0 = full native rAF cadence) */
  readonly minFrameIntervalMs: number;
  /** Maximum backing store devicePixelRatio cap */
  readonly maxDpr: number;
  /** Multiplier for particle & burst render density (0..1) */
  readonly particleScale: number;
  /** Multiplier for ambient background swamp bubbles/ripples (0..1) */
  readonly ambientEffectScale: number;
  /** Enables expensive shadowBlur / extra multi-pass glow layers */
  readonly enableHeavyGlow: boolean;
  /** Enables secondary water ripple rings */
  readonly enableSecondaryRipples: boolean;
  /** Offscreen static scenery cache refresh rate in Hz (0 = live redraw every frame) */
  readonly sceneryCacheFps: number;
}

export const PERFORMANCE_PROFILES: Readonly<
  Record<PerformanceProfileId, PerformanceProfileSpec>
> = Object.freeze({
  high: Object.freeze({
    id: 'high',
    label: 'Yüksek Performans',
    shortDescription: 'En akıcı animasyonlar, yüksek çözünürlük ve tam görsel efektler',
    targetFps: 60,
    minFrameIntervalMs: 0,
    maxDpr: 2.0,
    particleScale: 1.0,
    ambientEffectScale: 1.0,
    enableHeavyGlow: true,
    enableSecondaryRipples: true,
    sceneryCacheFps: 0,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: 'Orta (Dengeli)',
    shortDescription: 'Dengeli akıcılık, önbellekli arka plan ve daha az ısınma',
    targetFps: 50,
    minFrameIntervalMs: 19,
    maxDpr: 1.5,
    particleScale: 0.65,
    ambientEffectScale: 0.7,
    enableHeavyGlow: true,
    enableSecondaryRipples: true,
    sceneryCacheFps: 4,
  }),
  eco: Object.freeze({
    id: 'eco',
    label: 'Düşük (Tasarruflu)',
    shortDescription: 'Eski Android cihazlar için hafif arka plan, düşük bellek ve sabit akıcılık',
    targetFps: 30,
    minFrameIntervalMs: 32,
    maxDpr: 1.0,
    particleScale: 0.35,
    ambientEffectScale: 0.4,
    enableHeavyGlow: false,
    enableSecondaryRipples: false,
    sceneryCacheFps: 0.5,
  }),
});

export interface PerformanceModeOptionMeta {
  readonly mode: PerformanceProfileMode;
  readonly label: string;
  readonly description: string;
}

export const PERFORMANCE_MODE_ORDER: readonly PerformanceProfileMode[] = Object.freeze([
  'auto',
  'high',
  'balanced',
  'eco',
]);

export const PERFORMANCE_MODE_META: Readonly<
  Record<PerformanceProfileMode, PerformanceModeOptionMeta>
> = Object.freeze({
  auto: Object.freeze({
    mode: 'auto',
    label: 'Otomatik',
    description: 'Cihazının gücüne göre en akıcı ve kararlı görsel profili otomatik seçer',
  }),
  high: Object.freeze({
    mode: 'high',
    label: PERFORMANCE_PROFILES.high.label,
    description: PERFORMANCE_PROFILES.high.shortDescription,
  }),
  balanced: Object.freeze({
    mode: 'balanced',
    label: PERFORMANCE_PROFILES.balanced.label,
    description: PERFORMANCE_PROFILES.balanced.shortDescription,
  }),
  eco: Object.freeze({
    mode: 'eco',
    label: PERFORMANCE_PROFILES.eco.label,
    description: PERFORMANCE_PROFILES.eco.shortDescription,
  }),
});

export const DEFAULT_PERFORMANCE_MODE: PerformanceProfileMode = 'auto';

export function normalizePerformanceProfileMode(raw: unknown): PerformanceProfileMode {
  if (raw === 'auto' || raw === 'high' || raw === 'balanced' || raw === 'eco') {
    return raw;
  }
  return DEFAULT_PERFORMANCE_MODE;
}

export function getPerformanceProfileSpec(id: PerformanceProfileId): PerformanceProfileSpec {
  return PERFORMANCE_PROFILES[id];
}

// ----------------------------------------------------------------------------
// Hardware Capability Detection (Pure + Browser Probe)
// ----------------------------------------------------------------------------

export interface DeviceHardwareProbe {
  readonly hardwareConcurrency: number | null;
  readonly deviceMemoryGb: number | null;
  readonly screenWidth: number;
  readonly screenHeight: number;
  readonly devicePixelRatio: number;
  readonly gpuRenderer: string | null;
  readonly prefersReducedMotion?: boolean;
}

const LOW_END_GPU_PATTERN =
  /swiftshader|llvmpipe|software|mali-400|mali-450|mali-t7|mali-t8|mali-g31|mali-g52|adreno\s*\(tm\)\s*[2345]\d\d|adreno\s*\(tm\)\s*61[0-9]|powervr\s*(ge8|rogue)|intel\(r\)\s*hd\s*graphics\s*[2345]/i;

const HIGH_END_GPU_PATTERN =
  /apple\s*(gpu|m[1-9]|a1[4-9])|adreno\s*\(tm\)\s*(6[5-9]\d|7\d\d|8\d\d)|mali-g(7[7-9]|71\d|72\d|8\d|9\d)|immortalis|rtx|radeon\s*rx|geforce\s*gtx|geforce\s*rtx|mx\d|arc/i;

/**
 * Classifies a device into an initial visual performance profile ('high' | 'balanced' | 'eco')
 * using CPU core count, RAM capacity, GPU renderer hint, screen pixel area, and DPR.
 */
export function analyzeDeviceHardware(probe: DeviceHardwareProbe): PerformanceProfileId {
  let score = 0;

  // 1. CPU logical cores
  const cores = probe.hardwareConcurrency;
  if (typeof cores === 'number' && Number.isFinite(cores) && cores > 0) {
    if (cores >= 8) score += 2;
    else if (cores >= 4) score += 1;
    else score -= 2;
  }

  // 2. Device RAM (navigator.deviceMemory in GB)
  const ram = probe.deviceMemoryGb;
  if (typeof ram === 'number' && Number.isFinite(ram) && ram > 0) {
    if (ram >= 6) score += 2;
    else if (ram >= 4) score += 1;
    else if (ram <= 2) score -= 3;
    else score -= 1;
  }

  // 3. GPU renderer tier hint (when available)
  const gpu = (probe.gpuRenderer ?? '').trim();
  if (gpu.length > 0) {
    if (LOW_END_GPU_PATTERN.test(gpu)) {
      score -= 3;
    } else if (HIGH_END_GPU_PATTERN.test(gpu)) {
      score += 2;
    }
  }

  // 4. High pixel fill-rate pressure on modest hardware
  const dpr = Math.max(1, Math.min(4, Number.isFinite(probe.devicePixelRatio) ? probe.devicePixelRatio : 1));
  const physicalPixels =
    Math.max(320, probe.screenWidth) * Math.max(320, probe.screenHeight) * dpr * dpr;
  if (physicalPixels > 4_200_000 && (ram !== null && ram <= 4)) {
    score -= 1;
  }

  if (probe.prefersReducedMotion) {
    score -= 1;
  }

  if (score >= 3) return 'high';
  if (score <= -2) return 'eco';
  return 'balanced';
}

function detectWebGlRendererHint(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ??
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    let renderer: string | null = null;
    if (ext) {
      const val = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof val === 'string' && val.trim().length > 0) {
        renderer = val.trim();
      }
    }
    if (!renderer) {
      const fallback = gl.getParameter(gl.RENDERER);
      if (typeof fallback === 'string' && fallback.trim().length > 0) {
        renderer = fallback.trim();
      }
    }
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    return renderer;
  } catch {
    return null;
  }
}

export function collectDeviceHardwareProbe(): DeviceHardwareProbe {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
      screenWidth: 1280,
      screenHeight: 720,
      devicePixelRatio: 1,
      gpuRenderer: null,
      prefersReducedMotion: false,
    };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const prefersReducedMotion =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

  return {
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
        ? nav.hardwareConcurrency
        : null,
    deviceMemoryGb:
      typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
        ? nav.deviceMemory
        : null,
    screenWidth: Math.max(320, Math.round(window.screen?.width || window.innerWidth || 390)),
    screenHeight: Math.max(320, Math.round(window.screen?.height || window.innerHeight || 844)),
    devicePixelRatio: Math.max(1, Number(window.devicePixelRatio) || 1),
    gpuRenderer: detectWebGlRendererHint(),
    prefersReducedMotion,
  };
}

/**
 * Resolves the effective visual performance profile given the user's selected mode
 * and the current automatic runtime profile.
 * Manual modes ('high' | 'balanced' | 'eco') ALWAYS lock the profile and ignore automatic changes.
 */
export function resolveEffectivePerformanceProfile(
  mode: PerformanceProfileMode,
  autoDetectedProfile: PerformanceProfileId
): PerformanceProfileId {
  if (mode === 'auto') return autoDetectedProfile;
  return mode;
}

let cachedAutoHardwareProfile: PerformanceProfileId | null = null;

/**
 * Convenience resolver for React UI layers: resolves a PerformanceProfileMode
 * ('auto' | 'high' | 'balanced' | 'eco') to its full PerformanceProfileSpec
 * using a cached one-time hardware probe when in 'auto' mode.
 */
export function resolvePerformanceProfile(mode: PerformanceProfileMode): PerformanceProfileSpec {
  const normalized = normalizePerformanceProfileMode(mode);
  if (normalized !== 'auto') {
    return getPerformanceProfileSpec(normalized);
  }
  if (cachedAutoHardwareProfile === null) {
    cachedAutoHardwareProfile = analyzeDeviceHardware(collectDeviceHardwareProbe());
  }
  return getPerformanceProfileSpec(cachedAutoHardwareProfile);
}

// ----------------------------------------------------------------------------
// Dynamic Live Runtime Frame Monitor (Hysteresis + Cooldown — Zero Flicker)
// ----------------------------------------------------------------------------

export interface DynamicPerformanceMonitorOptions {
  readonly initialProfile: PerformanceProfileId;
  /** Rolling sample count required before considering a profile change */
  readonly windowSize?: number;
  /** Minimum elapsed ms after a switch before allowing a downgrade */
  readonly downgradeCooldownMs?: number;
  /** Minimum elapsed ms after a switch before allowing an upgrade */
  readonly upgradeCooldownMs?: number;
}

export class DynamicPerformanceMonitor {
  private currentProfile: PerformanceProfileId;
  private readonly windowSize: number;
  private readonly downgradeCooldownMs: number;
  private readonly upgradeCooldownMs: number;
  private readonly samplesMs: number[] = [];
  private lastSwitchTimeMs = -Infinity;
  private consecutiveLowWindows = 0;
  private consecutiveSmoothWindows = 0;

  constructor(options: DynamicPerformanceMonitorOptions) {
    this.currentProfile = options.initialProfile;
    this.windowSize = Math.max(15, options.windowSize ?? 45);
    this.downgradeCooldownMs = Math.max(1000, options.downgradeCooldownMs ?? 5500);
    this.upgradeCooldownMs = Math.max(2000, options.upgradeCooldownMs ?? 12000);
  }

  getProfile(): PerformanceProfileId {
    return this.currentProfile;
  }

  reset(profile: PerformanceProfileId, nowMs = 0): void {
    this.currentProfile = profile;
    this.samplesMs.length = 0;
    this.consecutiveLowWindows = 0;
    this.consecutiveSmoothWindows = 0;
    this.lastSwitchTimeMs = nowMs;
  }

  /**
   * Feeds one active-gameplay frame interval (ms).
   * Ignores tab-switch pauses (>250ms) and zero/negative intervals.
   * Returns the new PerformanceProfileId ONLY when a stable transition occurs; otherwise null.
   */
  recordFrame(frameDurationMs: number, nowMs: number): PerformanceProfileId | null {
    if (!Number.isFinite(frameDurationMs) || frameDurationMs <= 2 || frameDurationMs > 250) {
      return null;
    }

    this.samplesMs.push(frameDurationMs);
    if (this.samplesMs.length < this.windowSize) {
      return null;
    }

    // Evaluate rolling average FPS & p90 frame spike
    let sum = 0;
    let heavySpikes = 0;
    for (let i = 0; i < this.samplesMs.length; i++) {
      const ms = this.samplesMs[i];
      sum += ms;
      if (ms > 42) heavySpikes += 1;
    }
    const avgMs = sum / this.samplesMs.length;
    const avgFps = 1000 / Math.max(1, avgMs);
    const spikeRatio = heavySpikes / this.samplesMs.length;
    this.samplesMs.length = 0;

    const elapsedSinceSwitch = nowMs - this.lastSwitchTimeMs;

    // Sustained degradation check (2 consecutive bad windows + cooldown)
    const isStrugglingHigh = this.currentProfile === 'high' && (avgFps < 46 || spikeRatio > 0.25);
    const isStrugglingBalanced =
      this.currentProfile === 'balanced' && (avgFps < 34 || spikeRatio > 0.32);

    if (isStrugglingHigh || isStrugglingBalanced) {
      this.consecutiveLowWindows += 1;
      this.consecutiveSmoothWindows = 0;
      if (this.consecutiveLowWindows >= 2 && elapsedSinceSwitch >= this.downgradeCooldownMs) {
        const next: PerformanceProfileId =
          this.currentProfile === 'high' ? 'balanced' : 'eco';
        this.currentProfile = next;
        this.lastSwitchTimeMs = nowMs;
        this.consecutiveLowWindows = 0;
        return next;
      }
      return null;
    }

    // Sustained smooth recovery check (3 consecutive smooth windows + longer upgrade cooldown)
    const isVerySmoothBalanced =
      this.currentProfile === 'balanced' && avgFps >= 55 && spikeRatio < 0.04;
    const isVerySmoothEco =
      this.currentProfile === 'eco' && avgFps >= 44 && spikeRatio < 0.05;

    if (isVerySmoothBalanced || isVerySmoothEco) {
      this.consecutiveSmoothWindows += 1;
      this.consecutiveLowWindows = 0;
      if (this.consecutiveSmoothWindows >= 3 && elapsedSinceSwitch >= this.upgradeCooldownMs) {
        const next: PerformanceProfileId =
          this.currentProfile === 'eco' ? 'balanced' : 'high';
        this.currentProfile = next;
        this.lastSwitchTimeMs = nowMs;
        this.consecutiveSmoothWindows = 0;
        return next;
      }
      return null;
    }

    this.consecutiveLowWindows = 0;
    this.consecutiveSmoothWindows = 0;
    return null;
  }
}

/**
 * Computes effective canvas backing DPR capped by the active visual performance profile.
 */
export function resolveCanvasDprForProfile(
  nativeDevicePixelRatio: number,
  profile: PerformanceProfileSpec
): number {
  const safeNative = Number.isFinite(nativeDevicePixelRatio)
    ? Math.max(1, nativeDevicePixelRatio)
    : 1;
  return Math.min(safeNative, profile.maxDpr);
}

/**
 * Determines whether a visual canvas redraw should run on this animation frame
 * while gameplay simulation (`stepGame`) continues seamlessly at exact real time.
 */
export function shouldRenderFrameForProfile(
  elapsedSinceLastRenderMs: number,
  profile: PerformanceProfileSpec
): boolean {
  if (profile.minFrameIntervalMs <= 0) return true;
  return elapsedSinceLastRenderMs >= profile.minFrameIntervalMs;
}
