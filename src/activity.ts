import { hexDistanceBetweenIds, type HexId } from './hex';

export const ACTIVITY_START_DISTANCE = 2;

export type Activity = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  startHexId: HexId;
  endHexId: HexId | null;
  description: string;
  hexIds: HexId[];
};

export type ActivityState = {
  version: 1;
  homeHexId: HexId | null;
  activeActivityId: string | null;
  activities: Activity[];
};

export function emptyActivityState(): ActivityState {
  return {
    version: 1,
    homeHexId: null,
    activeActivityId: null,
    activities: [],
  };
}

export function parseActivityState(raw: string | null): ActivityState {
  if (!raw) {
    return emptyActivityState();
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ActivityState>;
    const activities = Array.isArray(parsed.activities)
      ? parsed.activities.filter(isActivity).map(sanitizeActivity)
      : [];
    const activeActivityId =
      typeof parsed.activeActivityId === 'string' &&
      activities.some((activity) => activity.id === parsed.activeActivityId && activity.endedAt == null)
        ? parsed.activeActivityId
        : null;
    return {
      version: 1,
      homeHexId: typeof parsed.homeHexId === 'string' && parsed.homeHexId.length > 0 ? parsed.homeHexId : null,
      activeActivityId,
      activities,
    };
  } catch {
    return emptyActivityState();
  }
}

export function serializeActivityState(state: ActivityState): string {
  return JSON.stringify({
    version: 1,
    homeHexId: state.homeHexId,
    activeActivityId: state.activeActivityId,
    activities: state.activities,
  } satisfies ActivityState);
}

export function isAwayFromHome(homeHexId: HexId | null, currentHexId: HexId | null): boolean {
  if (!homeHexId || !currentHexId) {
    return false;
  }
  return hexDistanceBetweenIds(homeHexId, currentHexId) > ACTIVITY_START_DISTANCE;
}

export function isHomeTile(homeHexId: HexId | null, currentHexId: HexId | null): boolean {
  return Boolean(homeHexId && currentHexId && homeHexId === currentHexId);
}

export function startActivity(
  state: ActivityState,
  currentHexId: HexId,
  startedAt: string,
  id: string,
): ActivityState {
  if (!state.homeHexId || state.activeActivityId || !isAwayFromHome(state.homeHexId, currentHexId)) {
    return state;
  }
  const activity: Activity = {
    id,
    startedAt,
    endedAt: null,
    startHexId: currentHexId,
    endHexId: null,
    description: '',
    hexIds: [currentHexId],
  };
  return {
    ...state,
    activeActivityId: activity.id,
    activities: [activity, ...state.activities],
  };
}

export function noteActivityHex(state: ActivityState, currentHexId: HexId): ActivityState {
  if (!state.activeActivityId) {
    return state;
  }
  return {
    ...state,
    activities: state.activities.map((activity) => {
      if (activity.id !== state.activeActivityId || activity.hexIds.includes(currentHexId)) {
        return activity;
      }
      return { ...activity, hexIds: [...activity.hexIds, currentHexId] };
    }),
  };
}

export function endActivity(
  state: ActivityState,
  currentHexId: HexId | null,
  endedAt: string,
): { state: ActivityState; ended: Activity | null } {
  if (!state.activeActivityId) {
    return { state, ended: null };
  }
  let ended: Activity | null = null;
  const activities = state.activities.map((activity) => {
    if (activity.id !== state.activeActivityId) {
      return activity;
    }
    ended = {
      ...activity,
      endedAt,
      endHexId: currentHexId,
    };
    return ended;
  });
  return {
    state: {
      ...state,
      activeActivityId: null,
      activities,
    },
    ended,
  };
}

export function shouldEndOnReturnHome(state: ActivityState, currentHexId: HexId | null): boolean {
  return Boolean(state.activeActivityId && isHomeTile(state.homeHexId, currentHexId));
}

export function setHomeTile(state: ActivityState, homeHexId: HexId): ActivityState {
  return { ...state, homeHexId };
}

export function setActivityDescription(
  state: ActivityState,
  activityId: string,
  description: string,
): ActivityState {
  return {
    ...state,
    activities: state.activities.map((activity) =>
      activity.id === activityId ? { ...activity, description: description.trim() } : activity,
    ),
  };
}

export function activeActivity(state: ActivityState): Activity | null {
  return state.activities.find((activity) => activity.id === state.activeActivityId) ?? null;
}

function isActivity(value: unknown): value is Activity {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const activity = value as Partial<Activity>;
  return typeof activity.id === 'string' && typeof activity.startedAt === 'string' && typeof activity.startHexId === 'string';
}

function sanitizeActivity(activity: Activity): Activity {
  return {
    id: activity.id,
    startedAt: activity.startedAt,
    endedAt: typeof activity.endedAt === 'string' ? activity.endedAt : null,
    startHexId: activity.startHexId,
    endHexId: typeof activity.endHexId === 'string' ? activity.endHexId : null,
    description: typeof activity.description === 'string' ? activity.description : '',
    hexIds: Array.isArray(activity.hexIds)
      ? activity.hexIds.filter((id) => typeof id === 'string' && id.length > 0)
      : [activity.startHexId],
  };
}
