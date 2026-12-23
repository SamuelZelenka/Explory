import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  emptyActivityState,
  endActivity,
  isAwayFromHome,
  parseActivityState,
  serializeActivityState,
  setActivityDescription,
  setHomeTile,
  shouldEndOnReturnHome,
  startActivity,
} from './activity';
import {
  hexAt,
  hexCenter,
  hexDistanceBetweenIds,
  hexId,
  hexesInRegion,
  shouldShowGrid,
} from './hex';
import { parseDiscoveryState, serializeDiscoveryState } from './discoveryState';
import {
  heatFill,
  parseVisitState,
  recordVisit,
  serializeVisitState,
  visitsFromDiscoveredIds,
} from './visits';
import {
  addCheckpoint,
  emptyRoutePlan,
  formatDistance,
  googleMapsDirectionsUrl,
  routeDistanceMeters,
} from './route';

const STOCKHOLM = { latitude: 59.3293, longitude: 18.0686 };
const WALK_REGION = {
  ...STOCKHOLM,
  latitudeDelta: 0.012,
  longitudeDelta: 0.012,
};
const PHONE = { width: 390, height: 844 };

describe('hex grid coverage', () => {
  it('covers the four corners of the visible map', () => {
    const hexes = hexesInRegion(WALK_REGION);
    const corners = [
      {
        latitude: WALK_REGION.latitude - WALK_REGION.latitudeDelta / 2,
        longitude: WALK_REGION.longitude - WALK_REGION.longitudeDelta / 2,
      },
      {
        latitude: WALK_REGION.latitude - WALK_REGION.latitudeDelta / 2,
        longitude: WALK_REGION.longitude + WALK_REGION.longitudeDelta / 2,
      },
      {
        latitude: WALK_REGION.latitude + WALK_REGION.latitudeDelta / 2,
        longitude: WALK_REGION.longitude - WALK_REGION.longitudeDelta / 2,
      },
      {
        latitude: WALK_REGION.latitude + WALK_REGION.latitudeDelta / 2,
        longitude: WALK_REGION.longitude + WALK_REGION.longitudeDelta / 2,
      },
    ];
    for (const corner of corners) {
      const id = hexAt(corner).id;
      assert.ok(
        hexes.some((hex) => hex.id === id),
        `missing corner hex ${id}`,
      );
    }
  });

  it('keeps drawing more than the old 450-hex cap at walking zoom', () => {
    const hexes = hexesInRegion({
      ...STOCKHOLM,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    });
    assert.ok(hexes.length > 450);
  });

  it('shows the grid at walking zoom and hides it only when tiles are tiny', () => {
    assert.equal(shouldShowGrid(WALK_REGION, PHONE), true);
    assert.equal(
      shouldShowGrid({ ...STOCKHOLM, latitudeDelta: 0.4, longitudeDelta: 0.4 }, PHONE),
      false,
    );
  });
});

describe('hex distance', () => {
  it('measures tile steps from a home hex', () => {
    const home = hexAt(STOCKHOLM);
    const neighborCenter = hexCenter(home.band, { q: home.axial.q + 1, r: home.axial.r });
    const twoAway = hexCenter(home.band, { q: home.axial.q + 2, r: home.axial.r });
    const threeAway = hexCenter(home.band, { q: home.axial.q + 3, r: home.axial.r });
    assert.equal(hexDistanceBetweenIds(home.id, hexAt(neighborCenter).id), 1);
    assert.equal(hexDistanceBetweenIds(home.id, hexAt(twoAway).id), 2);
    assert.equal(hexDistanceBetweenIds(home.id, hexAt(threeAway).id), 3);
  });
});

