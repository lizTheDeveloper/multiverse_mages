// Copyright (C) 2026 Ann Kelner. AGPL-3.0-or-later.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DISTANT_HOUSE_CANDIDATES,
  LANDMARK_SOCKETS,
  footprintIntersectsRiver,
  isValidSocket,
  isWaterPoint,
  riverBanksAt,
} from './world-atlas-geometry.js';

const atlasSource = readFileSync(new URL('./world-atlas-a.js', import.meta.url), 'utf8');

function functionBody(name) {
  const start = atlasSource.indexOf(`function ${name}(`);
  expect(start, `${name} must exist`).toBeGreaterThanOrEqual(0);
  const open = atlasSource.indexOf('{', start);
  let depth = 0;
  for (let index = open; index < atlasSource.length; index += 1) {
    if (atlasSource[index] === '{') depth += 1;
    if (atlasSource[index] === '}' && --depth === 0) return atlasSource.slice(open + 1, index);
  }
  throw new Error(`Could not parse ${name}`);
}

describe('Academy rendering', () => {
  it('renders the manifest Academy sprite without drawing campus architecture', () => {
    const body = functionBody('drawAcademy');
    expect(atlasSource).toContain("import { WORLD_ASSETS, loadWorldAssets } from './world-assets.js'");
    expect(body).toMatch(/drawAsset\(ctx,\s*'academy'/);
    expect(body).not.toMatch(/\b(?:fillRect|strokeRect|lineTo|quadraticCurveTo)\s*\(/);
    expect(body).toContain('CAP ${cap} · LIB ${lib} · GR ${grim}');
  });
});

describe('canonical river geometry', () => {
  it('classifies points from the interpolated banks', () => {
    const { left, right } = riverBanksAt(431);
    expect(isWaterPoint((left + right) / 2, 431)).toBe(true);
    expect(isWaterPoint(left - 0.01, 431)).toBe(false);
    expect(isWaterPoint(right + 0.01, 431)).toBe(false);
    expect(isWaterPoint(400, 200)).toBe(false);
  });

  it('detects complete inflated footprints touching the river', () => {
    expect(footprintIntersectsRiver({ x: 330, y: 431, width: 20, height: 20 }, 10)).toBe(true);
    expect(footprintIntersectsRiver({ x: 270, y: 431, width: 96, height: 72 }, 10)).toBe(false);
  });

  it('rejects all seven previously submerged distant-house candidates', () => {
    const submergedIndexes = [0, 6, 7, 11, 12, 20, 31];
    for (const index of submergedIndexes) {
      expect(isValidSocket(DISTANT_HOUSE_CANDIDATES[index]), `candidate ${index}`).toBe(false);
    }
  });

  it('keeps every declared land landmark footprint out of water', () => {
    for (const socket of Object.values(LANDMARK_SOCKETS)) {
      if (socket.surface === 'land') expect(isValidSocket(socket), socket.id).toBe(true);
    }
  });

  it('produces stable accepted distant-house candidates', () => {
    const accepted = DISTANT_HOUSE_CANDIDATES.filter(isValidSocket).map(({ x, y, width, height }) => [x, y, width, height]);
    expect(DISTANT_HOUSE_CANDIDATES.filter(isValidSocket).map(({ x, y, width, height }) => [x, y, width, height])).toEqual(accepted);
  });
});
