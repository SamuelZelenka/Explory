import { hexAt, type LatLng } from './hex';
import { recordVisit, type VisitMap } from './visits';

export const MAX_IMPORT_CHARS = 25_000_000;

export type TimelinePoint = LatLng & {
  timeMs: number | null;
};

export type TimelineImportResult = {
  format: string;
  points: TimelinePoint[];
  visits: VisitMap;
};

export function importTimelineJson(raw: string): TimelineImportResult {
  const text = raw.replace(/^\uFEFF/, '');
  if (text.length > MAX_IMPORT_CHARS) {
    throw new Error('This Timeline file is too large to import on the phone. Export a shorter range if you can.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error('This file is not valid Timeline JSON.');
  }
  const format = detectFormat(parsed);
  const points = extractPoints(parsed);
  if (points.length === 0) {
    throw new Error('No location points were found in this file.');
  }
  return {
    format,
    points,
    visits: visitMapFromPoints(points),
  };
}

export function visitMapFromPoints(points: TimelinePoint[]): VisitMap {
  const ordered = [...points].sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0));
  let visits: VisitMap = {};
  let lastHex: string | null = null;
  for (const point of ordered) {
    const hex = hexAt(point);
    if (hex.id === lastHex) {
      continue;
    }
    lastHex = hex.id;
    const visitedAt = point.timeMs != null ? new Date(point.timeMs).toISOString() : new Date(0).toISOString();
    visits = recordVisit(visits, hex.id, visitedAt);
  }
  return visits;
}

function detectFormat(parsed: unknown): string {
  if (Array.isArray(parsed)) {
    return 'iphone-location-history';
  }
  if (!parsed || typeof parsed !== 'object') {
    return 'unknown';
  }
  const root = parsed as Record<string, unknown>;
  if (Array.isArray(root.locations)) {
    return 'takeout-records';
  }
  if (Array.isArray(root.timelineObjects)) {
    return 'takeout-semantic';
  }
  if (Array.isArray(root.semanticSegments) || Array.isArray(root.rawSignals)) {
    return 'android-timeline';
  }
  return 'unknown';
}

function extractPoints(parsed: unknown): TimelinePoint[] {
  const points: TimelinePoint[] = [];
  walk(parsed, points, null);
  return points;
}

function walk(value: unknown, points: TimelinePoint[], inheritedTime: number | null): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      walk(item, points, inheritedTime);
    }
    return;
  }
  if (!value || typeof value !== 'object') {
    return;
  }
  const record = value as Record<string, unknown>;
  const timeMs = readTime(record) ?? offsetTime(record, inheritedTime) ?? inheritedTime;
  const point = readPoint(record, timeMs);
  if (point) {
    points.push(point);
  }
  for (const [key, child] of Object.entries(record)) {
    if (key === 'userLocationProfile') {
      continue;
    }
    if (child && typeof child === 'object') {
      walk(child, points, timeMs);
    }
  }
}

function offsetTime(record: Record<string, unknown>, inheritedTime: number | null): number | null {
  if (inheritedTime == null) {
    return null;
  }
  const raw = record.durationMinutesOffsetFromStartTime;
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return null;
  }
  const minutes = Number(raw);
  if (!Number.isFinite(minutes)) {
    return null;
  }
  return inheritedTime + minutes * 60_000;
}

function readPoint(record: Record<string, unknown>, timeMs: number | null): TimelinePoint | null {
  const e7 = readE7Pair(record);
  if (e7) {
    return { ...e7, timeMs };
  }
  for (const key of ['point', 'latLng', 'LatLng', 'placeLocation', 'location', 'start', 'end']) {
    const nested = record[key];
    if (typeof nested === 'string') {
      const parsed = parseCoordinateString(nested);
      if (parsed) {
        return { ...parsed, timeMs };
      }
    }
  }
  return null;
}

function readE7Pair(record: Record<string, unknown>): LatLng | null {
  const lat = readE7(record.latitudeE7 ?? record.latE7);
  const lng = readE7(record.longitudeE7 ?? record.lngE7);
  if (lat == null || lng == null) {
    return null;
  }
  return { latitude: lat, longitude: lng };
}

function readE7(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') {
    return null;
  }
  let numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return null;
  }
  if (numeric > 180 * 1e7) {
    numeric -= 2 ** 32;
  }
  return numeric / 1e7;
}

export function parseCoordinateString(value: string): LatLng | null {
  const geo = value.match(/geo:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i);
  if (geo) {
    return { latitude: Number(geo[1]), longitude: Number(geo[2]) };
  }
  const numbers = value.match(/-?\d+(?:\.\d+)?/g);
  if (!numbers || numbers.length < 2) {
    return null;
  }
  const latitude = Number(numbers[0]);
  const longitude = Number(numbers[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return null;
  }
  return { latitude, longitude };
}

function readTime(record: Record<string, unknown>): number | null {
  for (const key of ['timestamp', 'time', 'startTime', 'startTimestamp']) {
    const parsed = parseTimeValue(record[key]);
    if (parsed != null) {
      return parsed;
    }
  }
  for (const key of ['timestampMs', 'startTimestampMs']) {
    const parsed = parseTimeValue(record[key]);
    if (parsed != null) {
      return parsed;
    }
  }
  if (record.duration && typeof record.duration === 'object') {
    return readTime(record.duration as Record<string, unknown>);
  }
  return null;
}

function parseTimeValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value !== 'string' || value.length === 0) {
    return null;
  }
  if (/^\d+$/.test(value)) {
    const numeric = Number(value);
    return numeric < 1e12 ? numeric * 1000 : numeric;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}
