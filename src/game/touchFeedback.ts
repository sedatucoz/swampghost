/**
 * Centralized Swamp Ghost Physical Tactile Touch Feedback & Navigation Transition System
 *
 * Provides unmistakable physical stone/metal button depression across every interactive
 * button, tab, selection control, purchase/reward action, dropdown, and artwork hotspot
 * throughout the entire game without altering any button design at rest.
 *
 * Action Separation & Safety Guarantees:
 * - Page/menu opening buttons ('navigate'): hold a clear physical sunken press state for
 *   ~1000ms (880ms deep press + 120ms rebound) before opening the destination page, while
 *   globally locking duplicate taps until the transition completes.
 * - Instant selection controls ('instant'): crisp physical depression with zero wait.
 * - Purchase & reward actions ('purchase' | 'reward'): crisp physical depression + 650ms
 *   duplicate-tap guard while letting existing confirmation & safety flows run immediately.
 * - In-game fast action controls ('gameplay'): crisp physical depression with zero delay
 *   so combat and reflex gameplay never slow down.
 * - Cancels press & suppresses stray clicks if finger slides outside the button or scrolls.
 */

export type TouchFeedbackVariant =
  | 'button'
  | 'select'
  | 'purchase'
  | 'reward'
  | 'toggle'
  | 'dropdown'
  | 'hotspot'
  | 'none';

export type TouchActionMode =
  | 'navigate'
  | 'purchase'
  | 'reward'
  | 'gameplay'
  | 'instant';

export const TOUCH_FEEDBACK_CONFIG = Object.freeze({
  /** Minimum visible physical press duration (ms) for instant/selection buttons */
  minVisiblePressMs: 110,
  /** Smooth spring-back rebound window (ms) */
  releaseSettleMs: 120,
  /** Total page-opening transition duration (ms) (0.4 seconds) */
  navigationTransitionMs: 400,
  /** Duration (ms) the page-opening button stays cleanly depressed before rebounding into the transition */
  navigationHoldMs: 280,
  /** Pointer travel distance (px) that cancels a tap in favor of scrolling/dragging */
  dragCancelThresholdPx: 10,
  /** Small finger-edge tolerance (px) outside button bounds before slide-out cancellation */
  hitSlopPx: 6,
  /** Guard window (ms) preventing accidental double-tap on purchase/reward actions */
  doubleTapGuardMs: 650,
  /** Maximum age (ms) for a cancelled pointer gesture to suppress the trailing synthetic click */
  suppressedClickWindowMs: 360,
});

