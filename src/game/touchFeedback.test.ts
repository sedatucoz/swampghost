import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  TOUCH_FEEDBACK_CONFIG,
  classifyTouchActionMode,
  classifyTouchFeedbackDescriptor,
  computeReleaseHoldDelayMs,
  hasPointerExceededDragThreshold,
  isDoubleTapGuardedVariant,
  isPointerWithinElementBounds,
  shouldDelayForNavigationTransition,
  shouldSuppressDuplicateActivation,
} from './touchFeedback';

const ROOT = process.cwd();

test('semantic touch feedback classifier assigns appropriate variants and skips disabled/canvas elements', () => {
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', testId: 'start-game-btn' }),
    'button'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', testId: 'buy-pack-freeze-1x' }),
    'purchase'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', testId: 'upgrade-helper-btn' }),
    'purchase'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', testId: 'claim-daily-free-gift-btn' }),
    'reward'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', testId: 'shop-open-chest-normal' }),
    'reward'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', role: 'tab', testId: 'shop-tab-crystals' }),
    'select'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', role: 'radio', testId: 'difficulty-btn-normal' }),
    'select'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', testId: 'title-mute-btn' }),
    'toggle'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'SELECT' }),
    'dropdown'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', ariaExpanded: 'false', testId: 'shop-chest-rates-toggle-normal' }),
    'dropdown'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', explicitVariant: 'hotspot', testId: 'open-shop-title-btn' }),
    'hotspot'
  );

  // Disabled, opted-out, and gameplay canvas must never receive press animation
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', disabled: true, testId: 'buy-pack-freeze-1x' }),
    'none'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', ariaDisabled: true }),
    'none'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'BUTTON', noFeedback: true }),
    'none'
  );
  assert.equal(
    classifyTouchFeedbackDescriptor({ tagName: 'CANVAS' }),
    'none'
  );
});

test('action timing classifier applies 0.4s navigation transition strictly to page/menu openers and never slows gameplay or instant selections', () => {
  assert.equal(TOUCH_FEEDBACK_CONFIG.navigationTransitionMs, 400);
  assert.ok(TOUCH_FEEDBACK_CONFIG.navigationHoldMs >= 240 && TOUCH_FEEDBACK_CONFIG.navigationHoldMs < 400);
  assert.equal(
    TOUCH_FEEDBACK_CONFIG.navigationHoldMs + TOUCH_FEEDBACK_CONFIG.releaseSettleMs,
    TOUCH_FEEDBACK_CONFIG.navigationTransitionMs
  );

  // Page & menu openers -> 0.4s transition
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'open-shop-title-btn' }),
    'navigate'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'open-settings-title-btn' }),
    'navigate'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'world-map-level-3' }),
    'navigate'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'start-game-btn', explicitAction: 'navigate' }),
    'navigate'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'level-complete-home-btn' }),
    'navigate'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'gold-open-daily-calendar-btn' }),
    'navigate'
  );
  assert.equal(shouldDelayForNavigationTransition('navigate'), true);

  // Instant selections -> 0ms delay
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', role: 'radio', testId: 'difficulty-btn-normal' }),
    'instant'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', role: 'tab', testId: 'shop-tab-crystals' }),
    'instant'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'title-mute-btn' }),
    'instant'
  );
  assert.equal(shouldDelayForNavigationTransition('instant'), false);

  // In-game combat & HUD controls -> gameplay (zero navigation delay)
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'hud-ability-freeze' }),
    'gameplay'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'hud-pause-btn' }),
    'gameplay'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'pause-resume-btn' }),
    'gameplay'
  );
  assert.equal(shouldDelayForNavigationTransition('gameplay'), false);

  // Purchase & reward buttons -> immediate safety flow with double-tap guard
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'buy-pack-freeze-1x' }),
    'purchase'
  );
  assert.equal(
    classifyTouchActionMode({ tagName: 'BUTTON', testId: 'shop-open-chest-normal' }),
    'reward'
  );
  assert.equal(shouldDelayForNavigationTransition('purchase'), false);
  assert.equal(shouldDelayForNavigationTransition('reward'), false);
});

