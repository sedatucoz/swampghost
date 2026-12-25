import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeDecorativeGhostTransition,
  CORE_DECORATIVE_GHOST_IDS,
  EASY_ONLY_DECORATIVE_GHOST_IDS,
  getDecorativeGhostEdgeTransform,
  isDecorativeGhostVisibleForDifficulty,
  MASTER_ONLY_DECORATIVE_GHOST_IDS,
  NORMAL_ONLY_DECORATIVE_GHOST_IDS,
  resolveDecorativeGhostPlacement,
  resolveTitleDecorativeGhostTier,
  TITLE_CENTER_SAFE_MIN_TOP_PCT,
  TITLE_DECORATIVE_GHOST_SPRITES,
  TITLE_HERO_FOREGROUND_CUTOUT_SRC,
  TITLE_HERO_STATIC_CLEAN_SRC,
  TITLE_SAFE_MAX_BOTTOM_PCT,
  TITLE_SAFE_MIN_TOP_PCT,
} from './titleDecorativeGhosts';

const ROOT = process.cwd();

test('clean static title backdrop, Hero foreground cutout, and all 35 decorative ghost sprite specs exist on disk', () => {
  const cleanBg = path.join(ROOT, 'public', TITLE_HERO_STATIC_CLEAN_SRC.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(cleanBg), true, `Missing static clean title backdrop: ${cleanBg}`);
  assert.ok(fs.statSync(cleanBg).size > 100_000, 'Static clean backdrop must be a valid high-res JPEG');

  const heroCutout = path.join(ROOT, 'public', TITLE_HERO_FOREGROUND_CUTOUT_SRC.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(heroCutout), true, `Missing Hero foreground cutout: ${heroCutout}`);
  assert.ok(fs.statSync(heroCutout).size > 40_000, 'Hero foreground cutout must be a valid transparent WebP');

  assert.equal(TITLE_DECORATIVE_GHOST_SPRITES.length, 35);
  for (const ghost of TITLE_DECORATIVE_GHOST_SPRITES) {
    const spriteFull = path.join(ROOT, 'public', ghost.spriteSrc.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(spriteFull), true, `Missing decorative ghost sprite: ${spriteFull}`);
    assert.ok(fs.statSync(spriteFull).size > 2_000, `Ghost sprite must be valid PNG: ${spriteFull}`);
  }
});

test('exact difficulty rosters: Kolay (10), Normal (15), Usta (20) with exact requested characters and Master per-character counts', () => {
  const easy = resolveTitleDecorativeGhostTier('easy');
  const normal = resolveTitleDecorativeGhostTier('normal');
  const master = resolveTitleDecorativeGhostTier('master');

  assert.equal(easy.visibleCount, 10);
  assert.equal(normal.visibleCount, 15);
  assert.equal(master.visibleCount, 20);

  const easyLabels = new Set(easy.visibleSprites.map((g) => g.label));
  for (const name of [
    'Normal Hayalet',
    'Küçük Hayalet',
    'Hızlı Hayalet',
    'Uzun Hayalet',
    'Şişman Hayalet',
    'Bilgin Hayalet',
    'Korkunç Hayalet',
    'Ateşli Hayalet',
    'Şakacı Hayalet',
    'Zengin Hayalet',
  ]) {
    assert.equal(easyLabels.has(name), true, `Easy must include ${name}`);
  }

  const normalLabels = new Set(normal.visibleSprites.map((g) => g.label));
  for (const name of [
    'Normal Hayalet',
    'Küçük Hayalet',
    'Hızlı Hayalet',
    'Uzun Hayalet',
    'Şişman Hayalet',
    'Bulut Hayalet',
    'Mantar Hayalet',
    'Hediye Hayalet',
    'Dedektif Hayalet',
    'Uzaylı Hayalet',
    'Gökkuşağı Hayalet',
    'Sporcu Hayalet',
    'Uykucu Hayalet',
    'Müzisyen Hayalet',
    'Doğal Hayalet',
  ]) {
    assert.equal(normalLabels.has(name), true, `Normal must include ${name}`);
  }

  // Exact Sec 7 Usta Mod 20-ghost character counts
  const masterCounts = new Map<string, number>();
  for (const g of master.visibleSprites) {
    masterCounts.set(g.label, (masterCounts.get(g.label) ?? 0) + 1);
  }
  const expectedMasterCounts: Record<string, number> = {
    'Normal Hayalet': 2,
    'Küçük Hayalet': 2,
    'Hızlı Hayalet': 2,
    'Uzun Hayalet': 1,
    'Şişman Hayalet': 1,
    'Korsan Hayalet': 2,
    'Robot Hayalet': 2,
    'Sihirbaz Hayalet': 2,
    'Ninja Hayalet': 2,
    'Hırsız Hayalet': 1,
    'Şövalye Hayalet': 1,
    'Mumya Hayalet': 1,
    'Bilimadamı Hayalet': 1,
  };
  let sum = 0;
  for (const [label, expected] of Object.entries(expectedMasterCounts)) {
    assert.equal(masterCounts.get(label), expected, `Master count mismatch for ${label}`);
    sum += expected;
  }
  assert.equal(sum, 20);
  assert.equal(masterCounts.size, 13);

  // All 3 difficulties share the exact same 100% static clean backdrop
  assert.equal(easy.heroBackdropSrc, TITLE_HERO_STATIC_CLEAN_SRC);
  assert.equal(normal.heroBackdropSrc, TITLE_HERO_STATIC_CLEAN_SRC);
  assert.equal(master.heroBackdropSrc, TITLE_HERO_STATIC_CLEAN_SRC);

  // Legacy/null difficulty IDs normalize cleanly
  assert.equal(resolveTitleDecorativeGhostTier(null).difficulty, 'normal');
  assert.equal(resolveTitleDecorativeGhostTier(undefined).difficulty, 'normal');
});

