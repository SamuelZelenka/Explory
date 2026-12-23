import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hexAt, hexCenter } from './hex';
import {
  calendarCells,
  dayKeys,
  localDayKey,
  parseVisitDays,
  serializeVisitDays,
  visitDaysFromPoints,
  visitsForDay,
} from './visitDays';
import { visitMapFromPoints } from './timelineImport';

const STOCKHOLM = { latitude: 59.3293, longitude: 18.0686 };

function localTime(year: number, month: number, day: number, hour = 12): number {
  return new Date(year, month - 1, day, hour, 0, 0, 0).getTime();
}

describe('visit days', () => {
  it('groups Timeline points by the local calendar day', () => {
    const home = hexAt(STOCKHOLM);
    const away = hexCenter(home.band, { q: home.axial.q + 4, r: home.axial.r });
    const days = visitDaysFromPoints([
      { ...STOCKHOLM, timeMs: localTime(2026, 12, 1, 10) },
      { ...away, timeMs: localTime(2026, 12, 2, 11) },
    ]);
    assert.deepEqual(dayKeys(days), ['2026-12-01', '2026-12-02']);
    assert.equal(days['2026-12-01']?.[home.id]?.visits, 1);
    assert.equal(days['2026-12-01']?.[hexAt(away).id], undefined);
    assert.equal(days['2026-12-02']?.[hexAt(away).id]?.visits, 1);
    assert.equal(days['2026-12-02']?.[home.id], undefined);
  });

  it('shows only the selected day and keeps the all-days map otherwise', () => {
    const home = hexAt(STOCKHOLM);
    const away = hexCenter(home.band, { q: home.axial.q + 4, r: home.axial.r });
    const points = [
      { ...STOCKHOLM, timeMs: localTime(2026, 12, 1) },
      { ...away, timeMs: localTime(2026, 12, 2) },
    ];
    const allVisits = visitMapFromPoints(points);
    const days = visitDaysFromPoints(points);
    assert.equal(Object.keys(visitsForDay(allVisits, days, null)).length, 2);
    assert.deepEqual(Object.keys(visitsForDay(allVisits, days, '2026-12-01')), [home.id]);
    assert.deepEqual(Object.keys(visitsForDay(allVisits, days, '2026-12-02')), [hexAt(away).id]);
  });

  it('skips points that have no timestamp when building day maps', () => {
    const days = visitDaysFromPoints([{ ...STOCKHOLM, timeMs: null }]);
    assert.deepEqual(days, {});
  });

  it('round-trips stored day maps', () => {
    const days = visitDaysFromPoints([{ ...STOCKHOLM, timeMs: localTime(2026, 12, 23) }]);
    assert.deepEqual(parseVisitDays(serializeVisitDays(days)), days);
    assert.deepEqual(parseVisitDays('not-json'), {});
  });

  it('builds a Monday-first month grid', () => {
    const cells = calendarCells(2026, 11);
    assert.equal(cells[0], null);
    assert.equal(cells.find((cell) => cell === '2026-12-01'), '2026-12-01');
    assert.equal(localDayKey(localTime(2026, 12, 23)), '2026-12-23');
    assert.equal(cells.length % 7, 0);
  });
});