describe('visit heat map', () => {
  it('increments visits and persists them', () => {
    const first = recordVisit({}, '59:1:2', '2026-12-23T12:00:00.000Z');
    const second = recordVisit(first, '59:1:2', '2026-12-23T12:05:00.000Z');
    assert.equal(second['59:1:2']?.visits, 2);
    assert.deepEqual(parseVisitState(serializeVisitState(second)), second);
  });

  it('migrates previously discovered tiles to one visit', () => {
    const migrated = parseVisitState(serializeDiscoveryState(['59:4:5']));
    assert.equal(migrated['59:4:5']?.visits, 1);
    assert.deepEqual(visitsFromDiscoveredIds(['59:4:5'])['59:4:5']?.visits, 1);
  });

  it('paints hotter tiles with a stronger fill', () => {
    assert.notEqual(heatFill(1, 4), heatFill(4, 4));
  });
});

describe('home tile and activities', () => {
  const home = hexAt(STOCKHOLM);
  const near = hexId(home.band, { q: home.axial.q + 2, r: home.axial.r });
  const far = hexId(home.band, { q: home.axial.q + 3, r: home.axial.r });

  it('starts an activity only after going more than 2 tiles from home', () => {
    let state = setHomeTile(emptyActivityState(), home.id);
    assert.equal(isAwayFromHome(state.homeHexId, near), false);
    state = startActivity(state, near, '2026-12-23T12:00:00.000Z', 'a1');
    assert.equal(state.activeActivityId, null);
    assert.equal(isAwayFromHome(state.homeHexId, far), true);
    state = startActivity(state, far, '2026-12-23T12:01:00.000Z', 'a1');
    assert.equal(state.activeActivityId, 'a1');
  });

  it('ends when the user returns home and keeps an editable description', () => {
    let state = setHomeTile(emptyActivityState(), home.id);
    state = startActivity(state, far, '2026-12-23T12:01:00.000Z', 'a1');
    assert.equal(shouldEndOnReturnHome(state, home.id), true);
    const ended = endActivity(state, home.id, '2026-12-23T12:40:00.000Z');
    assert.equal(ended.ended?.id, 'a1');
    assert.equal(ended.state.activeActivityId, null);
    const described = setActivityDescription(ended.state, 'a1', '  Park loop  ');
    assert.equal(described.activities[0]?.description, 'Park loop');
    const roundTrip = parseActivityState(serializeActivityState(described));
    assert.equal(roundTrip.homeHexId, home.id);
    assert.equal(roundTrip.activities[0]?.description, 'Park loop');
  });
});

describe('discovery persistence', () => {
  it('round-trips discovered hex ids', () => {
    const ids = ['59:1:2', '59:1:3'];
    assert.deepEqual(parseDiscoveryState(serializeDiscoveryState(ids)), ids);
  });
});

describe('route planning', () => {
  const origin = { latitude: 59.3293, longitude: 18.0686 };
  const checkpoint = { latitude: 59.331, longitude: 18.07 };
  const destination = { latitude: 59.334, longitude: 18.075 };

  it('sums straight-line distance through checkpoints', () => {
    const plan = addCheckpoint({ destination, checkpoints: [] }, checkpoint);
    const total = routeDistanceMeters(origin, plan);
    assert.ok(total > 400);
    assert.ok(total < 900);
    assert.equal(formatDistance(850), '850 m');
    assert.equal(formatDistance(1500), '1.5 km');
  });

  it('builds a Google Maps directions URL with add-stop waypoints', () => {
    const plan = addCheckpoint({ destination, checkpoints: [] }, checkpoint);
    const url = googleMapsDirectionsUrl(origin, plan);
    assert.ok(url);
    assert.match(url, /^https:\/\/www\.google\.com\/maps\/dir\/\?/);
    assert.match(url, /api=1/);
    assert.match(url, /travelmode=walking/);
    assert.match(url, /waypoints=59\.331000%2C18\.070000/);
    assert.match(url, /destination=59\.334000%2C18\.075000/);
    assert.equal(googleMapsDirectionsUrl(origin, emptyRoutePlan()), null);
  });
});
