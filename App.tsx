import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import MapView, {
  Marker,
  Polygon,
  Polyline,
  PROVIDER_GOOGLE,
  type MapPressEvent,
  type Region,
} from 'react-native-maps';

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
import { loadActivityState, loadVisitMap, saveActivityState, saveVisitMap } from './src/appStorage';
import {
  hexAt,
  hexesInRegion,
  shouldShowGrid,
  type HexId,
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
import { useForegroundLocation } from './src/useForegroundLocation';
import {
  discoveredCount,
  heatFill,
  maxVisits,
  recordVisit,
  type VisitMap,
} from './src/visits';

const FALLBACK_REGION: MapRegion = {
  latitude: 59.3293,
  longitude: 18.0686,
  latitudeDelta: 0.012,
  longitudeDelta: 0.012,
};

const MAX_DISCOVERY_ACCURACY_METERS = 40;
const REGION_EPSILON = 0.00002;

export default function App() {
  const location = useForegroundLocation();
  const mapRef = useRef<MapView | null>(null);
  const [visits, setVisits] = useState<VisitMap>({});
  const [activityState, setActivityState] = useState<ActivityState>(emptyActivityState());
  const [hydrated, setHydrated] = useState(false);
  const [region, setRegion] = useState<MapRegion>(FALLBACK_REGION);
  const [mapSize, setMapSize] = useState<MapSize>({ width: 0, height: 0 });
  const [followUser, setFollowUser] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [draftDescription, setDraftDescription] = useState('');
  const [routePlan, setRoutePlan] = useState<RoutePlan>(emptyRoutePlan());
  const [pickMode, setPickMode] = useState<'destination' | 'checkpoint' | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const lastVisitedHexId = useRef<HexId | null>(null);
  const centeredOnce = useRef(false);
  const activityStateRef = useRef(activityState);
  activityStateRef.current = activityState;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadVisitMap(), loadActivityState()]).then(([storedVisits, storedActivities]) => {
      if (!cancelled) {
        setVisits(storedVisits);
        setActivityState(storedActivities);
        setHydrated(true);
      }
    });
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
    if (lastVisitedHexId.current === currentHexId) {
      return;
    }
    lastVisitedHexId.current = currentHexId;
    const visitedAt = new Date().toISOString();
    setVisits((previous) => {
      const next = recordVisit(previous, currentHexId, visitedAt);
      void saveVisitMap(next);
      return next;
    });
  }, [hydrated, gpsUsable, currentHexId]);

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
    if (!location.fix || centeredOnce.current) {
      return;
    }
    centeredOnce.current = true;
    const nextRegion: MapRegion = {
      latitude: location.fix.latitude,
      longitude: location.fix.longitude,
      latitudeDelta: FALLBACK_REGION.latitudeDelta,
      longitudeDelta: FALLBACK_REGION.longitudeDelta,
    };
    setRegion(nextRegion);
    mapRef.current?.animateToRegion(nextRegion, 350);
  }, [location.fix]);

  const showGrid = mapSize.width > 0 && shouldShowGrid(region, mapSize);
  const visibleHexes = useMemo(() => {
    if (!showGrid) {
      return [];
    }
    return hexesInRegion(region);
  }, [region, showGrid]);

  const peakVisits = maxVisits(visits);
  const discovered = discoveredCount(visits);
  const currentActivity = activeActivity(activityState);
  const editingActivity =
    activityState.activities.find((activity) => activity.id === editingActivityId) ?? null;
  const routeOrigin = location.fix
    ? { latitude: location.fix.latitude, longitude: location.fix.longitude }
    : null;
  const plannedPoints = routePoints(routeOrigin, routePlan);
  const plannedDistance = routeDistanceMeters(routeOrigin, routePlan);

  function persistActivities(next: ActivityState) {
    setActivityState(next);
    void saveActivityState(next);
  }

  function handleSetHome() {
    if (!currentHexId) {
      return;
    }
    persistActivities(setHomeTile(activityState, currentHexId));
  }

  function handleEndActivity() {
    const ended = endActivity(activityState, currentHexId, new Date().toISOString());
    persistActivities(ended.state);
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

  function handleMapPress(event: MapPressEvent) {
    if (!pickMode) {
      return;
    }
    const point = event.nativeEvent.coordinate;
    if (pickMode === 'destination') {
      setRoutePlan((previous) => ({ ...previous, destination: point }));
    } else {
      setRoutePlan((previous) => addCheckpoint(previous, point));
    }
    setPickMode(null);
    setRouteError(null);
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
    } catch {
      setRouteError('Could not open Google Maps.');
    }
  }

  function handleFollowMe() {
    setFollowUser(true);
    if (!location.fix) {
      return;
    }
    mapRef.current?.animateToRegion(
      {
        latitude: location.fix.latitude,
        longitude: location.fix.longitude,
        latitudeDelta: region.latitudeDelta,
        longitudeDelta: region.longitudeDelta,
      },
      250,
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Explory</Text>
        <Text style={styles.body}>
          This slice runs on iPhone and Android. Open the project with Expo Go or a development
          build to use Google Maps and GPS.
        </Text>
        <StatusBar style="dark" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        initialRegion={FALLBACK_REGION}
        followsUserLocation={followUser}
        showsUserLocation
        showsMyLocationButton={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        moveOnMarkerPress={false}
        cacheEnabled
        loadingEnabled
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setMapSize((previous) =>
            previous.width === width && previous.height === height ? previous : { width, height },
          );
        }}
        onRegionChangeComplete={(next: Region) => {
          setRegion((previous) => (regionsClose(previous, next) ? previous : next));
        }}
        onPanDrag={() => setFollowUser(false)}
        onPress={handleMapPress}
      >
        {visibleHexes.map((hex) => {
          const visitCount = visits[hex.id]?.visits ?? 0;
          const isCurrent = currentHex?.id === hex.id;
          const isHome = activityState.homeHexId === hex.id;
          return (
            <Polygon
              key={hex.id}
              coordinates={hex.coordinates}
              strokeColor={isHome ? '#1D4ED8' : isCurrent ? '#0F766E' : visitCount > 0 ? '#9A3412' : '#334155'}
              strokeWidth={isHome || isCurrent ? 2.5 : 1}
              fillColor={
                visitCount > 0
                  ? heatFill(visitCount, peakVisits)
                  : isCurrent
                    ? 'rgba(15, 118, 110, 0.16)'
                    : 'rgba(15, 23, 42, 0.06)'
              }
              tappable={false}
            />
          );
        })}
        {plannedPoints.length > 1 ? (
          <Polyline coordinates={plannedPoints} strokeColor="#1D4ED8" strokeWidth={3} />
        ) : null}
        {routePlan.checkpoints.map((checkpoint, index) => (
          <Marker
            key={`checkpoint-${index}-${checkpoint.latitude}-${checkpoint.longitude}`}
            coordinate={checkpoint}
            title={`Checkpoint ${index + 1}`}
            pinColor="#D97706"
          />
        ))}
        {routePlan.destination ? (
          <Marker coordinate={routePlan.destination} title="Destination" pinColor="#1D4ED8" />
        ) : null}
      </MapView>

      <View style={styles.hud} pointerEvents="box-none">
        <View style={styles.card}>
          <Text style={styles.kicker}>Explory</Text>
          <Text style={styles.count}>{discovered}</Text>
          <Text style={styles.caption}>
            {discovered === 1 ? 'hex discovered' : 'hexes discovered'}
          </Text>
          {currentHex ? (
            <Text style={styles.meta}>Standing in {currentHex.id}</Text>
          ) : (
            <Text style={styles.meta}>Waiting for GPS…</Text>
          )}
          {activityState.homeHexId ? (
            <Text style={styles.meta}>Home {activityState.homeHexId}</Text>
          ) : (
            <Text style={styles.meta}>No home tile yet</Text>
          )}
          {currentActivity ? (
            <Text style={styles.meta}>Activity in progress</Text>
          ) : (
            <Text style={styles.meta}>No active activity</Text>
          )}
          {location.fix?.accuracy != null ? (
            <Text style={styles.meta}>GPS ±{Math.round(location.fix.accuracy)} m</Text>
          ) : null}
          {routePlan.destination ? (
            <Text style={styles.meta}>
              Route {formatDistance(plannedDistance)}
              {routePlan.checkpoints.length > 0
                ? ` · ${routePlan.checkpoints.length} checkpoint${routePlan.checkpoints.length === 1 ? '' : 's'}`
                : ''}
            </Text>
          ) : null}
          {pickMode ? (
            <Text style={styles.meta}>
              Tap the map to set the {pickMode === 'destination' ? 'destination' : 'checkpoint'}.
            </Text>
          ) : null}
          {routeError ? <Text style={styles.meta}>{routeError}</Text> : null}
        </View>

        <View style={styles.actions}>
          <Pressable
            style={[styles.actionButton, !currentHexId && styles.actionDisabled]}
            onPress={handleSetHome}
            disabled={!currentHexId}
          >
            <Text style={styles.actionLabel}>
              {activityState.homeHexId === currentHexId ? 'Home tile set' : 'Set home tile'}
            </Text>
          </Pressable>
          {currentActivity ? (
            <Pressable style={styles.endButton} onPress={handleEndActivity}>
              <Text style={styles.actionLabel}>End activity</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.secondaryButton} onPress={() => setHistoryOpen(true)}>
            <Text style={styles.secondaryLabel}>Activities</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryButton}
            onPress={() => {
              setFollowUser(false);
              setPickMode('destination');
            }}
          >
            <Text style={styles.secondaryLabel}>
              {routePlan.destination ? 'Move destination' : 'Pick destination'}
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.secondaryButton,
              (!routePlan.destination || routePlan.checkpoints.length >= MAX_CHECKPOINTS) &&
                styles.actionDisabled,
            ]}
            disabled={!routePlan.destination || routePlan.checkpoints.length >= MAX_CHECKPOINTS}
            onPress={() => {
              setFollowUser(false);
              setPickMode('checkpoint');
            }}
          >
            <Text style={styles.secondaryLabel}>Add checkpoint</Text>
          </Pressable>
          {routePlan.destination ? (
            <Pressable style={styles.actionButton} onPress={() => void handleOpenInGoogleMaps()}>
              <Text style={styles.actionLabel}>Open in Google Maps</Text>
            </Pressable>
          ) : null}
          {routePlan.destination || routePlan.checkpoints.length > 0 ? (
            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                setRoutePlan(emptyRoutePlan());
                setPickMode(null);
                setRouteError(null);
              }}
            >
              <Text style={styles.secondaryLabel}>Clear route</Text>
            </Pressable>
          ) : null}
          {!followUser ? (
            <Pressable style={styles.actionButton} onPress={handleFollowMe}>
              <Text style={styles.actionLabel}>Follow me</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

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

function regionsClose(a: MapRegion, b: MapRegion): boolean {
  return (
    Math.abs(a.latitude - b.latitude) < REGION_EPSILON &&
    Math.abs(a.longitude - b.longitude) < REGION_EPSILON &&
    Math.abs(a.latitudeDelta - b.latitudeDelta) < REGION_EPSILON &&
    Math.abs(a.longitudeDelta - b.longitudeDelta) < REGION_EPSILON
  );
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
    backgroundColor: '#E2E8F0',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
    gap: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0F172A',
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    color: '#334155',
    textAlign: 'center',
  },
  hud: {
    position: 'absolute',
    top: 56,
    left: 16,
    right: 16,
    gap: 12,
  },
  card: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(248, 250, 252, 0.94)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minWidth: 168,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  kicker: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#0F766E',
  },
  count: {
    marginTop: 4,
    fontSize: 36,
    fontWeight: '800',
    color: '#0F172A',
  },
  caption: {
    fontSize: 14,
    color: '#334155',
  },
  meta: {
    marginTop: 6,
    fontSize: 12,
    color: '#475569',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#0F766E',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  actionDisabled: {
    opacity: 0.5,
  },
  endButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#9A3412',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(248, 250, 252, 0.94)',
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
    bottom: 32,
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
    bottom: 32,
    backgroundColor: 'rgba(248, 250, 252, 0.96)',
    borderRadius: 14,
    padding: 14,
  },
  bannerText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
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