export interface RectLike {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ElementClassificationInput {
  readonly tagName: string;
  readonly role?: string | null;
  readonly testId?: string | null;
  readonly explicitVariant?: string | null;
  readonly explicitAction?: string | null;
  readonly noFeedback?: boolean;
  readonly disabled?: boolean;
  readonly ariaDisabled?: boolean;
  readonly ariaChecked?: string | null;
  readonly ariaSelected?: string | null;
  readonly ariaHasPopup?: string | null;
  readonly ariaExpanded?: string | null;
  readonly inputType?: string | null;
}

const VALID_EXPLICIT_VARIANTS: ReadonlySet<string> = new Set<TouchFeedbackVariant>([
  'button',
  'select',
  'purchase',
  'reward',
  'toggle',
  'dropdown',
  'hotspot',
  'none',
]);

const VALID_EXPLICIT_ACTIONS: ReadonlySet<string> = new Set<TouchActionMode>([
  'navigate',
  'purchase',
  'reward',
  'gameplay',
  'instant',
]);

/**
 * Pure semantic classifier mapping any interactive element descriptor to its appropriate
 * visual press variant.
 */
export function classifyTouchFeedbackDescriptor(
  desc: ElementClassificationInput
): TouchFeedbackVariant {
  if (desc.noFeedback || desc.disabled || desc.ariaDisabled) {
    return 'none';
  }
  const tag = desc.tagName.toLowerCase();
  if (tag === 'canvas') {
    return 'none';
  }

  if (desc.explicitVariant && VALID_EXPLICIT_VARIANTS.has(desc.explicitVariant)) {
    return desc.explicitVariant as TouchFeedbackVariant;
  }

  const role = (desc.role ?? '').toLowerCase();
  const testId = (desc.testId ?? '').toLowerCase();

  // Dropdowns & expandable triggers
  if (tag === 'select' || desc.ariaHasPopup || (desc.ariaExpanded !== null && desc.ariaExpanded !== undefined)) {
    return 'dropdown';
  }

  // Audio / settings toggles & switches
  if (
    role === 'switch' ||
    (tag === 'input' && (desc.inputType === 'checkbox' || desc.inputType === 'radio')) ||
    testId.includes('mute') ||
    testId.includes('toggle') ||
    testId.includes('sound') ||
    testId.includes('music') ||
    testId.includes('effects')
  ) {
    return 'toggle';
  }

  // Purchase & upgrade CTAs
  if (
    testId.includes('buy') ||
    testId.includes('purchase') ||
    testId.includes('upgrade') ||
    testId.includes('dragon-full') ||
    testId.includes('add-coins')
  ) {
    return 'purchase';
  }

  // Chest opening, reward claiming & daily gift CTAs
  if (
    testId.includes('claim') ||
    testId.includes('open-chest') ||
    testId.includes('open-all') ||
    testId.includes('reward') ||
    testId.includes('daily-login')
  ) {
    return 'reward';
  }

  // Selection controls (tabs, radios, difficulty buttons, avatar options, filters)
  if (
    role === 'radio' ||
    role === 'tab' ||
    role === 'option' ||
    (desc.ariaChecked !== null && desc.ariaChecked !== undefined) ||
    (desc.ariaSelected !== null && desc.ariaSelected !== undefined) ||
    testId.includes('tab-') ||
    testId.includes('difficulty-btn') ||
    testId.includes('avatar-option') ||
    testId.includes('filter-')
  ) {
    return 'select';
  }

  return 'button';
}

/**
 * Pure action-timing classifier separating page/menu transitions (400ms crisp physical press)
 * from instant selections, purchase/reward flows, and fast in-game combat buttons.
 */
export function classifyTouchActionMode(
  desc: ElementClassificationInput
): TouchActionMode {
  if (desc.explicitAction && VALID_EXPLICIT_ACTIONS.has(desc.explicitAction)) {
    return desc.explicitAction as TouchActionMode;
  }

  const testId = (desc.testId ?? '').toLowerCase();
  const role = (desc.role ?? '').toLowerCase();

  // 1. In-game fast gameplay HUD actions — NEVER delay gameplay!
  if (
    testId.startsWith('hud-') ||
    testId.includes('ability-btn') ||
    testId.includes('ability-slot') ||
    testId.includes('pause-btn') ||
    testId.includes('resume') ||
    testId.includes('retry-level') ||
    testId.includes('opening-skip') ||
    testId.includes('intro-skip')
  ) {
    return 'gameplay';
  }

  // 2. Reward & chest opening actions (immediate confirmation/animation + double-tap lock)
  if (
    testId.includes('claim') ||
    testId.includes('open-chest') ||
    testId.includes('open-all')
  ) {
    return 'reward';
  }

  // 3. Purchase & upgrade actions (immediate safety/confirmation flow + double-tap lock)
  if (
    testId.includes('buy-') ||
    testId.includes('-buy-') ||
    testId.includes('purchase') ||
    testId.includes('upgrade') ||
    testId.includes('dragon-full')
  ) {
    return 'purchase';
  }

  // 4. Instant selection & inline controls (zero navigation delay)
  if (
    role === 'radio' ||
    role === 'tab' ||
    role === 'option' ||
    role === 'switch' ||
    testId.includes('tab-') ||
    testId.includes('difficulty-btn') ||
    testId.includes('mute') ||
    testId.includes('toggle') ||
    testId.includes('close-btn') ||
    testId.includes('filter-') ||
    testId.includes('stage-pill') ||
    testId.includes('avatar-option')
  ) {
    return 'instant';
  }

  // 5. Page-opening & menu-transition triggers (~400ms physical sunken press before opening)
  if (
    testId.startsWith('open-') ||
    testId.includes('-open-') ||
    testId.includes('title-add-coins') ||
    testId.includes('inspect-helper') ||
    testId.includes('helper-detail') ||
    testId.includes('helper-inspect') ||
    testId.includes('map-node-') ||
    testId.includes('map-phoenix-offer') ||
    testId.includes('trail-to-map') ||
    testId.includes('world-map-level-') ||
    testId.includes('world-map-back') ||
    testId.includes('world-map-shop') ||
    testId.includes('world-map-settings') ||
    testId.includes('world-map-profile') ||
    testId.includes('world-map-leaderboard') ||
    testId.includes('return-to-') ||
    testId.includes('return-map') ||
    testId.includes('return-title') ||
    testId.includes('go-to-') ||
    testId.includes('back-to-title') ||
    testId.includes('back-to-map') ||
    testId.includes('gameover-shop') ||
    testId.includes('gameover-map') ||
    testId.includes('gameover-title') ||
    testId.includes('gameover-leaderboard') ||
    testId.includes('pause-map') ||
    testId.includes('pause-title') ||
    testId.includes('pause-settings') ||
    testId.includes('pause-open-settings') ||
    testId.includes('level-complete-shop') ||
    testId.includes('level-complete-map') ||
    testId.includes('level-complete-home') ||
    testId.includes('gold-open-')
  ) {
    return 'navigate';
  }

  return 'instant';
}

export function isPointerWithinElementBounds(
  x: number,
  y: number,
  rect: RectLike,
  slopPx: number = TOUCH_FEEDBACK_CONFIG.hitSlopPx
): boolean {
  return (
    x >= rect.left - slopPx &&
    x <= rect.right + slopPx &&
    y >= rect.top - slopPx &&
    y <= rect.bottom + slopPx
  );
}

export function hasPointerExceededDragThreshold(
  startX: number,
  startY: number,
  currX: number,
  currY: number,
  thresholdPx: number = TOUCH_FEEDBACK_CONFIG.dragCancelThresholdPx
): boolean {
  const dx = currX - startX;
  const dy = currY - startY;
  return dx * dx + dy * dy > thresholdPx * thresholdPx;
}

export function computeReleaseHoldDelayMs(
  downAtMs: number,
  upAtMs: number,
  minVisibleMs: number = TOUCH_FEEDBACK_CONFIG.minVisiblePressMs
): number {
  const elapsed = Math.max(0, upAtMs - downAtMs);
  return Math.max(0, minVisibleMs - elapsed);
}

export function isDoubleTapGuardedVariant(variant: TouchFeedbackVariant): boolean {
  return variant === 'purchase' || variant === 'reward';
}

export function shouldSuppressDuplicateActivation(
  variant: TouchFeedbackVariant,
  lastActivationAtMs: number | null,
  nowMs: number,
  guardWindowMs: number = TOUCH_FEEDBACK_CONFIG.doubleTapGuardMs
): boolean {
  if (!isDoubleTapGuardedVariant(variant)) {
    return false;
  }
  if (lastActivationAtMs === null) {
    return false;
  }
  return nowMs - lastActivationAtMs < guardWindowMs;
}

export function shouldDelayForNavigationTransition(actionMode: TouchActionMode): boolean {
  return actionMode === 'navigate';
}

const INTERACTIVE_SELECTOR = [
  'button',
  'select',
  'summary',
  'a[href]',
  '[role="button"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="menuitem"]',
  '[data-pressable="true"]',
].join(',');

function findInteractiveTarget(startNode: EventTarget | null): HTMLElement | null {
  if (!(startNode instanceof Element)) return null;
  if (startNode.tagName.toLowerCase() === 'canvas') return null;
  const match = startNode.closest(INTERACTIVE_SELECTOR);
  if (!(match instanceof HTMLElement)) return null;
  return match;
}

function buildElementDescriptor(el: HTMLElement): ElementClassificationInput {
  const isNativeDisabled =
    (el instanceof HTMLButtonElement ||
      el instanceof HTMLSelectElement ||
      el instanceof HTMLInputElement) &&
    el.disabled;
  return {
    tagName: el.tagName,
    role: el.getAttribute('role'),
    testId: el.getAttribute('data-testid'),
    explicitVariant: el.getAttribute('data-press-variant'),
    explicitAction: el.getAttribute('data-press-action'),
    noFeedback: el.getAttribute('data-no-press-feedback') === 'true',
    disabled: isNativeDisabled,
    ariaDisabled: el.getAttribute('aria-disabled') === 'true',
    ariaChecked: el.getAttribute('aria-checked'),
    ariaSelected: el.getAttribute('aria-selected'),
    ariaHasPopup: el.getAttribute('aria-haspopup'),
    ariaExpanded: el.getAttribute('aria-expanded'),
    inputType: el instanceof HTMLInputElement ? el.type : null,
  };
}

export function classifyDomElementVariant(el: HTMLElement): TouchFeedbackVariant {
  return classifyTouchFeedbackDescriptor(buildElementDescriptor(el));
}

export function classifyDomElementActionMode(el: HTMLElement): TouchActionMode {
  return classifyTouchActionMode(buildElementDescriptor(el));
}

interface ActivePressSession {
  readonly element: HTMLElement;
  readonly variant: TouchFeedbackVariant;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly downAtMs: number;
  cancelled: boolean;
}

interface PendingNavigationState {
  readonly element: HTMLElement;
  reboundTimerId: number | null;
  openTimerId: number | null;
}

/**
 * Installs a single global delegated physical touch feedback & 1-second navigation
 * transition controller on `doc`. Safe to call once at app mount; returns cleanup.
 */
export function installGlobalTouchFeedback(doc: Document = document): () => void {
  const win = doc.defaultView ?? window;
  let activeSession: ActivePressSession | null = null;
  let pendingNavigation: PendingNavigationState | null = null;
  let replayingTarget: HTMLElement | null = null;
  const holdTimers = new WeakMap<HTMLElement, number>();
  const settleTimers = new WeakMap<HTMLElement, number>();
  const lastActivationByEl = new WeakMap<HTMLElement, number>();
  let lastSuppressed: { element: HTMLElement; atMs: number } | null = null;

  const clearElementTimers = (el: HTMLElement) => {
    const h = holdTimers.get(el);
    if (h !== undefined) {
      win.clearTimeout(h);
      holdTimers.delete(el);
    }
    const s = settleTimers.get(el);
    if (s !== undefined) {
      win.clearTimeout(s);
      settleTimers.delete(el);
    }
  };

  const clearPendingNavigation = () => {
    if (!pendingNavigation) return;
    const nav = pendingNavigation;
    if (nav.reboundTimerId !== null) win.clearTimeout(nav.reboundTimerId);
    if (nav.openTimerId !== null) win.clearTimeout(nav.openTimerId);
    if (nav.element.isConnected) {
      nav.element.removeAttribute('data-swamp-nav-pending');
      nav.element.removeAttribute('data-swamp-pressed');
      nav.element.removeAttribute('data-swamp-releasing');
    }
    pendingNavigation = null;
  };

  const resetVisualStateImmediate = (el: HTMLElement) => {
    clearElementTimers(el);
    if (pendingNavigation?.element === el) return;
    el.removeAttribute('data-swamp-pressed');
    el.removeAttribute('data-swamp-releasing');
  };

  const applyPressedVisual = (el: HTMLElement, variant: TouchFeedbackVariant) => {
    clearElementTimers(el);
    el.setAttribute('data-swamp-press-variant', variant);
    el.removeAttribute('data-swamp-releasing');
    el.setAttribute('data-swamp-pressed', 'true');
  };

  const releaseVisualSmoothly = (el: HTMLElement, downAtMs: number) => {
    if (pendingNavigation?.element === el) return;
    clearElementTimers(el);
    const holdDelay = computeReleaseHoldDelayMs(downAtMs, Date.now());
    const finishRelease = () => {
      holdTimers.delete(el);
      if (!el.isConnected || pendingNavigation?.element === el) return;
      el.removeAttribute('data-swamp-pressed');
      el.setAttribute('data-swamp-releasing', 'true');
      const settleId = win.setTimeout(() => {
        settleTimers.delete(el);
        if (el.isConnected && pendingNavigation?.element !== el) {
          el.removeAttribute('data-swamp-releasing');
        }
      }, TOUCH_FEEDBACK_CONFIG.releaseSettleMs);
      settleTimers.set(el, settleId);
    };

    if (holdDelay <= 8) {
      finishRelease();
    } else {
      const holdId = win.setTimeout(finishRelease, holdDelay);
      holdTimers.set(el, holdId);
    }
  };

  const cancelActiveSession = (suppressTrailingClick: boolean) => {
    if (!activeSession) return;
    const session = activeSession;
    session.cancelled = true;
    resetVisualStateImmediate(session.element);
    if (suppressTrailingClick) {
      lastSuppressed = { element: session.element, atMs: Date.now() };
    }
    activeSession = null;
  };

  const beginNavigationTransition = (el: HTMLElement, variant: TouchFeedbackVariant) => {
    clearPendingNavigation();
    clearElementTimers(el);
    el.setAttribute('data-swamp-press-variant', variant);
    el.removeAttribute('data-swamp-releasing');
    el.setAttribute('data-swamp-pressed', 'true');
    el.setAttribute('data-swamp-nav-pending', 'true');

    const navState: PendingNavigationState = {
      element: el,
      reboundTimerId: null,
      openTimerId: null,
    };
    pendingNavigation = navState;

    // Hold deeply sunken for ~870ms, then rebound smoothly over ~130ms so the page opens cleanly at 1000ms
    navState.reboundTimerId = win.setTimeout(() => {
      navState.reboundTimerId = null;
      if (pendingNavigation !== navState || !el.isConnected) return;
      el.removeAttribute('data-swamp-pressed');
      el.setAttribute('data-swamp-releasing', 'true');
    }, TOUCH_FEEDBACK_CONFIG.navigationHoldMs);

    navState.openTimerId = win.setTimeout(() => {
      navState.openTimerId = null;
      if (pendingNavigation !== navState) return;
      pendingNavigation = null;
      if (el.isConnected) {
        el.removeAttribute('data-swamp-nav-pending');
        el.removeAttribute('data-swamp-pressed');
        el.removeAttribute('data-swamp-releasing');
        replayingTarget = el;
        try {
          el.click();
        } finally {
          if (replayingTarget === el) {
            replayingTarget = null;
          }
        }
      }
    }, TOUCH_FEEDBACK_CONFIG.navigationTransitionMs);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (pendingNavigation) return;
    const target = findInteractiveTarget(e.target);
    if (!target) return;

    const variant = classifyDomElementVariant(target);
    if (variant === 'none') return;

    if (activeSession && activeSession.element !== target) {
      resetVisualStateImmediate(activeSession.element);
      activeSession = null;
    }

    activeSession = {
      element: target,
      variant,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      downAtMs: Date.now(),
      cancelled: false,
    };
    applyPressedVisual(target, variant);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!activeSession || e.pointerId !== activeSession.pointerId) return;
    const session = activeSession;

    const dragged = hasPointerExceededDragThreshold(
      session.startX,
      session.startY,
      e.clientX,
      e.clientY
    );
    if (dragged) {
      cancelActiveSession(true);
      return;
    }

    const rect = session.element.getBoundingClientRect();
    if (!isPointerWithinElementBounds(e.clientX, e.clientY, rect)) {
      cancelActiveSession(true);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!activeSession || e.pointerId !== activeSession.pointerId) return;
    const session = activeSession;
    activeSession = null;

    if (session.cancelled) {
      resetVisualStateImmediate(session.element);
      return;
    }

    const rect = session.element.getBoundingClientRect();
    const stillInside = isPointerWithinElementBounds(e.clientX, e.clientY, rect);
    if (!stillInside) {
      resetVisualStateImmediate(session.element);
      lastSuppressed = { element: session.element, atMs: Date.now() };
      return;
    }

    // If this button is a page-opening navigation button, keep it sunken until onClickCapture
    // hands it off cleanly to the 1000ms navigation transition (fallback release if no click fires)
    const actionMode = classifyDomElementActionMode(session.element);
    if (shouldDelayForNavigationTransition(actionMode)) {
      const safetyId = win.setTimeout(() => {
        if (pendingNavigation?.element !== session.element && session.element.isConnected) {
          releaseVisualSmoothly(session.element, session.downAtMs);
        }
      }, 90);
      holdTimers.set(session.element, safetyId);
      return;
    }

    releaseVisualSmoothly(session.element, session.downAtMs);
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (!activeSession || e.pointerId !== activeSession.pointerId) return;
    cancelActiveSession(false);
  };

