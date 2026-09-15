// World atlas asset manifest tests.
// Copyright (C) 2026 Ann Kelner. AGPL-3.0-or-later.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  LAND_GROUND_SHADOW,
  WORLD_ASSETS,
  alphaBoundsFor,
  loadWorldAssets,
} from './world-assets.js';

const REQUIRED_ASSETS = [
  'academy',
  'town',
  'farm',
  'quarry',
  'scriptorium',
  'shrine',
  'ward',
  'ley',
];
const REQUIRED_FIELDS = [
  'src',
  'kind',
  'allowedSurface',
  'anchor',
  'displayWidth',
  'alphaThreshold',
  'groundShadow',
  'z',
];

describe('asset manifest', () => {
  it('declares every used sprite and no unused library sprite', () => {
    expect(Object.keys(WORLD_ASSETS).sort()).toEqual([...REQUIRED_ASSETS].sort());
    expect('library' in WORLD_ASSETS).toBe(false);
  });

  it('gives every entry complete placement semantics', () => {
    for (const [name, asset] of Object.entries(WORLD_ASSETS)) {
      for (const field of REQUIRED_FIELDS) {
        expect(field in asset, `${name} must declare ${field}`).toBe(true);
      }
      expect(asset.src).toMatch(/^assets\/.+\.png$/);
      expect(['landmark', 'settlement', 'overlay']).toContain(asset.kind);
      expect(['land', 'overlay']).toContain(asset.allowedSurface);
      expect(asset.anchor.x).toBeGreaterThanOrEqual(0);
      expect(asset.anchor.x).toBeLessThanOrEqual(1);
      expect(asset.anchor.y).toBeGreaterThanOrEqual(0);
      expect(asset.anchor.y).toBeLessThanOrEqual(1);
      expect(asset.displayWidth).toBeGreaterThan(0);
      expect(asset.alphaThreshold).toBeGreaterThanOrEqual(0);
      expect(asset.alphaThreshold).toBeLessThanOrEqual(255);
      expect(Number.isFinite(asset.z)).toBe(true);
    }
  });

  it('shares one ground shadow across land sprites and none for overlays', () => {
    for (const [name, asset] of Object.entries(WORLD_ASSETS)) {
      if (asset.allowedSurface === 'land') {
        expect(asset.groundShadow, `${name} must share the land shadow`).toBe(LAND_GROUND_SHADOW);
      } else {
        expect(asset.groundShadow, `${name} overlay must not cast a ground shadow`).toBeNull();
      }
    }
  });

  it('declares state gates only on stateful overlays', () => {
    expect(WORLD_ASSETS.ley.stateGate).toBe('known-magic');
    expect(WORLD_ASSETS.ward.stateGate).toBe('protective-ward');
    for (const name of REQUIRED_ASSETS.filter((asset) => !['ley', 'ward'].includes(asset))) {
      expect('stateGate' in WORLD_ASSETS[name], `${name} must remain unconditional`).toBe(false);
    }
  });

  it('enables only sprites whose measured alpha matte passed acceptance', () => {
    for (const [name, asset] of Object.entries(WORLD_ASSETS)) {
      if (asset.enabled) {
        expect(asset.measuredTransparentShare, `${name} enabled without measurement`).toBeGreaterThanOrEqual(0.35);
        expect('rejected' in asset).toBe(false);
      } else {
        expect(typeof asset.rejected).toBe('string');
      }
    }
    expect(WORLD_ASSETS.academy.enabled).toBe(true);
  });

  it('loads enabled assets only and caches thresholded alpha bounds', () => {
    const images = loadWorldAssets(
      (asset) => ({
        complete: true,
        naturalWidth: 2,
        naturalHeight: 2,
        pixels: Uint8ClampedArray.from([0, 0, 0, 0, 0, 0, 0, 17, 0, 0, 0, 255, 0, 0, 0, 15]),
        src: asset.src,
      }),
      (image) => image.pixels,
    );

    expect(Object.keys(images)).toEqual(Object.entries(WORLD_ASSETS).filter(([, asset]) => asset.enabled).map(([name]) => name));
    expect(alphaBoundsFor(images.academy)).toEqual({ x: 0, y: 0, width: 2, height: 2 });
    expect(images.academy.src).toBe(WORLD_ASSETS.academy.src);
    expect('library' in images).toBe(false);
  });

  it('renders through the manifest and shared land-shadow helper', () => {
    const source = readFileSync(new URL('./world-atlas-a.js', import.meta.url), 'utf8');
    expect(source).toMatch(/import\s*\{[^}]*WORLD_ASSETS[^}]*loadWorldAssets[^}]*\}\s*from '\.\/world-assets\.js'/s);
    expect(source).toMatch(/function drawAssetGroundShadow\(/);
    expect(source).not.toMatch(/GENERATED_ASSETS|ACADEMY_SPRITE|world-library\.png/);
  });
});
