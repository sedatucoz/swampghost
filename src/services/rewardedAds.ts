/**
 * Real Rewarded Advertisement Integration (Google AdSense H5 Games Ad Placement API).
 *
 * Strictly enforces real provider completion callbacks:
 * - Loads Google AdSense H5 Ad Placement SDK ONLY when a valid publisher ID
 *   (`VITE_ADSENSE_CLIENT_ID`, matching /^ca-pub-\d{10,20}$/) is configured.
 * - NEVER fakes ads, NEVER simulates ad viewing, and NEVER grants rewards unless
 *   the real ad provider confirms `adViewed` completion.
 * - If ads are unavailable, dismissed early, or fail to load, returns `completed: false`
 *   so zero extra lives are granted.
 */

export type RewardedAdStatus =
  | 'completed'
  | 'dismissed'
  | 'unavailable'
  | 'failed';

export interface RewardedAdOutcome {
  completed: boolean;
  status: RewardedAdStatus;
  provider: 'adsense_h5' | 'none';
  reason?: string;
}

export interface RewardedAdBreakCallbacks {
  type: 'reward';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (placementInfo: {
    breakStatus?: string;
    breakName?: string;
    breakFormat?: string;
  }) => void;
}

export interface RewardedAdProvider {
  isConfigured(): boolean;
  isReady(): boolean;
  preload(): Promise<boolean>;
  showRewarded(placementName: string): Promise<RewardedAdOutcome>;
}

interface AdSenseH5Window extends Window {
  adsbygoogle?: unknown[];
  adBreak?: (config: RewardedAdBreakCallbacks) => void;
  adConfig?: (config: {
    preloadAdBreaks?: 'on' | 'auto';
    sound?: 'on' | 'off';
    onReady?: () => void;
  }) => void;
}

const PUBLISHER_ID_REGEX = /^ca-pub-\d{10,20}$/;
const AD_LOAD_TIMEOUT_MS = 8000;

export function isValidAdSenseClientId(value: unknown): value is string {
  return typeof value === 'string' && PUBLISHER_ID_REGEX.test(value.trim());
}

/**
 * Real Google AdSense H5 Games Ad Placement API provider.
 * Requires a valid `VITE_ADSENSE_CLIENT_ID` environment variable.
 */
class GoogleAdSenseH5Provider implements RewardedAdProvider {
  private readonly clientId: string | null;
  private scriptLoaded = false;
  private sdkReady = false;
  private loadPromise: Promise<boolean> | null = null;

  constructor(rawClientId?: string) {
    const trimmed = typeof rawClientId === 'string' ? rawClientId.trim() : '';
    this.clientId = isValidAdSenseClientId(trimmed) ? trimmed : null;
  }

  public isConfigured(): boolean {
    return this.clientId !== null;
  }

  public isReady(): boolean {
    if (!this.clientId || typeof window === 'undefined') return false;
    const w = window as AdSenseH5Window;
    return this.sdkReady && typeof w.adBreak === 'function';
  }

