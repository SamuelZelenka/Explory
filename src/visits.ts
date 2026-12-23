import type { HexId } from './hex';
import { parseDiscoveryState } from './discoveryState';

export type TileVisit = {
  visits: number;
  lastVisitedAt: string;
};

export type VisitMap = Record<HexId, TileVisit>;

export type VisitState = {
  version: 2;
  tiles: VisitMap;
};

export function parseVisitState(raw: string | null): VisitMap {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as Partial<VisitState> | HexId[];
    if (Array.isArray(parsed) || (parsed && Array.isArray((parsed as { hexIds?: unknown }).hexIds))) {
      return visitsFromDiscoveredIds(parseDiscoveryState(raw));
    }
    if (parsed && parsed.tiles && typeof parsed.tiles === 'object') {
      return sanitizeVisitMap(parsed.tiles);
    }
  } catch {
    return {};
  }
  return {};
}

export function serializeVisitState(tiles: VisitMap): string {
  const state: VisitState = {
    version: 2,
    tiles: sanitizeVisitMap(tiles),
  };
  return JSON.stringify(state);
}

export function visitsFromDiscoveredIds(hexIds: Iterable<HexId>, visitedAt = new Date(0).toISOString()): VisitMap {
  const tiles: VisitMap = {};
  for (const id of hexIds) {
    if (typeof id === 'string' && id.length > 0) {
      tiles[id] = { visits: 1, lastVisitedAt: visitedAt };
    }
  }
  return tiles;
}

export function recordVisit(tiles: VisitMap, hexId: HexId, visitedAt: string): VisitMap {
  const previous = tiles[hexId];
  return {
    ...tiles,
    [hexId]: {
      visits: (previous?.visits ?? 0) + 1,
      lastVisitedAt: visitedAt,
    },
  };
}

export function discoveredCount(tiles: VisitMap): number {
  return Object.keys(tiles).length;
}

export function maxVisits(tiles: VisitMap): number {
  let max = 0;
  for (const tile of Object.values(tiles)) {
    if (tile.visits > max) {
      max = tile.visits;
    }
  }
  return max;
}

export function heatFill(visits: number, peak: number): string {
  if (visits <= 0) {
    return 'rgba(15, 23, 42, 0.06)';
  }
  const t = Math.min(1, visits / Math.max(peak, 1));
  const red = Math.round(15 + t * 200);
  const green = Math.round(118 - t * 50);
  const blue = Math.round(110 - t * 70);
  const alpha = 0.28 + t * 0.42;
  return `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(2)})`;
}

function sanitizeVisitMap(tiles: VisitMap): VisitMap {
  const next: VisitMap = {};
  for (const [id, tile] of Object.entries(tiles)) {
    if (!id || !tile || typeof tile.visits !== 'number' || tile.visits <= 0) {
      continue;
    }
    next[id] = {
      visits: Math.floor(tile.visits),
      lastVisitedAt: typeof tile.lastVisitedAt === 'string' ? tile.lastVisitedAt : new Date(0).toISOString(),
    };
  }
  return next;
}
