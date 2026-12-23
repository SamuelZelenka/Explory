import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  calendarCells,
  dayKeys,
  formatDayLabel,
  monthFromDayKey,
  monthLabel,
  shiftMonth,
  type VisitDays,
} from './visitDays';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type VisitCalendarProps = {
  visible: boolean;
  days: VisitDays;
  selectedDay: string | null;
  onSelectDay: (dayKey: string | null) => void;
  onClose: () => void;
};

export function VisitCalendar({
  visible,
  days,
  selectedDay,
  onSelectDay,
  onClose,
}: VisitCalendarProps) {
  const availableDays = useMemo(() => dayKeys(days), [days]);
  const available = useMemo(() => new Set(availableDays), [availableDays]);
  const initialMonth = monthFromDayKey(selectedDay, availableDays);
  const [year, setYear] = useState(initialMonth.year);
  const [monthIndex, setMonthIndex] = useState(initialMonth.monthIndex);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const next = monthFromDayKey(selectedDay, availableDays);
    setYear(next.year);
    setMonthIndex(next.monthIndex);
  }, [availableDays, selectedDay, visible]);

  const cells = calendarCells(year, monthIndex);

  function moveMonth(delta: number) {
    const next = shiftMonth(year, monthIndex, delta);
    setYear(next.year);
    setMonthIndex(next.monthIndex);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>Visit calendar</Text>
          <Text style={styles.help}>
            {selectedDay
              ? `Showing hexes visited on ${formatDayLabel(selectedDay)}.`
              : 'Pick a day to see only the hexes visited that day.'}
          </Text>
          <View style={styles.monthRow}>
            <Pressable style={styles.monthButton} onPress={() => moveMonth(-1)}>
              <Text style={styles.monthButtonLabel}>‹</Text>
            </Pressable>
            <Text style={styles.monthLabel}>{monthLabel(year, monthIndex)}</Text>
            <Pressable style={styles.monthButton} onPress={() => moveMonth(1)}>
              <Text style={styles.monthButtonLabel}>›</Text>
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            {WEEKDAYS.map((label) => (
              <Text key={label} style={styles.weekday}>
                {label}
              </Text>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((dayKey, index) => {
              if (!dayKey) {
                return <View key={`empty-${index}`} style={styles.dayCell} />;
              }
              const hasVisits = available.has(dayKey);
              const selected = selectedDay === dayKey;
              const dayNumber = Number(dayKey.slice(-2));
              return (
                <Pressable
                  key={dayKey}
                  style={[
                    styles.dayCell,
                    hasVisits && styles.dayVisited,
                    selected && styles.daySelected,
                  ]}
                  disabled={!hasVisits}
                  onPress={() => {
                    onSelectDay(dayKey);
                    onClose();
                  }}
                >
                  <Text
                    style={[
                      styles.dayLabel,
                      hasVisits && styles.dayLabelVisited,
                      selected && styles.dayLabelSelected,
                      !hasVisits && styles.dayLabelMuted,
                    ]}
                  >
                    {dayNumber}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.actions}>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                onSelectDay(null);
                onClose();
              }}
            >
              <Text style={styles.secondaryLabel}>All days</Text>
            </Pressable>
            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeLabel}>Close</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.28)',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  help: {
    fontSize: 14,
    lineHeight: 20,
    color: '#334155',
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthButtonLabel: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 24,
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dayVisited: {
    backgroundColor: '#CCFBF1',
  },
  daySelected: {
    backgroundColor: '#0F766E',
  },
  dayLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  dayLabelVisited: {
    color: '#115E59',
  },
  dayLabelSelected: {
    color: '#F8FAFC',
  },
  dayLabelMuted: {
    color: '#94A3B8',
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  secondaryButton: {
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  secondaryLabel: {
    color: '#0F172A',
    fontWeight: '700',
  },
  closeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F766E',
  },
});