  public preload(): Promise<boolean> {
    if (!this.clientId || typeof window === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(false);
    }
    if (this.isReady()) {
      return Promise.resolve(true);
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = new Promise<boolean>((resolve) => {
      const w = window as AdSenseH5Window;
      w.adsbygoogle = w.adsbygoogle || [];
      if (typeof w.adBreak !== 'function') {
        w.adBreak = (o: RewardedAdBreakCallbacks) => {
          w.adsbygoogle?.push(o);
        };
      }
      if (typeof w.adConfig !== 'function') {
        w.adConfig = (o) => {
          w.adsbygoogle?.push(o);
        };
      }

      let settled = false;
      const finish = (ready: boolean) => {
        if (settled) return;
        settled = true;
        this.sdkReady = ready;
        resolve(ready);
      };

      const timeoutId = window.setTimeout(() => {
        finish(this.scriptLoaded && typeof w.adBreak === 'function');
      }, AD_LOAD_TIMEOUT_MS);

      w.adConfig({
        preloadAdBreaks: 'on',
        sound: 'on',
        onReady: () => {
          window.clearTimeout(timeoutId);
          finish(true);
        },
      });

      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[data-swamp-adsense-h5="1"]'
      );
      if (existingScript) {
        this.scriptLoaded = true;
        return;
      }

      const script = document.createElement('script');
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        this.clientId!
      )}`;
      script.crossOrigin = 'anonymous';
      script.dataset.swampAdsenseH5 = '1';
      script.dataset.adFrequencyHint = '30s';
      script.onload = () => {
        this.scriptLoaded = true;
      };
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        this.scriptLoaded = false;
        this.loadPromise = null;
        finish(false);
      };
      document.head.appendChild(script);
    });

    return this.loadPromise;
  }

  public async showRewarded(placementName: string): Promise<RewardedAdOutcome> {
    if (!this.clientId || typeof window === 'undefined') {
      return {
        completed: false,
        status: 'unavailable',
        provider: 'none',
        reason: 'Ödüllü reklam sağlayıcısı henüz yapılandırılmamış.',
      };
    }

    const ready = await this.preload();
    const w = window as AdSenseH5Window;
    if (!ready || typeof w.adBreak !== 'function') {
      return {
        completed: false,
        status: 'unavailable',
        provider: 'adsense_h5',
        reason: 'Reklam şu anda yüklenemedi. Lütfen tekrar dene.',
      };
    }

    return new Promise<RewardedAdOutcome>((resolve) => {
      let settled = false;
      let rewarded = false;
      let dismissed = false;

      const finish = (outcome: RewardedAdOutcome) => {
        if (settled) return;
        settled = true;
        resolve(outcome);
      };

      const failSafeTimer = window.setTimeout(() => {
        finish({
          completed: false,
          status: 'failed',
          provider: 'adsense_h5',
          reason: 'Reklam yanıt vermedi. Ekstra can verilmedi.',
        });
      }, 65_000);

      try {
        w.adBreak!({
          type: 'reward',
          name: placementName,
          beforeReward: (showAdFn) => {
            showAdFn();
          },
          adViewed: () => {
            rewarded = true;
          },
          adDismissed: () => {
            dismissed = true;
          },
          adBreakDone: (info) => {
            window.clearTimeout(failSafeTimer);
            if (rewarded) {
              finish({
                completed: true,
                status: 'completed',
                provider: 'adsense_h5',
              });
              return;
            }
            if (dismissed || info?.breakStatus === 'dismissed') {
              finish({
                completed: false,
                status: 'dismissed',
                provider: 'adsense_h5',
                reason: 'Reklam tamamlanmadan kapatıldı. Ekstra can kazanılmadı.',
              });
              return;
            }
            finish({
              completed: false,
              status: 'unavailable',
              provider: 'adsense_h5',
              reason: 'Şu anda gösterilebilecek ödüllü reklam bulunamadı.',
            });
          },
        });
      } catch {
        window.clearTimeout(failSafeTimer);
        finish({
          completed: false,
          status: 'failed',
          provider: 'adsense_h5',
          reason: 'Reklam başlatılırken bir hata oluştu.',
        });
      }
    });
  }
}

/**
 * Session-scoped Rewarded Ad controller enforcing strict single-use-per-session
 * and zero rewards on dismissed/failed/unavailable ads.
 */
export class RewardedAdController {
  private readonly provider: RewardedAdProvider;
  private showing = false;

  constructor(provider: RewardedAdProvider) {
    this.provider = provider;
  }

  public isConfigured(): boolean {
    return this.provider.isConfigured();
  }

  public isReady(): boolean {
    return this.provider.isReady();
  }

  public isShowing(): boolean {
    return this.showing;
  }

  public preload(): Promise<boolean> {
    return this.provider.preload();
  }

  public async requestReviveAd(placementName = 'swamp_ghost_revive_life'): Promise<RewardedAdOutcome> {
    return this.requestRewardedAd(placementName);
  }

  public async requestRewardedAd(placementName: string): Promise<RewardedAdOutcome> {
    if (this.showing) {
      return {
        completed: false,
        status: 'failed',
        provider: this.provider.isConfigured() ? 'adsense_h5' : 'none',
        reason: 'Reklam zaten oynatılıyor.',
      };
    }
    if (!this.provider.isConfigured()) {
      return {
        completed: false,
        status: 'unavailable',
        provider: 'none',
        reason: 'Ödüllü reklam bu ortamda aktif değil.',
      };
    }

    this.showing = true;
    try {
      const outcome = await this.provider.showRewarded(placementName);
      // Defensive guarantee: only exact status === 'completed' grants reward
      if (outcome.completed && outcome.status === 'completed') {
        return outcome;
      }
      return {
        ...outcome,
        completed: false,
      };
    } catch {
      return {
        completed: false,
        status: 'failed',
        provider: 'adsense_h5',
        reason: 'Reklam oynatılırken beklenmedik bir hata oluştu.',
      };
    } finally {
      this.showing = false;
    }
  }
}

const envClientId =
  typeof import.meta !== 'undefined' &&
  (import.meta as { env?: Record<string, string | undefined> }).env
    ? (import.meta as { env: Record<string, string | undefined> }).env.VITE_ADSENSE_CLIENT_ID
    : undefined;

export const rewardedAds = new RewardedAdController(new GoogleAdSenseH5Provider(envClientId));
