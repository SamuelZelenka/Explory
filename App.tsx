import { StatusBar } from 'expo-status-bar';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  activeActivity,
  emptyActivityState,
  endActivity,
  isAwayFromHome,
  noteActivityHex,
  setActivityDescription,
  setHomeTile,
  shouldEndOnReturnHome,
  startActivity,
  type Activity,
  type ActivityState,
} from './src/activity';
import { AppMenu, type MenuAction } from './src/AppMenu';
import {
  loadActivityState,
  loadVisitDays,
  loadVisitMap,
  saveActivityState,
  saveVisitDays,
  saveVisitMap,
} from './src/appStorage';
import { HexHeatMap } from './src/HexHeatMap';
import {
  fitRegionToMapSize,
  hexAt,
  hexCenter,
  parseHexId,
  shouldShowGrid,
  type HexId,
  type LatLng,
  type MapRegion,
  type MapSize,
} from './src/hex';
import {
  addCheckpoint,
  emptyRoutePlan,
  formatDistance,
  googleMapsDirectionsUrl,
  MAX_CHECKPOINTS,
  routeDistanceMeters,
  routePoints,
  type RoutePlan,
} from './src/route';
import { MAP_ATTRIBUTION, MAP_COPYRIGHT_URL } from './src/fantasyMap';
import { importTimelineJson, MAX_IMPORT_CHARS } from './src/timelineImport';
import { useForegroundLocation } from './src/useForegroundLocation';
import { VisitCalendar } from './src/VisitCalendar';
import {
  dayKeys,
  formatDayLabel,
  visitDaysFromPoints,
  visitsForDay,
  type VisitDays,
} from './src/visitDays';
import { discoveredCount, type VisitMap } from './src/visits';

const FALLBACK_REGION: MapRegion = {
  latitude: 59.3293,
  longitude: 18.0686,
  latitudeDelta: 0.012,
  longitudeDelta: 0.012,
};

const MAX_DISCOVERY_ACCURACY_METERS = 40;
const MIN_DELTA = 0.002;
const MAX_DELTA = 0.35;

type ImportStatus = {
  kind: 'idle' | 'working' | 'success' | 'error';
  message: string;
};

