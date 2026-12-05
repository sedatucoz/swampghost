import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PALETTE } from './palette';
import {
  BOSS_30_50_REFERENCE_GHOST_KINDS,
  CORE_REFERENCE_GHOST_KINDS,
  LEVEL_1_10_REFERENCE_GHOST_KINDS,
  LEVEL_11_20_REFERENCE_GHOST_KINDS,
  REFERENCE_GHOST_SPRITES,
  SAMPLED_REFERENCE_SWAMP_COLOR,
  SAMPLED_REFERENCE_SWAMP_HIGHLIGHT,
  SAMPLED_REFERENCE_SWAMP_SHADOW,
  computeReferenceSpriteDrawRect,
  isCoreReferenceGhostKind,
} from './referenceGhostSprites';

test('1. All 15 extracted reference ghost & boss PNG assets (L1-10 + L11-20 + L30/40/50 Bosses) exist, are valid RGBA PNGs, and match exact dimensions', () => {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(LEVEL_1_10_REFERENCE_GHOST_KINDS.length, 6);
  assert.equal(LEVEL_11_20_REFERENCE_GHOST_KINDS.length, 6);
  assert.equal(BOSS_30_50_REFERENCE_GHOST_KINDS.length, 3);
  assert.equal(CORE_REFERENCE_GHOST_KINDS.length, 15);

  for (const kind of CORE_REFERENCE_GHOST_KINDS) {
    assert.equal(isCoreReferenceGhostKind(kind), true, `${kind} must use its exact reference PNG sprite`);
    const spec = REFERENCE_GHOST_SPRITES[kind];
    const filePath = path.join(process.cwd(), 'public', spec.url.replace(/^\//, ''));
    assert.equal(fs.existsSync(filePath), true, `Missing extracted sprite file: ${filePath}`);

    const buf = fs.readFileSync(filePath);
    assert.equal(buf.subarray(0, 8).equals(pngSig), true, `${kind}.png must have a valid PNG signature`);

    // Parse IHDR chunk (bytes 16..28): width (4), height (4), bitDepth (1), colorType (1)
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf.readUInt8(25);

    assert.equal(width, spec.naturalWidth, `${kind}.png width mismatch`);
    assert.equal(height, spec.naturalHeight, `${kind}.png height mismatch`);
    // Color type 6 = truecolor with alpha (RGBA)
    assert.equal(colorType, 6, `${kind}.png must include an RGBA transparency channel (colorType=6)`);
  }
});

test('2. computeReferenceSpriteDrawRect strictly preserves natural aspect ratio (zero stretching) and natural waterline submersion', () => {
  for (const kind of CORE_REFERENCE_GHOST_KINDS) {
    const spec = REFERENCE_GHOST_SPRITES[kind];
    const naturalAspect = spec.naturalWidth / spec.naturalHeight;
    for (const uniformScale of [0.65, 1.0, 1.46]) {
      const rect = computeReferenceSpriteDrawRect(spec, 640, 500, 180, uniformScale);
      const renderedAspect = rect.width / rect.height;
      assert.ok(
        Math.abs(renderedAspect - naturalAspect) < 1e-6,
        `${kind} aspect ratio distorted: expected ${naturalAspect}, got ${renderedAspect}`
      );
      // Lower portion sits naturally beneath immersionY while top rises cleanly above
      assert.ok(rect.y < 500, `${kind} top must rise above immersionY`);
      assert.ok(rect.y + rect.height > 500, `${kind} lower edge must remain submerged beneath immersionY`);
      assert.ok(
        Math.abs(rect.submergedHeight / rect.height - spec.submergeRatio) < 1e-6,
        `${kind} submerge ratio mismatch`
      );
    }
  }
});

test('3. Swamp palette base color matches the exact sampled green-grey body color (#677F64) from the reference ghosts', () => {
  assert.equal(PALETTE.swamp.toUpperCase(), SAMPLED_REFERENCE_SWAMP_COLOR);
  assert.equal(PALETTE.swampSurface.toUpperCase(), SAMPLED_REFERENCE_SWAMP_COLOR);
  assert.equal(PALETTE.ghostBody.toUpperCase(), SAMPLED_REFERENCE_SWAMP_COLOR);
  assert.equal(PALETTE.ghostBodyHighlight.toUpperCase(), SAMPLED_REFERENCE_SWAMP_HIGHLIGHT);
  assert.equal(PALETTE.ghostBodyShadow.toUpperCase(), SAMPLED_REFERENCE_SWAMP_SHADOW);
});
