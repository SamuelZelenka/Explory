import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hexAt } from './hex';
import { importTimelineJson, parseCoordinateString, visitMapFromPoints } from './timelineImport';

const STOCKHOLM = { latitude: 59.3293, longitude: 18.0686 };

describe('Timeline import', () => {
  it('reads Takeout Records.json E7 coordinates', () => {
    const result = importTimelineJson(
      JSON.stringify({
        locations: [
          {
            latitudeE7: 593293000,
            longitudeE7: 180686000,
            timestamp: '2026-12-01T10:00:00.000Z',
          },
        ],
      }),
    );
    assert.equal(result.format, 'takeout-records');
    assert.equal(result.points.length, 1);
    assert.equal(result.visits[hexAt(STOCKHOLM).id]?.visits, 1);
  });

  it('reads Semantic Location History waypoints and visits', () => {
    const result = importTimelineJson(
      JSON.stringify({
        timelineObjects: [
          {
            placeVisit: {
              location: { latitudeE7: 593293000, longitudeE7: 180686000 },
              duration: { startTimestamp: '2026-12-01T10:00:00.000Z' },
            },
          },
          {
            activitySegment: {
              waypointPath: {
                waypoints: [{ latE7: 593400000, lngE7: 180800000 }],
              },
              duration: { startTimestamp: '2026-12-01T11:00:00.000Z' },
            },
          },
        ],
      }),
    );
    assert.equal(result.format, 'takeout-semantic');
    assert.ok(result.points.length >= 2);
  });

  it('reads Android Timeline degree strings and rawSignals', () => {
    const result = importTimelineJson(
      JSON.stringify({
        semanticSegments: [
          {
            startTime: '2026-12-01T10:00:00.000+01:00',
            timelinePath: [{ point: '59.3293°, 18.0686°', time: '2026-12-01T10:05:00.000+01:00' }],
          },
        ],
        rawSignals: [
          {
            position: {
              LatLng: '59.3400°, 18.0800°',
              timestamp: '2026-12-01T11:00:00.000+01:00',
            },
          },
        ],
      }),
    );
    assert.equal(result.format, 'android-timeline');
    assert.ok(result.points.length >= 2);
  });

  it('reads iPhone location-history geo strings', () => {
    const result = importTimelineJson(
      JSON.stringify([
        {
          startTime: '2026-12-01T10:00:00.000Z',
          visit: {
            topCandidate: {
              placeLocation: 'geo:59.3293,18.0686',
            },
          },
        },
        {
          startTime: '2026-12-01T11:00:00.000Z',
          timelinePath: [
            {
              point: 'geo:59.3400,18.0800',
              durationMinutesOffsetFromStartTime: '8',
            },
          ],
        },
      ]),
    );
    assert.equal(result.format, 'iphone-location-history');
    assert.equal(result.visits[hexAt(STOCKHOLM).id]?.visits, 1);
    assert.ok(result.points.length >= 2);
  });

  it('extracts a Semantic place visit once', () => {
    const result = importTimelineJson(
      JSON.stringify({
        timelineObjects: [
          {
            placeVisit: {
              location: { latitudeE7: 593293000, longitudeE7: 180686000 },
              duration: { startTimestamp: '2026-12-01T10:00:00.000Z' },
            },
          },
        ],
      }),
    );
    assert.equal(result.points.length, 1);
  });

  it('counts a hex once while consecutive points stay inside it', () => {
    const visits = visitMapFromPoints([
      { ...STOCKHOLM, timeMs: 1 },
      { latitude: STOCKHOLM.latitude + 0.00001, longitude: STOCKHOLM.longitude, timeMs: 2 },
    ]);
    assert.equal(visits[hexAt(STOCKHOLM).id]?.visits, 1);
  });

  it('parses geo and degree coordinate strings', () => {
    assert.deepEqual(parseCoordinateString('geo:59.3293,18.0686'), STOCKHOLM);
    assert.deepEqual(parseCoordinateString('59.3293°, 18.0686°'), STOCKHOLM);
  });
});
