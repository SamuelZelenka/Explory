import type { HexId } from './hex';

export type DiscoveryState = {
  version: 1;
  hexIds: HexId[];
};

export function parseDiscoveryState(raw: string | null): HexId[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DiscoveryState> | HexId[];
    if (Array.isArray(parsed)) {
      return uniqueIds(parsed);
    }
    if (parsed && Array.isArray(parsed.hexIds)) {
      return uniqueIds(parsed.hexIds);
    }
  } catch {
    return [];
  }
  return [];
}

export function serializeDiscoveryState(hexIds: Iterable<HexId>): string {
  const state: DiscoveryState = {
    version: 1,
    hexIds: uniqueIds([...hexIds]),
  };
  return JSON.stringify(state);
}

export function uniqueIds(hexIds: Iterable<HexId>): HexId[] {
  return [...new Set([...hexIds].filter((id) => typeof id === 'string' && id.length > 0))];
}
