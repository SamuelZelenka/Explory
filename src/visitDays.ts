import type { TimelinePoint } from './timelineImport';
import { visitMapFromPoints } from './timelineImport';
import { parseVisitState, serializeVisitState, type VisitMap } from './visits';

export type VisitDays = Record<string, VisitMap>;

export type VisitDaysState = {
  version: 1;
  days: VisitDays;
};

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function localDayKey(timeMs: number): string {
  const date = new Date(timeMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function visitDaysFromPoints(points: TimelinePoint[]): VisitDays {
  const grouped = new Map<string, TimelinePoint[]>();
  for (const point of points) {
    if (point.timeMs == null) {
      continue;
    }
    const key = localDayKey(point.timeMs);
    const dayPoints = grouped.get(key);
    if (dayPoints) {
      dayPoints.push(point);
    } else {
      grouped.set(key, [point]);
    }
  }
  const days: VisitDays = {};
  for (const [key, dayPoints] of grouped) {
    days[key] = visitMapFromPoints(dayPoints);
  }
  return days;
}

export function dayKeys(days: VisitDays): string[] {
  return Object.keys(days).sort();
}

export function visitsForDay(allVisits: VisitMap, days: VisitDays, selectedDay: string | null): VisitMap {
  if (!selectedDay) {
    return allVisits;
  }
  return days[selectedDay] ?? {};
}

export function parseVisitDays(raw: string | null): VisitDays {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as Partial<VisitDaysState>;
    if (!parsed || typeof parsed.days !== 'object' || parsed.days == null) {
      return {};
    }
    const days: VisitDays = {};
    for (const [key, tiles] of Object.entries(parsed.days)) {
      if (!DAY_KEY.test(key) || !tiles || typeof tiles !== 'object') {
        continue;
      }
      days[key] = parseVisitState(serializeVisitState(tiles));
    }
    return days;
  } catch {
    return {};
  }
}

export function serializeVisitDays(days: VisitDays): string {
  const state: VisitDaysState = {
    version: 1,
    days,
  };
  return JSON.stringify(state);
}

export function formatDayLabel(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(year, (month ?? 1) - 1, day ?? 1);
  if (Number.isNaN(date.getTime())) {
    return dayKey;
  }
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; monthIndex: number } {
  const date = new Date(year, monthIndex + delta, 1);
  return { year: date.getFullYear(), monthIndex: date.getMonth() };
}

export function calendarCells(year: number, monthIndex: number): Array<string | null> {
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(localDayKey(new Date(year, monthIndex, day).getTime()));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function monthFromDayKey(dayKey: string | null, fallbackDays: string[]): { year: number; monthIndex: number } {
  const source = dayKey ?? fallbackDays.at(-1) ?? localDayKey(Date.now());
  const [year, month] = source.split('-').map(Number);
  return { year: year || new Date().getFullYear(), monthIndex: (month || 1) - 1 };
}