test('all 6 difficulty transitions keep the exact 5 Core ghosts and swap exact entering/exiting rosters', () => {
  // Kolay -> Normal: 5 core stay, 5 easy exit, 10 normal enter
  const e2n = computeDecorativeGhostTransition('easy', 'normal');
  assert.deepEqual(e2n.stayingIds, CORE_DECORATIVE_GHOST_IDS);
  assert.deepEqual(e2n.exitingIds, EASY_ONLY_DECORATIVE_GHOST_IDS);
  assert.deepEqual(e2n.enteringIds, NORMAL_ONLY_DECORATIVE_GHOST_IDS);

  // Normal -> Usta: 5 core stay, 10 Normal-only exit, 15 Master-only enter (8 primary + 7 second instances)
  const n2m = computeDecorativeGhostTransition('normal', 'master');
  assert.deepEqual(n2m.stayingIds, CORE_DECORATIVE_GHOST_IDS);
  assert.deepEqual(n2m.exitingIds, NORMAL_ONLY_DECORATIVE_GHOST_IDS);
  assert.equal(n2m.exitingIds.includes('normal_cloud'), true);
  assert.equal(n2m.exitingIds.includes('normal_mushroom'), true);
  assert.equal(n2m.exitingIds.includes('normal_musician'), true);
  assert.deepEqual(n2m.enteringIds, MASTER_ONLY_DECORATIVE_GHOST_IDS);
  assert.equal(n2m.enteringIds.length, 15);

  // Usta -> Normal
  const m2n = computeDecorativeGhostTransition('master', 'normal');
  assert.deepEqual(m2n.stayingIds, CORE_DECORATIVE_GHOST_IDS);
  assert.deepEqual(m2n.exitingIds, MASTER_ONLY_DECORATIVE_GHOST_IDS);
  assert.deepEqual(m2n.enteringIds, NORMAL_ONLY_DECORATIVE_GHOST_IDS);

  // Normal -> Kolay
  const n2e = computeDecorativeGhostTransition('normal', 'easy');
  assert.deepEqual(n2e.stayingIds, CORE_DECORATIVE_GHOST_IDS);
  assert.deepEqual(n2e.exitingIds, NORMAL_ONLY_DECORATIVE_GHOST_IDS);
  assert.deepEqual(n2e.enteringIds, EASY_ONLY_DECORATIVE_GHOST_IDS);

  // Direct Kolay -> Usta
  const e2m = computeDecorativeGhostTransition('easy', 'master');
  assert.deepEqual(e2m.stayingIds, CORE_DECORATIVE_GHOST_IDS);
  assert.deepEqual(e2m.exitingIds, EASY_ONLY_DECORATIVE_GHOST_IDS);
  assert.deepEqual(e2m.enteringIds, MASTER_ONLY_DECORATIVE_GHOST_IDS);

  // Direct Usta -> Kolay
  const m2e = computeDecorativeGhostTransition('master', 'easy');
  assert.deepEqual(m2e.stayingIds, CORE_DECORATIVE_GHOST_IDS);
  assert.deepEqual(m2e.exitingIds, MASTER_ONLY_DECORATIVE_GHOST_IDS);
  assert.deepEqual(m2e.enteringIds, EASY_ONLY_DECORATIVE_GHOST_IDS);
});

