import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  emptyActivityState,
  parseActivityState,
  serializeActivityState,
  type ActivityState,
} from './activity';
import { DISCOVERED_HEXES_KEY } from './discoveryStorage';
import { parseVisitDays, serializeVisitDays, type VisitDays } from './visitDays';
import { parseVisitState, serializeVisitState, type VisitMap } from './visits';

export const VISIT_STATE_KEY = 'explory.tileVisits.v2';
export const VISIT_DAYS_KEY = 'explory.tileVisitDays.v1';
export const ACTIVITY_STATE_KEY = 'explory.activities.v1';

export async function loadVisitMap(): Promise<VisitMap> {
  const raw = await AsyncStorage.getItem(VISIT_STATE_KEY);
  if (raw) {
    return parseVisitState(raw);
  }
  const legacy = await AsyncStorage.getItem(DISCOVERED_HEXES_KEY);
  return parseVisitState(legacy);
}

export async function saveVisitMap(tiles: VisitMap): Promise<void> {
  await AsyncStorage.setItem(VISIT_STATE_KEY, serializeVisitState(tiles));
}

export async function loadVisitDays(): Promise<VisitDays> {
  const raw = await AsyncStorage.getItem(VISIT_DAYS_KEY);
  return parseVisitDays(raw);
}

export async function saveVisitDays(days: VisitDays): Promise<void> {
  await AsyncStorage.setItem(VISIT_DAYS_KEY, serializeVisitDays(days));
}

export async function loadActivityState(): Promise<ActivityState> {
  const raw = await AsyncStorage.getItem(ACTIVITY_STATE_KEY);
  return raw ? parseActivityState(raw) : emptyActivityState();
}

export async function saveActivityState(state: ActivityState): Promise<void> {
  await AsyncStorage.setItem(ACTIVITY_STATE_KEY, serializeActivityState(state));
}
