import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, ClosetButton, type ClosetIcon, SheetHandle, SheetHeading } from '@/components/closet';
import { Closet, PageGutter, Type, Typeface } from '@/constants/theme';

import {
  MORNING_REMINDER_PRESETS,
  formatReminderTime,
  parseReminderTime,
  to24HourTime,
} from './reminders';

type Props = {
  visible: boolean;
  initialTime: string;
  onClose: () => void;
  onConfirm: (time24: string) => void;
};

const UP: ClosetIcon = { ios: 'chevron.up', android: 'keyboard_arrow_up', web: 'keyboard_arrow_up' };
const DOWN: ClosetIcon = { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' };

function splitInitialTime(time: string) {
  const { hour, minute } = parseReminderTime(time);
  const period: 'AM' | 'PM' = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return { hour12, minute, period };
}

export function ReminderTimePickerModal({
  visible,
  initialTime,
  onClose,
  onConfirm,
}: Props) {
  const insets = useSafeAreaInsets();
  const [prevKey, setPrevKey] = useState(`${visible}:${initialTime}`);
  const initial = splitInitialTime(initialTime);
  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initial.period);
  const [hourText, setHourText] = useState(String(initial.hour12));
  const [minuteText, setMinuteText] = useState(
    String(initial.minute).padStart(2, '0'),
  );

  const nextKey = `${visible}:${initialTime}`;
  if (nextKey !== prevKey) {
    setPrevKey(nextKey);
    if (visible) {
      const fresh = splitInitialTime(initialTime);
      setHour12(fresh.hour12);
      setMinute(fresh.minute);
      setPeriod(fresh.period);
      setHourText(String(fresh.hour12));
      setMinuteText(String(fresh.minute).padStart(2, '0'));
    }
  }

  const updateHour = (next: number) => {
    const wrapped = next > 12 ? 1 : next < 1 ? 12 : next;
    setHour12(wrapped);
    setHourText(String(wrapped));
  };

  const updateMinute = (next: number) => {
    const wrapped = ((next % 60) + 60) % 60;
    setMinute(wrapped);
    setMinuteText(String(wrapped).padStart(2, '0'));
  };

  const handleHourInput = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 2);
    setHourText(digits);
    const parsed = Number(digits);
    if (digits.length > 0 && parsed >= 1 && parsed <= 12) {
      setHour12(parsed);
    }
  };

  const handleHourBlur = () => {
    const parsed = Number(hourText);
    const valid = parsed >= 1 && parsed <= 12 ? parsed : hour12;
    setHour12(valid);
    setHourText(String(valid));
  };

  const handleMinuteInput = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 2);
    setMinuteText(digits);
    const parsed = Number(digits);
    if (digits.length > 0 && parsed >= 0 && parsed <= 59) {
      setMinute(parsed);
    }
  };

  const handleMinuteBlur = () => {
    const parsed = Number(minuteText);
    const valid = minuteText.length > 0 && parsed >= 0 && parsed <= 59 ? parsed : minute;
    setMinute(valid);
    setMinuteText(String(valid).padStart(2, '0'));
  };

  const previewTime24 = to24HourTime(hour12, minute, period);

  const choosePreset = (time: string) => {
    const preset = splitInitialTime(time);
    updateHour(preset.hour12);
    updateMinute(preset.minute);
    setPeriod(preset.period);
  };
  const flipPeriod = () => setPeriod((current) => (current === 'AM' ? 'PM' : 'AM'));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Close time picker"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <SheetHandle />
          <SheetHeading
            title="Pick reminder time"
            subtitle={`Every day at ${formatReminderTime(previewTime24)}`}
            onClose={onClose}
          />

          <View style={styles.presets}>
            {MORNING_REMINDER_PRESETS.map((preset) => (
              <Chip
                key={preset}
                label={preset.replace(/^0/, '')}
                onIvory
                on={previewTime24 === preset}
                onPress={() => choosePreset(preset)}
              />
            ))}
          </View>

          <View style={styles.picker}>
            <View style={styles.column}>
              <Step icon={UP} label="Increase hour" onPress={() => updateHour(hour12 + 1)} />
              <TextInput
                value={hourText}
                onChangeText={handleHourInput}
                onBlur={handleHourBlur}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
                accessibilityLabel="Hour"
                style={styles.value}
              />
              <Step icon={DOWN} label="Decrease hour" onPress={() => updateHour(hour12 - 1)} />
            </View>
            <Text style={styles.colon}>:</Text>
            <View style={styles.column}>
              <Step icon={UP} label="Increase minute" onPress={() => updateMinute(minute + 1)} />
              <TextInput
                value={minuteText}
                onChangeText={handleMinuteInput}
                onBlur={handleMinuteBlur}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
                accessibilityLabel="Minute"
                style={styles.value}
              />
              <Step icon={DOWN} label="Decrease minute" onPress={() => updateMinute(minute - 1)} />
            </View>
            <View style={styles.column}>
              <Step icon={UP} label="Switch between AM and PM" onPress={flipPeriod} />
              <Text style={[styles.value, styles.period]}>{period}</Text>
              <Step icon={DOWN} label="Switch between AM and PM" onPress={flipPeriod} />
            </View>
          </View>

          <ClosetButton label="Save time" kind="navy" onPress={() => onConfirm(previewTime24)} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Step({ icon, label, onPress }: { icon: ClosetIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
      <SymbolView name={icon} size={20} tintColor={Closet.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: Closet.scrim },
  sheet: {
    paddingHorizontal: PageGutter,
    gap: 18,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: Closet.lining,
  },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  picker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  column: { alignItems: 'center', gap: 4 },
  step: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.paper,
    borderWidth: 1.25,
    borderColor: Closet.linen,
  },
  pressed: { opacity: 0.6 },
  value: {
    width: 66,
    height: 56,
    paddingVertical: 0,
    fontFamily: Typeface.displayLight,
    fontSize: 36,
    lineHeight: 56,
    color: Closet.ink,
    textAlign: 'center',
  },
  period: { width: 72 },
  colon: { ...Type.display, color: Closet.ink },
});