export default function App() {
  const location = useForegroundLocation();
  const [visits, setVisits] = useState<VisitMap>({});
  const [visitDays, setVisitDays] = useState<VisitDays>({});
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [activityState, setActivityState] = useState<ActivityState>(emptyActivityState());
  const [hydrated, setHydrated] = useState(false);
  const [region, setRegion] = useState<MapRegion>(FALLBACK_REGION);
  const [mapSize, setMapSize] = useState<MapSize>({ width: 0, height: 0 });
  const [followUser, setFollowUser] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [draftDescription, setDraftDescription] = useState('');
  const [routePlan, setRoutePlan] = useState<RoutePlan>(emptyRoutePlan());
  const [pickMode, setPickMode] = useState<'destination' | 'checkpoint' | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<ImportStatus>({ kind: 'idle', message: '' });
  const centeredOnce = useRef(false);
  const activityStateRef = useRef(activityState);
  activityStateRef.current = activityState;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadVisitMap(), loadVisitDays(), loadActivityState()]).then(
      ([storedVisits, storedDays, storedActivities]) => {
        if (!cancelled) {
          setVisits(storedVisits);
          setVisitDays(storedDays);
          setActivityState(storedActivities);
          setHydrated(true);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const currentHex = location.fix ? hexAt(location.fix) : null;
  const currentHexId = currentHex?.id ?? null;
  const gpsUsable =
    location.fix != null &&
    (location.fix.accuracy == null || location.fix.accuracy <= MAX_DISCOVERY_ACCURACY_METERS);

  useEffect(() => {
    if (!hydrated || !gpsUsable || !currentHexId) {
      return;
    }
    const previous = activityStateRef.current;
    let next = previous;
    if (isAwayFromHome(next.homeHexId, currentHexId) && !next.activeActivityId) {
      next = startActivity(next, currentHexId, new Date().toISOString(), createActivityId());
    }
    next = noteActivityHex(next, currentHexId);
    if (shouldEndOnReturnHome(next, currentHexId)) {
      const ended = endActivity(next, currentHexId, new Date().toISOString());
      next = ended.state;
      if (ended.ended) {
        setEditingActivityId(ended.ended.id);
        setDraftDescription(ended.ended.description);
      }
    }
    if (next !== previous) {
      activityStateRef.current = next;
      setActivityState(next);
      void saveActivityState(next);
    }
  }, [hydrated, gpsUsable, currentHexId, activityState.homeHexId]);

  useEffect(() => {
    if (importStatus.kind !== 'success') {
      return;
    }
    const timer = setTimeout(() => {
      setImportStatus({ kind: 'idle', message: '' });
    }, 4000);
    return () => clearTimeout(timer);
  }, [importStatus]);

  useEffect(() => {
    if (!location.fix) {
      return;
    }
    if (!centeredOnce.current || followUser) {
      centeredOnce.current = true;
      setRegion((previous) =>
        fitRegionToMapSize(
          {
            latitude: location.fix!.latitude,
            longitude: location.fix!.longitude,
            latitudeDelta: previous.latitudeDelta,
            longitudeDelta: previous.longitudeDelta,
          },
          mapSize,
        ),
      );
    }
  }, [followUser, location.fix, mapSize]);

  const showGrid = mapSize.width > 0 && shouldShowGrid(region, mapSize);
  const visibleVisits = visitsForDay(visits, visitDays, selectedDay);
  const discovered = discoveredCount(visibleVisits);
  const importedDays = dayKeys(visitDays);
  const currentActivity = activeActivity(activityState);
  const editingActivity =
    activityState.activities.find((activity) => activity.id === editingActivityId) ?? null;
  const routeOrigin = location.fix
    ? { latitude: location.fix.latitude, longitude: location.fix.longitude }
    : null;
  const plannedPoints = routePoints(routeOrigin, routePlan);
  const plannedDistance = routeDistanceMeters(routeOrigin, routePlan);
  const currentFix = location.fix
    ? { latitude: location.fix.latitude, longitude: location.fix.longitude }
    : null;

  const handleRegionChange = useCallback((next: MapRegion) => {
    setRegion(next);
  }, []);

  const handleMapSize = useCallback((size: MapSize) => {
    setMapSize((previous) =>
      previous.width === size.width && previous.height === size.height ? previous : size,
    );
    setRegion((previous) => fitRegionToMapSize(previous, size));
  }, []);

  const handlePanStart = useCallback(() => {
    setFollowUser(false);
  }, []);

  const handlePressLatLng = useCallback(
    (point: LatLng) => {
      if (!pickMode) {
        return;
      }
      if (pickMode === 'destination') {
        setRoutePlan((previous) => ({ ...previous, destination: point }));
      } else {
        setRoutePlan((previous) => addCheckpoint(previous, point));
      }
      setPickMode(null);
      setRouteError(null);
    },
    [pickMode],
  );

  function persistActivities(next: ActivityState) {
    setActivityState(next);
    void saveActivityState(next);
  }

  function handleSetHome() {
    if (!currentHexId) {
      return;
    }
    persistActivities(setHomeTile(activityState, currentHexId));
    setMenuOpen(false);
  }

  function handleEndActivity() {
    const ended = endActivity(activityState, currentHexId, new Date().toISOString());
    persistActivities(ended.state);
    setMenuOpen(false);
    if (ended.ended) {
      setEditingActivityId(ended.ended.id);
      setDraftDescription(ended.ended.description);
    }
  }

  function handleSaveDescription() {
    if (!editingActivityId) {
      return;
    }
    persistActivities(setActivityDescription(activityState, editingActivityId, draftDescription));
    setEditingActivityId(null);
    setDraftDescription('');
  }

  function openActivityEditor(activity: Activity) {
    setHistoryOpen(false);
    setEditingActivityId(activity.id);
    setDraftDescription(activity.description);
  }

  async function handleOpenInGoogleMaps() {
    const url = googleMapsDirectionsUrl(routeOrigin, routePlan);
    if (!url) {
      setRouteError('Pick a destination first.');
      return;
    }
    try {
      await Linking.openURL(url);
      setRouteError(null);
      setMenuOpen(false);
    } catch {
      setRouteError('Could not open Google Maps.');
    }
  }

  function handleFollowMe() {
    setFollowUser(true);
    setMenuOpen(false);
    if (!location.fix) {
      return;
    }
    setRegion((previous) =>
      fitRegionToMapSize(
        {
          latitude: location.fix!.latitude,
          longitude: location.fix!.longitude,
          latitudeDelta: previous.latitudeDelta,
          longitudeDelta: previous.longitudeDelta,
        },
        mapSize,
      ),
    );
  }

  function zoomBy(factor: number) {
    setFollowUser(false);
    setRegion((previous) =>
      fitRegionToMapSize(
        {
          ...previous,
          latitudeDelta: clamp(previous.latitudeDelta * factor, MIN_DELTA, MAX_DELTA),
        },
        mapSize,
      ),
    );
  }

  function openImportSheet() {
    setMenuOpen(false);
    setImportStatus({ kind: 'idle', message: '' });
    setImportOpen(true);
  }

  async function handleImportTimeline() {
    setImportStatus({ kind: 'working', message: 'Choose a Timeline JSON file…' });
    try {
      const text = await readTimelineFileText();
      if (text == null) {
        setImportStatus({ kind: 'idle', message: 'No file selected.' });
        return;
      }
      const imported = importTimelineJson(text);
      const importedVisitDays = visitDaysFromPoints(imported.points);
      setVisits(imported.visits);
      setVisitDays(importedVisitDays);
      setSelectedDay(null);
      await saveVisitMap(imported.visits);
      await saveVisitDays(importedVisitDays);
      const lastPoint = [...imported.points].sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0)).at(-1);
      if (lastPoint) {
        setFollowUser(false);
        setRegion((previous) =>
          fitRegionToMapSize(
            {
              latitude: lastPoint.latitude,
              longitude: lastPoint.longitude,
              latitudeDelta: previous.latitudeDelta,
              longitudeDelta: previous.longitudeDelta,
            },
            mapSize,
          ),
        );
      }
      setImportStatus({
        kind: 'success',
        message: `Imported ${imported.points.length} points into ${discoveredCount(imported.visits)} hexes.`,
      });
      if (dayKeys(importedVisitDays).length > 0) {
        setImportOpen(false);
        setCalendarOpen(true);
      }
    } catch (caught) {
      setImportStatus({
        kind: 'error',
        message: caught instanceof Error ? caught.message : 'Could not import that Timeline file.',
      });
    }
  }

  const menuActions: MenuAction[] = [
    {
      id: 'import',
      label: 'Import Timeline',
      detail: 'Choose Timeline.json or location-history.json',
      tone: 'primary',
      onPress: openImportSheet,
    },
    {
      id: 'calendar',
      label: 'Visit calendar',
      detail:
        importedDays.length === 0
          ? 'Import Timeline first'
          : selectedDay
            ? formatDayLabel(selectedDay)
            : `${importedDays.length} ${importedDays.length === 1 ? 'day' : 'days'} imported`,
      disabled: importedDays.length === 0,
      onPress: () => {
        setMenuOpen(false);
        setCalendarOpen(true);
      },
    },
    ...(selectedDay
      ? [
          {
            id: 'all-days',
            label: 'Show all days',
            onPress: () => {
              setSelectedDay(null);
              setMenuOpen(false);
              const centers = Object.keys(visits).map((hexId) => {
                const parsed = parseHexId(hexId);
                return hexCenter(parsed.band, parsed.axial);
              });
              if (centers.length > 0) {
                setFollowUser(false);
                setRegion((previous) => fitRegionToPoints(centers, mapSize, previous));
              }
            },
          },
        ]
      : []),
    {
      id: 'home',
      label: activityState.homeHexId === currentHexId ? 'Home tile set' : 'Set home tile',
      detail: currentHexId ? undefined : 'Waiting for GPS',
      disabled: !currentHexId,
      onPress: handleSetHome,
    },
    {
      id: 'activities',
      label: 'Activities',
      detail: currentActivity ? 'An activity is in progress' : undefined,
      onPress: () => {
        setMenuOpen(false);
        setHistoryOpen(true);
      },
    },
    ...(currentActivity
      ? [
          {
            id: 'end-activity',
            label: 'End activity',
            tone: 'danger' as const,
            onPress: handleEndActivity,
          },
        ]
      : []),
    {
      id: 'destination',
      label: routePlan.destination ? 'Move destination' : 'Pick destination',
      detail: undefined,
      onPress: () => {
        setFollowUser(false);
        setPickMode('destination');
        setMenuOpen(false);
      },
    },
    {
      id: 'checkpoint',
      label: 'Add checkpoint',
      detail:
        routePlan.checkpoints.length >= MAX_CHECKPOINTS
          ? 'Checkpoint limit reached'
          : routePlan.destination
            ? undefined
            : 'Set a destination first',
      disabled: !routePlan.destination || routePlan.checkpoints.length >= MAX_CHECKPOINTS,
      onPress: () => {
        setFollowUser(false);
        setPickMode('checkpoint');
        setMenuOpen(false);
      },
    },
    ...(routePlan.destination
      ? [
          {
            id: 'open-maps',
            label: 'Open in Google Maps',
            detail: undefined,
            tone: 'primary' as const,
            onPress: () => void handleOpenInGoogleMaps(),
          },
        ]
      : []),
    ...(routePlan.destination || routePlan.checkpoints.length > 0
      ? [
          {
            id: 'clear-route',
            label: 'Clear route',
            onPress: () => {
              setRoutePlan(emptyRoutePlan());
              setPickMode(null);
              setRouteError(null);
              setMenuOpen(false);
            },
          },
        ]
      : []),
  ];

  const statusLine = pickMode
    ? `Tap the map to set the ${pickMode === 'destination' ? 'destination' : 'checkpoint'}.`
    : routeError
      ? routeError
      : importStatus.kind === 'success' || importStatus.kind === 'error'
        ? importStatus.message
        : routePlan.destination
          ? `Route ${formatDistance(plannedDistance)}`
          : selectedDay
            ? `Showing ${formatDayLabel(selectedDay)}`
          : discovered === 0
            ? 'Open Menu to import Timeline.'
          : currentActivity
            ? 'Activity in progress'
            : null;

  return (
    <View style={styles.container}>
      <HexHeatMap
        region={region}
        mapSize={mapSize}
        visits={visibleVisits}
        currentHexId={currentHexId}
        homeHexId={activityState.homeHexId}
        currentFix={currentFix}
        routePoints={plannedPoints}
        destination={routePlan.destination}
        checkpoints={routePlan.checkpoints}
        onRegionChange={handleRegionChange}
        onMapSize={handleMapSize}
        onPressLatLng={handlePressLatLng}
        onPanStart={handlePanStart}
      />

      <View style={styles.topBar} pointerEvents="box-none">
        <View style={styles.statChip}>
          <Text style={styles.kicker}>Explory</Text>
          <Text style={styles.count}>
            {discovered} {discovered === 1 ? 'hex' : 'hexes'}
          </Text>
          {selectedDay ? <Text style={styles.dayChip}>{formatDayLabel(selectedDay)}</Text> : null}
        </View>
        <Pressable style={styles.menuButton} onPress={() => setMenuOpen(true)}>
          <Text style={styles.menuButtonLabel}>Menu</Text>
        </Pressable>
      </View>

      <View style={styles.zoomControls} pointerEvents="box-none">
        <Pressable style={styles.zoomButton} onPress={() => zoomBy(0.6)}>
          <Text style={styles.zoomLabel}>+</Text>
        </Pressable>
        <Pressable style={styles.zoomButton} onPress={() => zoomBy(1.6)}>
          <Text style={styles.zoomLabel}>−</Text>
        </Pressable>
        {!followUser ? (
          <Pressable style={styles.zoomButton} onPress={handleFollowMe}>
            <Text style={styles.followLabel}>◎</Text>
          </Pressable>
        ) : null}
      </View>

      {statusLine && !menuOpen ? (
        <View style={styles.statusChip} pointerEvents="none">
          <Text style={styles.statusText}>{statusLine}</Text>
        </View>
      ) : null}

      <Pressable
        style={styles.attribution}
        onPress={() => {
          void Linking.openURL(MAP_COPYRIGHT_URL);
        }}
      >
        <Text style={styles.attributionText}>{MAP_ATTRIBUTION}</Text>
      </Pressable>

      {location.permission !== 'granted' || location.error ? (
        <View style={styles.banner}>
          {location.permission === 'pending' && !location.error ? (
            <ActivityIndicator color="#0F766E" />
          ) : null}
          <Text style={styles.bannerText}>
            {location.error ?? 'Requesting foreground location permission…'}
          </Text>
        </View>
      ) : null}

      {!showGrid && mapSize.height > 0 ? (
        <View style={styles.zoomBanner}>
          <Text style={styles.bannerText}>Zoom in to see the hex grid.</Text>
        </View>
      ) : null}

      <AppMenu
        visible={menuOpen}
        title="Menu"
        actions={menuActions}
        onClose={() => setMenuOpen(false)}
      />

      <VisitCalendar
        visible={calendarOpen}
        days={visitDays}
        selectedDay={selectedDay}
        onSelectDay={(dayKey) => {
          setSelectedDay(dayKey);
          const dayVisits = visitsForDay(visits, visitDays, dayKey);
          const centers = Object.keys(dayVisits).map((hexId) => {
            const parsed = parseHexId(hexId);
            return hexCenter(parsed.band, parsed.axial);
          });
          if (centers.length === 0) {
            return;
          }
          setFollowUser(false);
          setRegion((previous) => fitRegionToPoints(centers, mapSize, previous));
        }}
        onClose={() => setCalendarOpen(false)}
      />

      <Modal visible={importOpen} animationType="fade" transparent onRequestClose={() => setImportOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Import Timeline</Text>
            <Text style={styles.importHelp}>
              Export Timeline on your phone, then choose that JSON file. Android usually saves
              Timeline.json. iPhone saves location-history.json.
            </Text>
            {importStatus.kind === 'working' ? <ActivityIndicator color="#0F766E" /> : null}
            {importStatus.message ? (
              <Text
                style={[
                  styles.importResult,
                  importStatus.kind === 'error' && styles.importError,
                  importStatus.kind === 'success' && styles.importSuccess,
                ]}
              >
                {importStatus.message}
              </Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable style={styles.secondaryButton} onPress={() => setImportOpen(false)}>
                <Text style={styles.secondaryLabel}>Done</Text>
              </Pressable>
              <Pressable
                style={[styles.actionButton, importStatus.kind === 'working' && styles.actionDisabled]}
                disabled={importStatus.kind === 'working'}
                onPress={() => void handleImportTimeline()}
              >
                <Text style={styles.actionLabel}>
                  {importStatus.kind === 'working' ? 'Importing…' : 'Choose file'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={historyOpen} animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.modalScreen}>
          <Text style={styles.modalTitle}>Activities</Text>
          <FlatList
            data={activityState.activities.filter((activity) => activity.endedAt)}
            keyExtractor={(activity) => activity.id}
            ListEmptyComponent={<Text style={styles.body}>No finished activities yet.</Text>}
            renderItem={({ item }) => (
              <Pressable style={styles.activityRow} onPress={() => openActivityEditor(item)}>
                <Text style={styles.activityTitle}>
                  {item.description || 'Add a description'}
                </Text>
                <Text style={styles.meta}>
                  {formatWhen(item.startedAt)} · {item.hexIds.length} tiles
                </Text>
              </Pressable>
            )}
          />
          <Pressable style={styles.actionButton} onPress={() => setHistoryOpen(false)}>
            <Text style={styles.actionLabel}>Close</Text>
          </Pressable>
        </View>
      </Modal>

      <Modal
        visible={editingActivity != null}
        animationType="fade"
        transparent
        onRequestClose={() => setEditingActivityId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingActivity?.description ? 'Edit description' : 'Describe this activity'}
            </Text>
            <TextInput
              style={styles.input}
              value={draftDescription}
              onChangeText={setDraftDescription}
              placeholder="Evening walk by the water"
              placeholderTextColor="#94A3B8"
              multiline
            />
            <View style={styles.modalActions}>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => {
                  setEditingActivityId(null);
                  setDraftDescription('');
                }}
              >
                <Text style={styles.secondaryLabel}>Later</Text>
              </Pressable>
              <Pressable style={styles.actionButton} onPress={handleSaveDescription}>
                <Text style={styles.actionLabel}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <StatusBar style="dark" />
    </View>
  );
}

async function readTimelineFileText(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return readWebTimelineFileText();
  }
  const picked = await File.pickFileAsync({
    mimeTypes: ['application/json', 'text/json', 'text/plain', '*/*'],
  });
  if (picked.canceled || !picked.result) {
    return null;
  }
  const file = picked.result;
  if (file.size != null && file.size > MAX_IMPORT_CHARS) {
    throw new Error('This Timeline file is too large to import on the phone. Export a shorter range if you can.');
  }
  return file.text();
}

function readWebTimelineFileText(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json,text/plain,text/json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      if (file.size > MAX_IMPORT_CHARS) {
        reject(new Error('This Timeline file is too large to import on the phone. Export a shorter range if you can.'));
        return;
      }
      void file.text().then(resolve, reject);
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

function fitRegionToPoints(points: LatLng[], mapSize: MapSize, previous: MapRegion): MapRegion {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const latitudeDelta = clamp(Math.max(maxLat - minLat, MIN_DELTA) * 1.8, MIN_DELTA, MAX_DELTA);
  return fitRegionToMapSize(
    {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta,
      longitudeDelta: previous.longitudeDelta,
    },
    mapSize,
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createActivityId(): string {
  return `activity-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#e6d3a3',
  },
  topBar: {
    position: 'absolute',
    top: 52,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  statChip: {
    backgroundColor: 'rgba(248, 250, 252, 0.94)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#0F766E',
  },
  count: {
    marginTop: 2,
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  dayChip: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
  },
  menuButton: {
    backgroundColor: '#0F766E',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  menuButtonLabel: {
    color: '#F8FAFC',
    fontWeight: '700',
    fontSize: 15,
  },
  zoomControls: {
    position: 'absolute',
    right: 16,
    top: 120,
    gap: 8,
  },
  zoomButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(248, 250, 252, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  zoomLabel: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 24,
  },
  followLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F766E',
    lineHeight: 20,
  },
  statusChip: {
    position: 'absolute',
    left: 16,
    right: 70,
    bottom: 48,
    backgroundColor: 'rgba(248, 250, 252, 0.94)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  attribution: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    maxWidth: 260,
    backgroundColor: 'rgba(246, 236, 210, 0.92)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  attributionText: {
    color: '#3b2a1a',
    fontSize: 10,
    lineHeight: 13,
  },
  statusText: {
    color: '#0F172A',
    fontSize: 13,
  },
  actionButton: {
    backgroundColor: '#0F766E',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  actionDisabled: {
    opacity: 0.5,
  },
  secondaryButton: {
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  actionLabel: {
    color: '#F8FAFC',
    fontWeight: '700',
  },
  secondaryLabel: {
    color: '#0F172A',
    fontWeight: '700',
  },
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 72,
    backgroundColor: 'rgba(248, 250, 252, 0.96)',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  zoomBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 72,
    backgroundColor: 'rgba(248, 250, 252, 0.96)',
    borderRadius: 14,
    padding: 14,
  },
  bannerText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    color: '#334155',
    textAlign: 'center',
  },
  meta: {
    marginTop: 6,
    fontSize: 12,
    color: '#475569',
  },
  modalScreen: {
    flex: 1,
    paddingTop: 64,
    paddingHorizontal: 20,
    paddingBottom: 32,
    backgroundColor: '#F8FAFC',
    gap: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  importHelp: {
    fontSize: 14,
    lineHeight: 20,
    color: '#334155',
  },
  importResult: {
    fontSize: 14,
    lineHeight: 20,
    color: '#334155',
  },
  importError: {
    color: '#9A3412',
  },
  importSuccess: {
    color: '#0F766E',
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    color: '#0F172A',
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  activityRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
});
