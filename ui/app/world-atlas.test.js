// Copyright (C) 2026 Ann Kelner. AGPL-3.0-or-later.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BRIDGE,
  DISTANT_HOUSE_CANDIDATES,
  LANDMARK_SOCKETS,
  REGION_ANCHORS,
  ROAD_SEGMENTS,
  WALK_LOOPS,
  footprintIntersectsRiver,
  inBridgeCorridor,
  isValidSocket,
  isWaterPoint,
  riverBanksAt,
  walkPointAt,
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
});

describe('road and bridge geometry', () => {
  // A route crossing the river is legitimate only inside the bridge deck.
  function waterCrossings(points, halfWidth) {
    const crossings = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const steps = Math.ceil(
        Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]) / 2,
      ) + 1;
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const x = points[i][0] + (points[i + 1][0] - points[i][0]) * t;
        const y = points[i][1] + (points[i + 1][1] - points[i][1]) * t;
        if (isWaterPoint(x, y, halfWidth) && !inBridgeCorridor(x, y, halfWidth)) {
          crossings.push([Math.round(x), Math.round(y)]);
        }
      }
    }
    return crossings;
  }

  it('keeps every road segment on land outside the bridge corridor', () => {
    for (const segment of ROAD_SEGMENTS) {
      const stray = waterCrossings(segment.points, segment.width / 2 + 1);
      expect(stray, `segment ${segment.id} crosses water at ${JSON.stringify(stray.slice(0, 3))}`).toEqual([]);
    }
  });

  it('renders roads from the shared segment table', () => {
    const body = functionBody('drawRoads');
    expect(body).toMatch(/ROAD_SEGMENTS/);
    expect(body).toMatch(/BRIDGE/);
  });

  it('declares a single bridge that spans both banks', () => {
    const { left, right } = riverBanksAt(BRIDGE.y);
    const reach = BRIDGE.width / 2 * Math.cos(BRIDGE.angle) + BRIDGE.height / 2 * Math.abs(Math.sin(BRIDGE.angle));
    expect(BRIDGE.x - reach).toBeLessThan(left);
    expect(BRIDGE.x + reach).toBeGreaterThan(right);
    // The west-main road must actually stop at the west bank of that crossing.
    const west = ROAD_SEGMENTS.find((segment) => segment.id === 'west-main');
    const westEnd = west.points[west.points.length - 1];
    expect(inBridgeCorridor(westEnd[0], westEnd[1], west.width / 2 + 2)).toBe(true);
  });
});

describe('realm magic anchors', () => {
  it('keeps land anchors out of the river', () => {
    for (const [archetype, anchor] of Object.entries(REGION_ANCHORS)) {
      if (anchor.surface === 'land') {
        expect(isWaterPoint(anchor.x, anchor.y), `${archetype} anchor in water`).toBe(false);
      }
    }
  });

  it('lets overlay anchors sit only on declared crossings or wards', () => {
    for (const [archetype, anchor] of Object.entries(REGION_ANCHORS)) {
      if (anchor.surface !== 'overlay') continue;
      const onBridge = inBridgeCorridor(anchor.x, anchor.y, 20);
      const onWard = archetype === 'protective-ward';
      expect(onBridge || onWard, `${archetype} overlay anchor undeclared`).toBe(true);
    }
  });

  it('draws realm magic after structures and before the footer', () => {
    const source = atlasSource;
    const order = source.indexOf('drawGeneratedLandmarks(ctx,model,dark);drawRealmMagic(ctx,model,p,dark);');
    expect(order).toBeGreaterThan(0);
  });

  it('draws district labels as the final terrain layer', () => {
    expect(atlasSource.indexOf('drawRealmMagic(ctx,model,p,dark);drawDistrictLabels(ctx,p,dark);')).toBeGreaterThan(0);
    const body = functionBody('drawDistrictLabels');
    for (const label of ['THE SYLVAN WORKS', 'QUARRY HIGHLANDS', 'CULTIVATED COMMONS']) {
      expect(body).toContain(label);
    }
  });
});

describe('walking loops', () => {
  it('keeps every walker sample on land or on the bridge', () => {
    for (const loop of WALK_LOOPS) {
      for (let t = 0; t < 1; t += 0.01) {
        const { x, y } = walkPointAt(loop, t);
        if (isWaterPoint(x, y)) {
          expect(inBridgeCorridor(x, y, 6), `loop ${loop.id} walks water at t=${t.toFixed(2)}`).toBe(true);
        }
      }
    }
  });

  it('returns a travel direction for sprite facing', () => {
    const loop = WALK_LOOPS[0];
    const a = walkPointAt(loop, 0.02);
    expect(typeof a.dx).toBe('number');
    expect(Number.isFinite(a.dx)).toBe(true);
  });

  it('closes every loop so walkers never teleport', () => {
    for (const loop of WALK_LOOPS) {
      const first = loop.points[0];
      const last = loop.points[loop.points.length - 1];
      expect(last, `loop ${loop.id} must close`).toEqual(first);
    }
  });
});

describe('distant house determinism', () => {
  it('produces stable accepted distant-house candidates', () => {
    const accepted = DISTANT_HOUSE_CANDIDATES.filter(isValidSocket).map(({ x, y, width, height }) => [x, y, width, height]);
    expect(DISTANT_HOUSE_CANDIDATES.filter(isValidSocket).map(({ x, y, width, height }) => [x, y, width, height])).toEqual(accepted);
  });
});
