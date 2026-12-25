import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

import {
  WEEKDAYS,
  dayTitle,
  monthOf,
  monthTitle,
  monthWeeks,
  shiftMonth,
  type DayKey,
} from '../dates';

/** A small month to pick a day from. */
export function DayPicker({ day, onPick }: { day: DayKey; onPick: (day: DayKey) => void }) {
  const [month, setMonth] = useState(() => monthOf(day));

  const arrow = (by: -1 | 1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={by < 0 ? 'Earlier month' : 'Later month'}
      hitSlop={6}
      onPress={() => setMonth(shiftMonth(month, by))}
      style={styles.arrow}>
      <SymbolView
        name={
          by < 0
            ? { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }
            : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
        }
        size={16}
        tintColor={Colors.light.primary}
      />
    </Pressable>
  );

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        {arrow(-1)}
        <Text style={styles.month}>{monthTitle(month)}</Text>
        {arrow(1)}
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((name) => (
          <Text key={name} style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      {monthWeeks(month).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((date, position) =>
            date ? (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={dayTitle(date)}
                accessibilityState={{ selected: date === day }}
                onPress={() => onPick(date)}
                style={styles.cell}>
                <View style={[styles.number, date === day && styles.numberOn]}>
                  <Text style={[styles.numberText, date === day && styles.numberTextOn]}>
                    {Number(date.slice(8))}
                  </Text>
                </View>
              </Pressable>
            ) : (
              <View key={`blank-${position}`} style={styles.cell} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 2, paddingBottom: 8 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  arrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  month: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  week: { flexDirection: 'row' },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Typeface.bodyStrong,
    fontSize: 11,
    color: Colors.light.textSecondary,
  },
  cell: { flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' },
  number: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberOn: { backgroundColor: Colors.light.primary },
  numberText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
  numberTextOn: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
});
