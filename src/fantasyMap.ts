import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

import { tileKey, type TileId } from './mercator';

export const FANTASY_TILE_URL = 'https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf';
export const MAP_USER_AGENT = 'Explory/1.0 (https://github.com/SamuelZelenka/Explory)';
export const MAP_ATTRIBUTION = 'OpenFreeMap © OpenMapTiles · Data from OpenStreetMap';
export const MAP_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

export type FantasyPath = {
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillRule?: 'evenodd' | 'nonzero';
};

export type FantasyTile = {
  id: TileId;
  extent: number;
  paths: FantasyPath[];
};

const tileCache = new Map<string, Promise<FantasyTile>>();

export function fantasyTileUrl(tile: TileId): string {
  return FANTASY_TILE_URL.replace('{z}', String(tile.z)).replace('{x}', String(tile.x)).replace('{y}', String(tile.y));
}

export function loadFantasyTile(tile: TileId): Promise<FantasyTile> {
  const key = tileKey(tile);
  const cached = tileCache.get(key);
  if (cached) {
    return cached;
  }
  const pending = fetchFantasyTile(tile).catch((error) => {
    tileCache.delete(key);
    throw error;
  });
  tileCache.set(key, pending);
  return pending;
}

export function decodeFantasyTile(tile: TileId, bytes: Uint8Array): FantasyTile {
  const decoded = new VectorTile(new PbfReader(bytes));
  const extent = decoded.layers.water?.extent ?? decoded.layers.landcover?.extent ?? 4096;
  const paths: FantasyPath[] = [];
  drawLayer(decoded, 'landcover', paths, (feature) => landcoverStyle(feature));
  drawLayer(decoded, 'landuse', paths, (feature) => landuseStyle(feature));
  drawLayer(decoded, 'park', paths, () => ({ fill: '#b7c48a', stroke: '#5c6b3a', strokeWidth: 1.2 }));
  drawLayer(decoded, 'water', paths, () => ({
    fill: '#7f9eaa',
    stroke: '#2c2416',
    strokeWidth: 2.4,
    fillRule: 'evenodd',
  }));
  drawLayer(decoded, 'waterway', paths, () => ({ stroke: '#3d5c68', strokeWidth: 2.2 }));
  if (tile.z >= 12) {
    drawLayer(decoded, 'building', paths, () => ({
      fill: '#d9c7a0',
      stroke: '#5c4a36',
      strokeWidth: 0.8,
      fillRule: 'evenodd',
    }));
  }
  drawLayer(decoded, 'transportation', paths, (feature) => roadStyle(feature, tile.z));
  drawLayer(decoded, 'boundary', paths, () => ({ stroke: '#3b2a1a', strokeWidth: 1.4 }));
  return { id: tile, extent, paths };
}

async function fetchFantasyTile(tile: TileId): Promise<FantasyTile> {
  const response = await fetch(fantasyTileUrl(tile), {
    headers: {
      Accept: 'application/vnd.mapbox-vector-tile',
      'User-Agent': MAP_USER_AGENT,
    },
  });
  if (response.status === 204 || response.status === 404) {
    return { id: tile, extent: 4096, paths: [] };
  }
  if (!response.ok) {
    throw new Error(`Map tile ${tileKey(tile)} failed`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  return decodeFantasyTile(tile, bytes);
}

function drawLayer(
  tile: VectorTile,
  name: string,
  paths: FantasyPath[],
  styleFor: (feature: VectorTileFeature) => Omit<FantasyPath, 'd'> | null,
): void {
  const layer = tile.layers[name];
  if (!layer) {
    return;
  }
  for (let index = 0; index < layer.length; index += 1) {
    const feature = layer.feature(index);
    const style = styleFor(feature);
    if (!style) {
      continue;
    }
    const d = geometryPath(feature);
    if (!d) {
      continue;
    }
    paths.push({ d, ...style });
  }
}

function geometryPath(feature: VectorTileFeature): string | null {
  const geometry = feature.loadGeometry();
  if (geometry.length === 0) {
    return null;
  }
  const parts: string[] = [];
  for (const ring of geometry) {
    if (ring.length === 0) {
      continue;
    }
    parts.push(`M${ring[0].x} ${ring[0].y}`);
    for (let index = 1; index < ring.length; index += 1) {
      parts.push(`L${ring[index].x} ${ring[index].y}`);
    }
    if (feature.type === 3) {
      parts.push('Z');
    }
  }
  return parts.length > 0 ? parts.join('') : null;
}

function landcoverStyle(feature: VectorTileFeature): Omit<FantasyPath, 'd'> {
  const kind = String(feature.properties.class ?? '');
  if (kind === 'wood' || kind === 'forest') {
    return { fill: '#8f9a62' };
  }
  if (kind === 'grass' || kind === 'wetland') {
    return { fill: '#c3c48a' };
  }
  if (kind === 'sand') {
    return { fill: '#e2d0a0' };
  }
  if (kind === 'ice' || kind === 'snow') {
    return { fill: '#efe6d2' };
  }
  return { fill: '#cfc48a' };
}

function landuseStyle(feature: VectorTileFeature): Omit<FantasyPath, 'd'> | null {
  const kind = String(feature.properties.class ?? '');
  if (kind === 'park' || kind === 'cemetery' || kind === 'wood' || kind === 'grass') {
    return { fill: '#b7c48a' };
  }
  if (kind === 'residential' || kind === 'suburb' || kind === 'neighbourhood') {
    return { fill: '#d4c094' };
  }
  if (kind === 'industrial' || kind === 'commercial') {
    return { fill: '#cbb892' };
  }
  return { fill: '#d8c79a' };
}

function roadStyle(feature: VectorTileFeature, zoom: number): Omit<FantasyPath, 'd'> | null {
  const kind = String(feature.properties.class ?? '');
  if (kind === 'ferry' || kind === 'aerialway') {
    return null;
  }
  if (kind === 'motorway' || kind === 'trunk' || kind === 'primary') {
    return { stroke: '#5a4632', strokeWidth: 3.2 };
  }
  if (kind === 'secondary' || kind === 'tertiary') {
    return { stroke: '#6b5640', strokeWidth: 2.2 };
  }
  if (zoom < 12 && (kind === 'minor' || kind === 'service' || kind === 'path' || kind === 'track')) {
    return null;
  }
  if (kind === 'path' || kind === 'track') {
    return { stroke: '#8a735c', strokeWidth: 1.1 };
  }
  if (kind === 'rail' || kind === 'transit') {
    return { stroke: '#4a3b2c', strokeWidth: 1.4 };
  }
  return { stroke: '#7a6550', strokeWidth: 1.4 };
}
