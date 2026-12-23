import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Polygon, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

import { loadDiscoveredHexes, saveDiscoveredHexes } from './src/discoveryStorage';
import {
  hexAt,
  hexesInRegion,
  shouldShowGrid,
  type HexId,
  type MapRegion,
} from './src/hex';
import { useForegroundLocation } from './src/useForegroundLocation';

const FALLBACK_REGION: MapRegion = {
  latitude: 59.3293,
  longitude: 18.0686,
  latitudeDelta: 0.012,
  longitudeDelta: 0.012,
};

const MAX_DISCOVERY_ACCURACY_METERS = 40;

export default function App() {
  const location = useForegroundLocation();
  const mapRef = useRef<MapView | null>(null);
  const [discovered, setDiscovered] = useState<Set<HexId>>(new Set());
  const [hydrated, setHydrated] = useState(false);
  const [region, setRegion] = useState<MapRegion>(FALLBACK_REGION);
  const [followUser, setFollowUser] = useState(true);
  const centeredOnce = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void loadDiscoveredHexes().then((hexIds) => {
      if (!cancelled) {
        setDiscovered(new Set(hexIds));
        setHydrated(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentHex = location.fix ? hexAt(location.fix) : null;
  const currentHexId = currentHex?.id ?? null;

  useEffect(() => {
    if (!hydrated || !location.fix || !currentHexId) {
      return;
    }
    const accuracy = location.fix.accuracy;
    if (accuracy != null && accuracy > MAX_DISCOVERY_ACCURACY_METERS) {
      return;
    }
    setDiscovered((previous) => {
      if (previous.has(currentHexId)) {
        return previous;
      }
      const next = new Set(previous);
      next.add(currentHexId);
      void saveDiscoveredHexes(next);
      return next;
    });
  }, [hydrated, location.fix, currentHexId]);

  useEffect(() => {
    if (!location.fix) {
      return;
    }
    const nextRegion: MapRegion = {
      latitude: location.fix.latitude,
      longitude: location.fix.longitude,
      latitudeDelta: region.latitudeDelta,
      longitudeDelta: region.longitudeDelta,
    };
    if (!centeredOnce.current) {
      centeredOnce.current = true;
      setRegion(nextRegion);
      mapRef.current?.animateToRegion(nextRegion, 400);
      return;
    }
    if (followUser) {
      setRegion((previous) => ({
        ...previous,
        latitude: location.fix!.latitude,
        longitude: location.fix!.longitude,
      }));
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
  }, [followUser, location.fix, region.latitudeDelta, region.longitudeDelta]);

  const visibleHexes = useMemo(() => {
    if (!shouldShowGrid(region)) {
      return [];
    }
    return hexesInRegion(region);
  }, [region]);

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
        showsUserLocation
        showsMyLocationButton={false}
        rotateEnabled={false}
        onRegionChangeComplete={(next: Region) => {
          setRegion(next);
        }}
        onPanDrag={() => setFollowUser(false)}
      >
        {visibleHexes.map((hex) => {
          const isDiscovered = discovered.has(hex.id);
          const isCurrent = currentHex?.id === hex.id;
          return (
            <Polygon
              key={hex.id}
              coordinates={hex.coordinates}
              strokeColor={isCurrent ? '#0F766E' : isDiscovered ? '#0F766E' : '#334155'}
              strokeWidth={isCurrent ? 2 : 1}
              fillColor={
                isDiscovered
                  ? 'rgba(15, 118, 110, 0.38)'
                  : isCurrent
                    ? 'rgba(15, 118, 110, 0.16)'
                    : 'rgba(15, 23, 42, 0.06)'
              }
            />
          );
        })}
      </MapView>

      <View style={styles.hud} pointerEvents="box-none">
        <View style={styles.card}>
          <Text style={styles.kicker}>Explory</Text>
          <Text style={styles.count}>{discovered.size}</Text>
          <Text style={styles.caption}>
            {discovered.size === 1 ? 'hex discovered' : 'hexes discovered'}
          </Text>
          {currentHex ? (
            <Text style={styles.meta}>Standing in {currentHex.id}</Text>
          ) : (
            <Text style={styles.meta}>Waiting for GPS…</Text>
          )}
          {location.fix?.accuracy != null ? (
            <Text style={styles.meta}>GPS ±{Math.round(location.fix.accuracy)} m</Text>
          ) : null}
        </View>

        {!followUser ? (
          <Pressable style={styles.followButton} onPress={() => setFollowUser(true)}>
            <Text style={styles.followLabel}>Follow me</Text>
          </Pressable>
        ) : null}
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

      {!shouldShowGrid(region) ? (
        <View style={styles.zoomBanner}>
          <Text style={styles.bannerText}>Zoom in to see the hex grid.</Text>
        </View>
      ) : null}

      <StatusBar style="dark" />
    </View>
  );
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
  followButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#0F766E',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  followLabel: {
    color: '#F8FAFC',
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
});
