import type { LatLng } from './hex';

export const MAX_CHECKPOINTS = 9;

export type RoutePlan = {
  destination: LatLng | null;
  checkpoints: LatLng[];
};

export function emptyRoutePlan(): RoutePlan {
  return { destination: null, checkpoints: [] };
}

export function haversineMeters(from: LatLng, to: LatLng): number {
  const earthRadius = 6371000;
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const dLat = toRadians(to.latitude - from.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function routePoints(origin: LatLng | null, plan: RoutePlan): LatLng[] {
  if (!plan.destination) {
    return [];
  }
  return [...(origin ? [origin] : []), ...plan.checkpoints, plan.destination];
}

export function routeDistanceMeters(origin: LatLng | null, plan: RoutePlan): number {
  const points = routePoints(origin, plan);
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineMeters(points[i - 1], points[i]);
  }
  return total;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(meters >= 10000 ? 0 : 1)} km`;
}

export function googleMapsDirectionsUrl(origin: LatLng | null, plan: RoutePlan): string | null {
  if (!plan.destination) {
    return null;
  }
  const params = new URLSearchParams({
    api: '1',
    destination: formatLatLng(plan.destination),
    travelmode: 'walking',
  });
  if (origin) {
    params.set('origin', formatLatLng(origin));
  }
  if (plan.checkpoints.length > 0) {
    params.set('waypoints', plan.checkpoints.map(formatLatLng).join('|'));
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function addCheckpoint(plan: RoutePlan, point: LatLng): RoutePlan {
  if (plan.checkpoints.length >= MAX_CHECKPOINTS) {
    return plan;
  }
  return { ...plan, checkpoints: [...plan.checkpoints, point] };
}

function formatLatLng(point: LatLng): string {
  return `${point.latitude.toFixed(6)},${point.longitude.toFixed(6)}`;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