test('every ghost stays strictly inside safe unclipped full-screen bounds, Core 5 reposition distinctly across difficulties, and depth tiers are populated', () => {
  const durations = new Set<number>();
  const enterDelays = new Set<number>();

  // Verify all 5 Core ghosts have 3 distinct positions across easy, normal, and master
  for (const coreId of CORE_DECORATIVE_GHOST_IDS) {
    const ghost = TITLE_DECORATIVE_GHOST_SPRITES.find((g) => g.id === coreId);
    assert.ok(ghost, `Missing core ghost ${coreId}`);
    const pEasy = resolveDecorativeGhostPlacement(ghost, 'easy');
    const pNormal = resolveDecorativeGhostPlacement(ghost, 'normal');
    const pMaster = resolveDecorativeGhostPlacement(ghost, 'master');
    const posKeys = new Set([
      `${pEasy.xPct},${pEasy.yPct}`,
      `${pNormal.xPct},${pNormal.yPct}`,
      `${pMaster.xPct},${pMaster.yPct}`,
    ]);
    assert.equal(
      posKeys.size,
      3,
      `Core ghost ${coreId} must have 3 distinct coordinates across Kolay/Normal/Usta, got ${Array.from(posKeys).join(' | ')}`
    );
  }

  for (const ghost of TITLE_DECORATIVE_GHOST_SPRITES) {
    assert.notEqual(
      ghost.enterFrom,
      'top',
      `${ghost.id} must not enter from 'top' across the SWAMP GHOST title`
    );
    assert.notEqual(
      ghost.exitTo,
      'top',
      `${ghost.id} must not exit toward 'top' across the SWAMP GHOST title`
    );
    const enterT = getDecorativeGhostEdgeTransform(ghost.enterFrom);
    const exitT = getDecorativeGhostEdgeTransform(ghost.exitTo);
    assert.ok(enterT.includes('58vw') || enterT.includes('34dvh'));
    assert.ok(exitT.includes('58vw') || exitT.includes('34dvh'));
    assert.ok(
      !/scaleX|rotateY|rotateX|perspective/i.test(enterT) &&
        !/scaleX|rotateY|rotateX|perspective/i.test(exitT),
      'Edge transitions must be pure 2D glides with zero 3D/scaleX distortion'
    );

    durations.add(ghost.floatDurationSec);
    enterDelays.add(ghost.enterDelayMs);
  }

  assert.ok(getDecorativeGhostEdgeTransform('bottom').includes('34dvh'));
  assert.ok(durations.size >= 10, 'Ghosts should have varied organic float durations');
  assert.ok(enterDelays.size >= 12, 'Ghosts should stagger entrance delays rather than moving simultaneously');

  // Verify strict title clearance below SWAMP GHOST, safe unclipped spread, and depth tier coverage per mode
  for (const diff of ['easy', 'normal', 'master'] as const) {
    const sprites = resolveTitleDecorativeGhostTier(diff).visibleSprites;
    const tiers = new Set<string>();
    let minY = 100;
    let maxY = 0;

    for (const ghost of sprites) {
      const pos = resolveDecorativeGhostPlacement(ghost, diff);
      assert.equal(pos.flipX, false, `In ${diff}, ${ghost.id} must never mirror/flip horizontally`);
      tiers.add(pos.depthTier);
      minY = Math.min(minY, pos.yPct);
      maxY = Math.max(maxY, pos.yPct);
      const leftEdge = pos.xPct - pos.widthPct / 2;
      const rightEdge = pos.xPct + pos.widthPct / 2;
      const topEdge = pos.yPct - pos.heightPct / 2;
      const bottomEdge = pos.yPct + pos.heightPct / 2;

      assert.ok(leftEdge >= 1.5, `In ${diff}, ${ghost.id} left edge (${leftEdge}%) must stay inside viewport`);
      assert.ok(rightEdge <= 98.5, `In ${diff}, ${ghost.id} right edge (${rightEdge}%) must stay inside viewport`);
      assert.ok(
        topEdge >= TITLE_SAFE_MIN_TOP_PCT,
        `In ${diff}, ${ghost.id} top edge (${topEdge.toFixed(1)}%) must stay strictly below SWAMP GHOST title (>= ${TITLE_SAFE_MIN_TOP_PCT}%)`
      );
      if (pos.xPct >= 24 && pos.xPct <= 76) {
        assert.ok(
          topEdge >= TITLE_CENTER_SAFE_MIN_TOP_PCT,
          `In ${diff}, central ghost ${ghost.id} top edge (${topEdge.toFixed(1)}%) must clear title + crescent moon (>= ${TITLE_CENTER_SAFE_MIN_TOP_PCT}%)`
        );
      }
      assert.ok(
        bottomEdge <= TITLE_SAFE_MAX_BOTTOM_PCT,
        `In ${diff}, ${ghost.id} bottom edge (${bottomEdge.toFixed(1)}%) must stay above difficulty panel (<= ${TITLE_SAFE_MAX_BOTTOM_PCT}%)`
      );
    }

    assert.equal(tiers.size, 3, `In ${diff}, organic scene should span all 3 depth tiers (far/mid/near)`);
    assert.ok(
      maxY - minY >= 24,
      `In ${diff}, ghosts should spread organically across middle and lower stage height (span=${(maxY - minY).toFixed(1)}%)`
    );
  }

  // Verify single-mode visibility guards
  const ninja = TITLE_DECORATIVE_GHOST_SPRITES.find((g) => g.id === 'master_ninja')!;
  assert.equal(isDecorativeGhostVisibleForDifficulty(ninja, 'easy'), false);
  assert.equal(isDecorativeGhostVisibleForDifficulty(ninja, 'normal'), false);
  assert.equal(isDecorativeGhostVisibleForDifficulty(ninja, 'master'), true);
});

