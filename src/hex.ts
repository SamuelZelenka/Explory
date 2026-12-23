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

const MAX_VISIBLE_HEXES = 450;

export function hexesInRegion(region: MapRegion, size = HEX_SIZE_METERS): Array<{
  id: HexId;
  band: number;
  axial: Axial;
  coordinates: LatLng[];
}> {
  const band = latitudeBand(region.latitude);
  const padLat = region.latitudeDelta * 0.6;
  const padLng = region.longitudeDelta * 0.6;
  const south = region.latitude - padLat;
  const north = region.latitude + padLat;
  const west = region.longitude - padLng;
  const east = region.longitude + padLng;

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
      const center = hexCenter(band, axial, size);
      if (
        center.latitude < south - 0.002 ||
        center.latitude > north + 0.002 ||
        center.longitude < west - 0.002 ||
        center.longitude > east + 0.002
      ) {
        continue;
      }
      hexes.push({
        id: hexId(band, axial),
        band,
        axial,
        coordinates: hexPolygon(band, axial, size),
      });
      if (hexes.length >= MAX_VISIBLE_HEXES) {
        return hexes;
      }
    }
  }
  return hexes;
}

export function shouldShowGrid(region: MapRegion): boolean {
  return region.latitudeDelta < 0.08;
}
