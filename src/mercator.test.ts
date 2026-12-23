import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  fitRegionToMercatorSize,
  latLngToScreen,
  latToMercatorY,
  lonToMercatorX,
  panRegionByPixels,
  screenToLatLng,
  tilesForRegion,
  zoomForRegion,
} from './mercator';

const STOCKHOLM = { latitude: 59.3293, longitude: 18.0686 };
const PHONE = { width: 390, height: 844 };
const WALK_REGION = {
  ...STOCKHOLM,
  latitudeDelta: 0.012,
  longitudeDelta: 0.012,
};

describe('mercator map projection', () => {
  it('round-trips Stockholm through screen coordinates', () => {
    const region = fitRegionToMercatorSize(WALK_REGION, PHONE);
    const screen = latLngToScreen(STOCKHOLM, region, PHONE);
    const back = screenToLatLng(screen.x, screen.y, region, PHONE);
    assert.ok(Math.abs(back.latitude - STOCKHOLM.latitude) < 1e-9);
    assert.ok(Math.abs(back.longitude - STOCKHOLM.longitude) < 1e-9);
    assert.ok(Math.abs(screen.x - PHONE.width / 2) < 0.5);
    assert.ok(Math.abs(screen.y - PHONE.height / 2) < 0.5);
  });

  it('keeps Mercator aspect matched to the map size', () => {
    const fitted = fitRegionToMercatorSize(WALK_REGION, { width: 1280, height: 800 });
    const north = fitted.latitude + fitted.latitudeDelta / 2;
    const south = fitted.latitude - fitted.latitudeDelta / 2;
    const west = fitted.longitude - fitted.longitudeDelta / 2;
    const east = fitted.longitude + fitted.longitudeDelta / 2;
    const width = lonToMercatorX(east) - lonToMercatorX(west);
    const height = latToMercatorY(south) - latToMercatorY(north);
    assert.ok(Math.abs(width / height - 1280 / 800) < 1e-9);
  });

  it('pans in Mercator so a screen drag stays aligned', () => {
    const region = fitRegionToMercatorSize(WALK_REGION, PHONE);
    const panned = panRegionByPixels(region, PHONE, 40, -25);
    const before = latLngToScreen(STOCKHOLM, region, PHONE);
    const after = latLngToScreen(STOCKHOLM, panned, PHONE);
    assert.ok(Math.abs(after.x - (before.x + 40)) < 0.6);
    assert.ok(Math.abs(after.y - (before.y - 25)) < 0.6);
  });

  it('loads only the tiles needed for the current view', () => {
    const region = fitRegionToMercatorSize(WALK_REGION, PHONE);
    const zoom = zoomForRegion(region, PHONE);
    const tiles = tilesForRegion(region, PHONE);
    assert.ok(zoom >= 13 && zoom <= 16);
    assert.ok(tiles.length >= 1);
    assert.ok(tiles.length <= 16);
    assert.ok(tiles.every((tile) => tile.z === zoom));
  });
});
