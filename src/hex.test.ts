import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  HEX_SIZE_METERS,
  fitRegionToMapSize,
  hexAt,
  hexCenter,
  hexPolygon,
  hexesInRegion,
  metersPerDegreeLng,
  metersToAxial,
  axialToMeters,
} from './hex';
import { parseDiscoveryState, serializeDiscoveryState } from './discoveryState';

const STOCKHOLM = { latitude: 59.3293, longitude: 18.0686 };

describe('hex grid', () => {
  it('assigns a stable id to the same GPS point', () => {
    const first = hexAt(STOCKHOLM);
    const second = hexAt({ ...STOCKHOLM });
    assert.equal(first.id, second.id);
  });

  it('round-trips axial coordinates through meters', () => {
    const axial = { q: 12, r: -7 };
    const meters = axialToMeters(axial);
    assert.deepEqual(metersToAxial(meters.x, meters.y), axial);
  });

  it('places a point inside the hex reported for that point', () => {
    const hex = hexAt(STOCKHOLM);
    const center = hexCenter(hex.band, hex.axial);
    const again = hexAt(center);
    assert.equal(again.id, hex.id);
  });

  it('changes hex after walking farther than one tile', () => {
    const start = hexAt(STOCKHOLM);
    const north = hexAt({
      latitude: STOCKHOLM.latitude + (HEX_SIZE_METERS * 3) / 110540,
      longitude: STOCKHOLM.longitude,
    });
    assert.notEqual(start.id, north.id);
  });

  it('builds a six-vertex polygon around the hex', () => {
    const hex = hexAt(STOCKHOLM);
    const polygon = hexPolygon(hex.band, hex.axial);
    assert.equal(polygon.length, 6);
    for (const vertex of polygon) {
      assert.equal(hexAt(vertex).band, hex.band);
    }
  });

  it('covers the visible map region with nearby hexes', () => {
    const hexes = hexesInRegion({
      ...STOCKHOLM,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    });
    assert.ok(hexes.length > 10);
    assert.ok(hexes.some((hex) => hex.id === hexAt(STOCKHOLM).id));
  });

  it('fits longitude span so hexes stay regular on wide screens', () => {
    const fitted = fitRegionToMapSize(
      { ...STOCKHOLM, latitudeDelta: 0.012, longitudeDelta: 0.012 },
      { width: 1280, height: 800 },
    );
    const heightMeters = fitted.latitudeDelta * 110540;
    const widthMeters = fitted.longitudeDelta * metersPerDegreeLng(59);
    assert.ok(Math.abs(widthMeters / heightMeters - 1280 / 800) < 0.001);
  });
});

describe('discovery persistence', () => {
  it('round-trips discovered hex ids', () => {
    const ids = ['59:1:2', '59:1:3'];
    assert.deepEqual(parseDiscoveryState(serializeDiscoveryState(ids)), ids);
  });

  it('returns an empty list for missing or invalid storage', () => {
    assert.deepEqual(parseDiscoveryState(null), []);
    assert.deepEqual(parseDiscoveryState('not-json'), []);
  });
});
