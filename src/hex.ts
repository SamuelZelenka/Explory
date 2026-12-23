export type LatLng = {
  latitude: number;
  longitude: number;
};

export type Axial = {
  q: number;
  r: number;
};

export type HexId = string;

/** Circumradius of each hexagon, in ground meters. */
export const HEX_SIZE_METERS = 35;

const METERS_PER_DEG_LAT = 110540;
const METERS_PER_DEG_LNG_EQUATOR = 111320;
const SQRT3 = Math.sqrt(3);

export function hexId(band: number, axial: Axial): HexId {
  return `${band}:${axial.q}:${axial.r}`;
}

export function parseHexId(id: HexId): { band: number; axial: Axial } {
  const [bandText, qText, rText] = id.split(':');
  return {
    band: Number(bandText),
    axial: { q: Number(qText), r: Number(rText) },
  };
}

/** Latitude band keeps the local meter projection stable while walking a city. */
export function latitudeBand(latitude: number): number {
  return Math.round(latitude);
}

export function metersPerDegreeLng(band: number): number {
  const cosine = Math.cos((band * Math.PI) / 180);
  return METERS_PER_DEG_LNG_EQUATOR * Math.max(Math.abs(cosine), 0.01);
}

export function project(point: LatLng, band: number): { x: number; y: number } {
  return {
    x: point.longitude * metersPerDegreeLng(band),
    y: point.latitude * METERS_PER_DEG_LAT,
  };
}

export function unproject(x: number, y: number, band: number): LatLng {
  return {
    latitude: y / METERS_PER_DEG_LAT,
    longitude: x / metersPerDegreeLng(band),
  };
}

export function axialToMeters(axial: Axial, size = HEX_SIZE_METERS): { x: number; y: number } {
  return {
    x: size * (SQRT3 * axial.q + (SQRT3 / 2) * axial.r),
    y: size * ((3 / 2) * axial.r),
  };
}

export function metersToAxial(x: number, y: number, size = HEX_SIZE_METERS): Axial {
  const q = ((SQRT3 / 3) * x - (1 / 3) * y) / size;
  const r = ((2 / 3) * y) / size;
  return cubeRound(q, r);
}

export function cubeRound(fracQ: number, fracR: number): Axial {
  const fracS = -fracQ - fracR;
  let q = Math.round(fracQ);
  let r = Math.round(fracR);
  let s = Math.round(fracS);

  const qDiff = Math.abs(q - fracQ);
  const rDiff = Math.abs(r - fracR);
  const sDiff = Math.abs(s - fracS);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }

  return { q, r };
}

export function hexDistance(a: Axial, b: Axial): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

export function hexDistanceBetweenIds(fromId: HexId, toId: HexId): number {
  const from = parseHexId(fromId);
  const to = parseHexId(toId);
  if (from.band !== to.band) {
    return Number.POSITIVE_INFINITY;
  }
  return hexDistance(from.axial, to.axial);
}

export function hexAt(point: LatLng, size = HEX_SIZE_METERS): { id: HexId; band: number; axial: Axial } {
  const band = latitudeBand(point.latitude);
  const { x, y } = project(point, band);
  const axial = metersToAxial(x, y, size);
  return { id: hexId(band, axial), band, axial };
}

export function hexCenter(band: number, axial: Axial, size = HEX_SIZE_METERS): LatLng {
  const { x, y } = axialToMeters(axial, size);
  return unproject(x, y, band);
}

export function hexPolygon(band: number, axial: Axial, size = HEX_SIZE_METERS): LatLng[] {
  const center = axialToMeters(axial, size);
  const vertices: LatLng[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    vertices.push(
      unproject(center.x + size * Math.cos(angle), center.y + size * Math.sin(angle), band),
    );
  }
  return vertices;
}

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

export const MIN_HEX_PIXELS = 11;

export type MapSize = {
  width: number;
  height: number;
};

export function hexPixelSize(region: MapRegion, mapSize: MapSize, size = HEX_SIZE_METERS): number {
  if (mapSize.width <= 0 || mapSize.height <= 0 || region.latitudeDelta <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  const metersPerPixel = (region.latitudeDelta * METERS_PER_DEG_LAT) / mapSize.height;
  const hexHeightMeters = size * 2;
  return hexHeightMeters / metersPerPixel;
}

export function shouldShowGrid(region: MapRegion, mapSize: MapSize, size = HEX_SIZE_METERS): boolean {
  return hexPixelSize(region, mapSize, size) >= MIN_HEX_PIXELS;
}

/** Keep hexes regular by matching longitude span to the map aspect ratio. */
export function fitRegionToMapSize(region: MapRegion, mapSize: MapSize): MapRegion {
  if (mapSize.width <= 0 || mapSize.height <= 0 || region.latitudeDelta <= 0) {
    return region;
  }
  const heightMeters = region.latitudeDelta * METERS_PER_DEG_LAT;
  const widthMeters = heightMeters * (mapSize.width / mapSize.height);
  const longitudeDelta = widthMeters / metersPerDegreeLng(latitudeBand(region.latitude));
  if (Math.abs(longitudeDelta - region.longitudeDelta) < 1e-12) {
    return region;
  }
  return { ...region, longitudeDelta };
}

export function hexesInRegion(region: MapRegion, size = HEX_SIZE_METERS): Array<{
  id: HexId;
  band: number;
  axial: Axial;
  coordinates: LatLng[];
}> {
  const band = latitudeBand(region.latitude);
  const hexPadLat = (size * 2.4) / METERS_PER_DEG_LAT;
  const hexPadLng = (size * 2.4) / metersPerDegreeLng(band);
  const south = region.latitude - region.latitudeDelta / 2 - hexPadLat;
  const north = region.latitude + region.latitudeDelta / 2 + hexPadLat;
  const west = region.longitude - region.longitudeDelta / 2 - hexPadLng;
  const east = region.longitude + region.longitudeDelta / 2 + hexPadLng;

  const corners: LatLng[] = [
    { latitude: south, longitude: west },
    { latitude: south, longitude: east },
    { latitude: north, longitude: west },
    { latitude: north, longitude: east },
  ];

  let minQ = Infinity;
  let maxQ = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;

  for (const corner of corners) {
    const { x, y } = project(corner, band);
    const axial = metersToAxial(x, y, size);
    minQ = Math.min(minQ, axial.q);
    maxQ = Math.max(maxQ, axial.q);
    minR = Math.min(minR, axial.r);
    maxR = Math.max(maxR, axial.r);
  }

  minQ -= 1;
  maxQ += 1;
  minR -= 1;
  maxR += 1;

  const hexes: Array<{ id: HexId; band: number; axial: Axial; coordinates: LatLng[] }> = [];
  for (let q = minQ; q <= maxQ; q += 1) {
    for (let r = minR; r <= maxR; r += 1) {
      const axial = { q, r };
      const polygon = hexPolygon(band, axial, size);
      const overlaps = polygon.some(
        (vertex) =>
          vertex.latitude >= south &&
          vertex.latitude <= north &&
          vertex.longitude >= west &&
          vertex.longitude <= east,
      );
      const center = hexCenter(band, axial, size);
      const centerInside =
        center.latitude >= south &&
        center.latitude <= north &&
        center.longitude >= west &&
        center.longitude <= east;
      if (!overlaps && !centerInside) {
        continue;
      }
      hexes.push({
        id: hexId(band, axial),
        band,
        axial,
        coordinates: polygon,
      });
    }
  }
  return hexes;
}
