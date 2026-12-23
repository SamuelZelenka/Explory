import type { LatLng, MapRegion, MapSize } from './hex';

export const MAX_MERCATOR_LAT = 85.05112878;
export const MAP_TILE_SIZE = 256;
export const MIN_MAP_ZOOM = 2;
export const MAX_MAP_ZOOM = 14;

export type MercatorPoint = {
  x: number;
  y: number;
};

export type TileId = {
  z: number;
  x: number;
  y: number;
};

export function clampLatitude(latitude: number): number {
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude));
}

export function lonToMercatorX(longitude: number): number {
  return (longitude + 180) / 360;
}

export function latToMercatorY(latitude: number): number {
  const rad = (clampLatitude(latitude) * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

export function mercatorXToLon(x: number): number {
  return x * 360 - 180;
}

export function mercatorYToLat(y: number): number {
  const n = Math.PI - 2 * Math.PI * y;
  return (180 / Math.PI) * Math.atan(Math.sinh(n));
}

export function projectMercator(point: LatLng): MercatorPoint {
  return {
    x: lonToMercatorX(point.longitude),
    y: latToMercatorY(point.latitude),
  };
}

export function unprojectMercator(point: MercatorPoint): LatLng {
  return {
    longitude: mercatorXToLon(point.x),
    latitude: mercatorYToLat(point.y),
  };
}

export function regionBounds(region: MapRegion): {
  west: number;
  east: number;
  north: number;
  south: number;
} {
  return {
    west: region.longitude - region.longitudeDelta / 2,
    east: region.longitude + region.longitudeDelta / 2,
    north: region.latitude + region.latitudeDelta / 2,
    south: region.latitude - region.latitudeDelta / 2,
  };
}

export function regionMercatorSpan(region: MapRegion): { width: number; height: number } {
  const bounds = regionBounds(region);
  return {
    width: Math.max(lonToMercatorX(bounds.east) - lonToMercatorX(bounds.west), 1e-12),
    height: Math.max(latToMercatorY(bounds.south) - latToMercatorY(bounds.north), 1e-12),
  };
}

export function latLngToScreen(point: LatLng, region: MapRegion, size: MapSize): { x: number; y: number } {
  const bounds = regionBounds(region);
  const span = regionMercatorSpan(region);
  const projected = projectMercator(point);
  return {
    x: ((projected.x - lonToMercatorX(bounds.west)) / span.width) * size.width,
    y: ((projected.y - latToMercatorY(bounds.north)) / span.height) * size.height,
  };
}

export function screenToLatLng(x: number, y: number, region: MapRegion, size: MapSize): LatLng {
  const bounds = regionBounds(region);
  const span = regionMercatorSpan(region);
  return unprojectMercator({
    x: lonToMercatorX(bounds.west) + (x / size.width) * span.width,
    y: latToMercatorY(bounds.north) + (y / size.height) * span.height,
  });
}

export function fitRegionToMercatorSize(region: MapRegion, mapSize: MapSize): MapRegion {
  if (mapSize.width <= 0 || mapSize.height <= 0 || region.latitudeDelta <= 0) {
    return region;
  }
  const north = region.latitude + region.latitudeDelta / 2;
  const south = region.latitude - region.latitudeDelta / 2;
  const mercatorHeight = Math.max(latToMercatorY(south) - latToMercatorY(north), 1e-12);
  const mercatorWidth = mercatorHeight * (mapSize.width / mapSize.height);
  const longitudeDelta = mercatorWidth * 360;
  if (Math.abs(longitudeDelta - region.longitudeDelta) < 1e-12) {
    return region;
  }
  return { ...region, longitudeDelta };
}

export function panRegionByPixels(
  region: MapRegion,
  mapSize: MapSize,
  dx: number,
  dy: number,
): MapRegion {
  if (mapSize.width <= 0 || mapSize.height <= 0) {
    return region;
  }
  const span = regionMercatorSpan(region);
  const center = projectMercator(region);
  return {
    ...region,
    ...unprojectMercator({
      x: center.x - (dx / mapSize.width) * span.width,
      y: center.y - (dy / mapSize.height) * span.height,
    }),
  };
}

export function zoomForRegion(region: MapRegion, mapSize: MapSize): number {
  if (mapSize.width <= 0) {
    return MIN_MAP_ZOOM;
  }
  const span = regionMercatorSpan(region);
  const zoom = Math.log2(mapSize.width / (span.width * MAP_TILE_SIZE));
  return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Math.round(zoom)));
}

export function tilesForRegion(region: MapRegion, mapSize: MapSize): TileId[] {
  const zoom = zoomForRegion(region, mapSize);
  const scale = 2 ** zoom;
  const bounds = regionBounds(region);
  const minX = Math.floor(lonToMercatorX(bounds.west) * scale);
  const maxX = Math.floor(lonToMercatorX(bounds.east) * scale);
  const minY = Math.floor(latToMercatorY(bounds.north) * scale);
  const maxY = Math.floor(latToMercatorY(bounds.south) * scale);
  const tiles: TileId[] = [];
  for (let x = minX - 1; x <= maxX + 1; x += 1) {
    for (let y = minY - 1; y <= maxY + 1; y += 1) {
      if (y < 0 || y >= scale) {
        continue;
      }
      const wrappedX = ((x % scale) + scale) % scale;
      tiles.push({ z: zoom, x: wrappedX, y });
    }
  }
  return tiles;
}

export function tileScreenRect(
  tile: TileId,
  region: MapRegion,
  mapSize: MapSize,
): { x: number; y: number; size: number } {
  const scale = 2 ** tile.z;
  const bounds = regionBounds(region);
  const span = regionMercatorSpan(region);
  const tileX = tile.x / scale;
  const tileY = tile.y / scale;
  const tileSpan = 1 / scale;
  return {
    x: ((tileX - lonToMercatorX(bounds.west)) / span.width) * mapSize.width,
    y: ((tileY - latToMercatorY(bounds.north)) / span.height) * mapSize.height,
    size: (tileSpan / span.width) * mapSize.width,
  };
}

export function tileKey(tile: TileId): string {
  return `${tile.z}/${tile.x}/${tile.y}`;
}
