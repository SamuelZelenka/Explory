import { useEffect, useState } from 'react';
import * as Location from 'expo-location';

export type LocationFix = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export type ForegroundLocationState = {
  permission: 'pending' | 'granted' | 'denied';
  fix: LocationFix | null;
  error: string | null;
};

export function useForegroundLocation(): ForegroundLocationState {
  const [permission, setPermission] = useState<ForegroundLocationState['permission']>('pending');
  const [fix, setFix] = useState<LocationFix | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function start() {
      try {
        const current = await Location.getForegroundPermissionsAsync();
        let status = current.status;
        if (status !== Location.PermissionStatus.GRANTED) {
          const requested = await Location.requestForegroundPermissionsAsync();
          status = requested.status;
        }
        if (cancelled) {
          return;
        }
        if (status !== Location.PermissionStatus.GRANTED) {
          setPermission('denied');
          setError('Location permission is required to show your current hex, home tile, and activities.');
          return;
        }
        setPermission('granted');

        const first = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (!cancelled) {
          setFix({
            latitude: first.coords.latitude,
            longitude: first.coords.longitude,
            accuracy: first.coords.accuracy,
          });
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            distanceInterval: 3,
            timeInterval: 2000,
          },
          (update) => {
            setFix({
              latitude: update.coords.latitude,
              longitude: update.coords.longitude,
              accuracy: update.coords.accuracy,
            });
          },
        );
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Could not read GPS location.');
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, []);

  return { permission, fix, error };
}
