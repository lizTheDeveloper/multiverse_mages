// Canonical geometry for the civilization world atlas.
// Copyright (C) 2026 Ann Kelner. AGPL-3.0-or-later.

export const RIVER_LEFT = Object.freeze([[382,209],[352,265],[359,321],[331,373],[343,431],[319,494],[332,556],[305,619],[322,681],[298,744],[302,862]].map(Object.freeze));
export const RIVER_RIGHT = Object.freeze([[476,209],[450,272],[462,330],[434,385],[449,445],[423,507],[440,570],[413,633],[434,698],[411,765],[425,862]].map(Object.freeze));

function bankAt(points, y) {
  if (y <= points[0][1]) return points[0][0];
  for (let index = 1; index < points.length; index += 1) {
    if (y <= points[index][1]) {
      const [ax, ay] = points[index - 1];
      const [bx, by] = points[index];
      return ax + ((bx - ax) * (y - ay)) / (by - ay);
    }
  }
  return points.at(-1)[0];
}

export function riverBanksAt(y) {
  return { left: bankAt(RIVER_LEFT, y), right: bankAt(RIVER_RIGHT, y) };
}

export function isWaterPoint(x, y, padding = 0) {
  if (y < RIVER_LEFT[0][1] || y > RIVER_LEFT.at(-1)[1]) return false;
  const { left, right } = riverBanksAt(y);
  return x >= left - padding && x <= right + padding;
}

export function footprintIntersectsRiver(footprint, inflation = 0) {
  // Bank clearance expands the footprint toward the banks. The river flows
  // vertically through the atlas, so extending its y-span would reject safe
  // diagonal placements more conservatively than the requested clearance.
  const halfWidth = footprint.width / 2 + inflation;
  const halfHeight = footprint.height / 2;
  const top = footprint.y - halfHeight;
  const bottom = footprint.y + halfHeight;
  if (bottom < RIVER_LEFT[0][1] || top > RIVER_LEFT.at(-1)[1]) return false;

  const sampleYs = new Set([
    Math.max(top, RIVER_LEFT[0][1]),
    Math.min(bottom, RIVER_LEFT.at(-1)[1]),
    ...RIVER_LEFT.map(([, y]) => y).filter((y) => y > top && y < bottom),
    ...RIVER_RIGHT.map(([, y]) => y).filter((y) => y > top && y < bottom),
  ]);
  const leftEdge = footprint.x - halfWidth;
  const rightEdge = footprint.x + halfWidth;
  return [...sampleYs].some((y) => {
    const banks = riverBanksAt(y);
    return rightEdge >= banks.left && leftEdge <= banks.right;
  });
}

function hash(value) {
  let result = 2166136261;
  for (const character of String(value ?? '')) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function noise(value) {
  let result = hash(value);
  result ^= result << 13;
  result ^= result >>> 17;
  result ^= result << 5;
  return (result >>> 0) / 4294967296;
}

export const DISTANT_HOUSE_CANDIDATES = Object.freeze(Array.from({ length: 34 }, (_, index) => {
  const size = 3.5 + noise(`ds${index}`) * 2;
  return Object.freeze({
    id: `distant-house-${index}`,
    x: 20 + noise(`dx${index}`) * 664,
    y: 253 + noise(`dy${index}`) * 100,
    width: size * 1.24,
    height: size * 1.11,
    surface: 'land',
  });
}));

export const LANDMARK_SOCKETS = Object.freeze({
  academy: Object.freeze({ id: 'academy', x: 270, y: 431, width: 96, height: 72, clearance: 10, surface: 'land' }),
  farm: Object.freeze({ id: 'farm', x: 204, y: 718, width: 90, height: 68, surface: 'land' }),
  quarry: Object.freeze({ id: 'quarry', x: 592, y: 336, width: 88, height: 72, surface: 'land' }),
  scriptorium: Object.freeze({ id: 'scriptorium', x: 500, y: 518, width: 66, height: 58, surface: 'land' }),
  shrine: Object.freeze({ id: 'shrine', x: 531, y: 678, width: 54, height: 50, surface: 'land' }),
  townWest: Object.freeze({ id: 'town-west', x: 147, y: 551, width: 56, height: 48, surface: 'land' }),
  townEast: Object.freeze({ id: 'town-east', x: 507, y: 580, width: 50, height: 44, surface: 'land' }),
  ley: Object.freeze({ id: 'ley', x: 370, y: 556, width: 64, height: 64, surface: 'overlay' }),
  ward: Object.freeze({ id: 'ward', x: 270, y: 431, width: 168, height: 168, surface: 'overlay' }),
});

export function isValidSocket(socket) {
  if (socket.surface === 'overlay' || socket.surface === 'water') return true;
  if (socket.surface !== 'land') return false;
  return !footprintIntersectsRiver(socket, socket.clearance ?? 0);
}