  const onScrollCapture = () => {
    if (!activeSession) return;
    cancelActiveSession(true);
  };

  const onWindowBlur = () => {
    if (activeSession) cancelActiveSession(false);
    clearPendingNavigation();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (pendingNavigation) return;
    const target = findInteractiveTarget(e.target);
    if (!target) return;
    const variant = classifyDomElementVariant(target);
    if (variant === 'none') return;
    applyPressedVisual(target, variant);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = findInteractiveTarget(e.target);
    if (!target) return;
    releaseVisualSmoothly(target, Date.now() - 40);
  };

  const onClickCapture = (e: MouseEvent) => {
    const target = findInteractiveTarget(e.target);
    if (!target) return;

    // 0. Allow our own delayed 1000ms navigation replay click straight through to React!
    if (replayingTarget === target) {
      replayingTarget = null;
      return;
    }

    // 1. Block ALL duplicate taps while a 1-second page transition is already in progress
    if (pendingNavigation) {
      if (!pendingNavigation.element.isConnected) {
        clearPendingNavigation();
      } else {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    const nowMs = Date.now();
    // 2. Suppress stray click if user just slid outside the button or scrolled
    if (
      lastSuppressed &&
      lastSuppressed.element === target &&
      nowMs - lastSuppressed.atMs <= TOUCH_FEEDBACK_CONFIG.suppressedClickWindowMs
    ) {
      lastSuppressed = null;
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    const desc = buildElementDescriptor(target);
    const variant = classifyTouchFeedbackDescriptor(desc);
    if (variant === 'none') return;
    const actionMode = classifyTouchActionMode(desc);

    // 3. Page/menu opening buttons: hold strong physical sunken press for ~1000ms, then open page
    if (shouldDelayForNavigationTransition(actionMode)) {
      e.preventDefault();
      e.stopPropagation();
      beginNavigationTransition(target, variant);
      return;
    }

    // 4. Guard against accidental rapid double-tap on purchase/reward buttons (650ms lock)
    const prevAt = lastActivationByEl.get(target) ?? null;
    if (shouldSuppressDuplicateActivation(variant, prevAt, nowMs)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    lastActivationByEl.set(target, nowMs);

    // 5. Ensure click-only / keyboard activations also display crisp physical press pulse
    if (!target.hasAttribute('data-swamp-pressed') && !target.hasAttribute('data-swamp-releasing')) {
      applyPressedVisual(target, variant);
      releaseVisualSmoothly(target, nowMs);
    }
  };

  doc.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  doc.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
  doc.addEventListener('pointerup', onPointerUp, { capture: true, passive: true });
  doc.addEventListener('pointercancel', onPointerCancel, { capture: true, passive: true });
  doc.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
  doc.addEventListener('keydown', onKeyDown, { capture: true });
  doc.addEventListener('keyup', onKeyUp, { capture: true });
  doc.addEventListener('click', onClickCapture, { capture: true });
  win.addEventListener('blur', onWindowBlur);

  return () => {
    cancelActiveSession(false);
    clearPendingNavigation();
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('pointermove', onPointerMove, true);
    doc.removeEventListener('pointerup', onPointerUp, true);
    doc.removeEventListener('pointercancel', onPointerCancel, true);
    doc.removeEventListener('scroll', onScrollCapture, true);
    doc.removeEventListener('keydown', onKeyDown, true);
    doc.removeEventListener('keyup', onKeyUp, true);
    doc.removeEventListener('click', onClickCapture, true);
    win.removeEventListener('blur', onWindowBlur);
  };
}
