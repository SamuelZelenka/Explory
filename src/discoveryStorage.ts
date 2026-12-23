import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HexId } from './hex';
import { parseDiscoveryState, serializeDiscoveryState } from './discoveryState';

export const DISCOVERED_HEXES_KEY = 'explory.discoveredHexes.v1';

export { parseDiscoveryState, serializeDiscoveryState } from './discoveryState';

export async function loadDiscoveredHexes(): Promise<HexId[]> {
  const raw = await AsyncStorage.getItem(DISCOVERED_HEXES_KEY);
  return parseDiscoveryState(raw);
}

export async function saveDiscoveredHexes(hexIds: Iterable<HexId>): Promise<void> {
  await AsyncStorage.setItem(DISCOVERED_HEXES_KEY, serializeDiscoveryState(hexIds));
}