test('touch gesture bounds, drag-scroll cancellation, release hold timing, and double-tap purchase guard work accurately', () => {
  const rect = { left: 100, right: 200, top: 300, bottom: 350 };
  assert.equal(isPointerWithinElementBounds(150, 325, rect), true);
  assert.equal(isPointerWithinElementBounds(95, 325, rect, 6), true);
  assert.equal(isPointerWithinElementBounds(90, 325, rect, 6), false);
  assert.equal(isPointerWithinElementBounds(150, 360, rect, 6), false);

  // Small finger micro-jitter stays pressed; scroll/swipe > 10px cancels cleanly
  assert.equal(hasPointerExceededDragThreshold(100, 100, 104, 105), false);
  assert.equal(hasPointerExceededDragThreshold(100, 100, 100, 112), true);
  assert.equal(hasPointerExceededDragThreshold(100, 100, 115, 100), true);

  assert.equal(computeReleaseHoldDelayMs(1000, 1020, 110), 90);
  assert.equal(computeReleaseHoldDelayMs(1000, 1180, 110), 0);

  // Purchase & reward CTAs suppress accidental double-tap within 650ms; regular controls stay instant
  assert.equal(isDoubleTapGuardedVariant('purchase'), true);
  assert.equal(isDoubleTapGuardedVariant('reward'), true);
  assert.equal(isDoubleTapGuardedVariant('button'), false);
  assert.equal(isDoubleTapGuardedVariant('select'), false);

  assert.equal(shouldSuppressDuplicateActivation('purchase', null, 1000), false);
  assert.equal(shouldSuppressDuplicateActivation('purchase', 1000, 1400), true);
  assert.equal(shouldSuppressDuplicateActivation('purchase', 1000, 1700), false);
  assert.equal(shouldSuppressDuplicateActivation('reward', 1000, 1500), true);
  assert.equal(shouldSuppressDuplicateActivation('button', 1000, 1050), false);
});

test('global touch feedback uses simple subtle color-tint press feedback with zero scale/border/shadow animations and full-width assets are intact', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.tsx'), 'utf8');
  assert.ok(mainSrc.includes('installGlobalTouchFeedback'));

  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  const feedbackBlockStart = cssSrc.indexOf('SIMPLE SUBTLE COLOR-TINT TOUCH FEEDBACK SYSTEM');
  assert.ok(feedbackBlockStart > 0, 'Simple color-tint touch feedback CSS section must exist');
  const feedbackBlockRaw = cssSrc.slice(
    feedbackBlockStart,
    cssSrc.indexOf('@media (prefers-reduced-motion: reduce)', feedbackBlockStart)
  );
  const feedbackBlock = feedbackBlockRaw.replace(/\/\*[\s\S]*?\*\//g, '');

  assert.ok(feedbackBlock.includes('[data-swamp-pressed="true"]'));
  assert.ok(feedbackBlock.includes('[data-swamp-nav-pending="true"]'));
  assert.ok(feedbackBlock.includes('[data-swamp-releasing="true"]'));
  assert.ok(feedbackBlock.includes('brightness(1.11)'), 'Solid buttons must use subtle brightness tint on press');
  assert.ok(feedbackBlock.includes('rgba(255, 246, 214, 0.14)'), 'Hotspots must use subtle warm surface tint only');
  assert.ok(!feedbackBlock.includes('transform'), 'Button press must NOT scale, shrink, grow, or translate');
  assert.ok(!feedbackBlock.includes('scale('), 'Button press must NOT scale');
  assert.ok(!feedbackBlock.includes('box-shadow'), 'Button press must NOT add extra shadows or glows');
  assert.ok(!feedbackBlock.includes('border'), 'Button press must NOT alter borders or outlines');
  assert.ok(!feedbackBlock.includes('outline'), 'Button press must NOT alter outlines');

  assert.ok(cssSrc.includes('.swamp-home-stage'));
  assert.ok(cssSrc.includes('.swamp-home-topbar'));
  assert.ok(cssSrc.includes('.swamp-home-lower'));
  assert.ok(cssSrc.includes('.swamp-home-dock'));

  const requiredAssets = [
    'public/assets/title_home_exact_base.jpg',
    'public/assets/title_home_seamless_wide.jpg',
    'public/assets/home_top_wood_bg.jpg',
    'public/assets/home_top_left.png',
    'public/assets/home_top_ribbon.png',
    'public/assets/home_top_right.png',
    'public/assets/home_hero_wide.jpg',
    'public/assets/home_lower_frame.png',
    'public/assets/home_lower_frame_compact.png',
    'public/assets/home_dock_center.jpg',
    'public/assets/home_dock_wide.jpg',
  ];
  for (const rel of requiredAssets) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing asset: ${rel}`);
    assert.ok(fs.statSync(full).size > 3_000, `Asset unexpectedly small: ${rel}`);
  }
});