test('TitleHomeScreen renders Hero foreground cutout strictly ABOVE ghosts (z-[12] > z-[5]) with zero 3D/scaleX transforms and zero video/GIF', () => {
  const homeSrc = fs.readFileSync(path.join(ROOT, 'src/components/TitleHomeScreen.tsx'), 'utf8');
  const ghostsSrc = fs.readFileSync(path.join(ROOT, 'src/components/TitleDecorativeGhosts.tsx'), 'utf8');
  assert.ok(homeSrc.includes('TitleDecorativeGhosts'));
  assert.ok(homeSrc.includes('src={TITLE_SCREEN_HERO_STATIC_CLEAN_SRC}'));
  assert.ok(homeSrc.includes('TITLE_HERO_FOREGROUND_CUTOUT_SRC'));
  assert.ok(homeSrc.includes('data-testid="title-hero-foreground-layer"'));
  assert.ok(homeSrc.includes('z-[12]'), 'Hero foreground cutout must sit at z-[12] strictly in front of z-[5] ghosts');
  assert.ok(ghostsSrc.includes('z-[5]'), 'Decorative ghosts must sit at z-[5] behind the Hero foreground');
  assert.ok(ghostsSrc.includes('data-testid="title-decorative-ghost-layer"'));
  assert.ok(ghostsSrc.includes('data-testid="title-master-atmosphere"'));
  assert.ok(ghostsSrc.includes('object-contain'), 'Ghosts must use object-contain to prevent distortion/clipping');
  assert.ok(ghostsSrc.includes('computeDecorativeGhostTransition'));
  assert.ok(
    ghostsSrc.includes("effectiveAnimationsActive && isVisible ? 'running' : 'paused'"),
    'Decorative animations must pause when inactive or hidden'
  );
  assert.ok(!ghostsSrc.includes('scaleX'), 'TitleDecorativeGhosts must NEVER use scaleX flipping');
  assert.ok(!ghostsSrc.includes('rotateY'), 'TitleDecorativeGhosts must NEVER use 3D rotateY');
  assert.ok(!ghostsSrc.includes('rotateX'), 'TitleDecorativeGhosts must NEVER use 3D rotateX');
  assert.ok(!homeSrc.includes('.gif'), 'TitleHomeScreen must not introduce GIF animations');
  assert.ok(!homeSrc.includes('.mp4'), 'TitleHomeScreen must not introduce video backgrounds');
});
