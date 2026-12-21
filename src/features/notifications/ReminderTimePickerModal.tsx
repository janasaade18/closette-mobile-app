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

import { Colors, Typeface } from '@/constants/theme';

import {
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

const QUICK_MINUTES = [0, 15, 30, 45] as const;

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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Pick reminder time</Text>
              <Text style={styles.subtitle}>
                Daily at {formatReminderTime(previewTime24)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close time picker"
              onPress={onClose}
              style={styles.closeBtn}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={16}
                tintColor={Colors.light.primary}
              />
            </Pressable>
          </View>

          <View style={styles.pickerRow}>
            <View style={styles.wheelCol}>
              <Text style={styles.colLabel}>Hour</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase hour"
                onPress={() => updateHour(hour12 + 1)}
                style={styles.stepBtn}>
                <Text style={styles.stepText}>+</Text>
              </Pressable>
              <TextInput
                value={hourText}
                onChangeText={handleHourInput}
                onBlur={handleHourBlur}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
                accessibilityLabel="Hour"
                style={styles.valueInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease hour"
                onPress={() => updateHour(hour12 - 1)}
                style={styles.stepBtn}>
                <Text style={styles.stepText}>−</Text>
              </Pressable>
            </View>

            <Text style={styles.colon}>:</Text>

            <View style={styles.wheelCol}>
              <Text style={styles.colLabel}>Minute</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase minute"
                onPress={() => updateMinute(minute + 1)}
                style={styles.stepBtn}>
                <Text style={styles.stepText}>+</Text>
              </Pressable>
              <TextInput
                value={minuteText}
                onChangeText={handleMinuteInput}
                onBlur={handleMinuteBlur}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
                accessibilityLabel="Minute"
                style={styles.valueInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease minute"
                onPress={() => updateMinute(minute - 1)}
                style={styles.stepBtn}>
                <Text style={styles.stepText}>−</Text>
              </Pressable>
            </View>

            <View style={styles.periodCol}>
              <Text style={styles.colLabel}>AM/PM</Text>
              {(['AM', 'PM'] as const).map((option) => {
                const active = period === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPeriod(option)}
                    style={[
                      styles.periodBtn,
                      active && styles.periodBtnActive,
                    ]}>
                    <Text
                      style={[
                        styles.periodText,
                        active && styles.periodTextActive,
                      ]}>
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.quickRow}>
            {QUICK_MINUTES.map((quickMinute) => {
              const active = minute === quickMinute;
              return (
                <Pressable
                  key={quickMinute}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => updateMinute(quickMinute)}
                  style={[styles.quickChip, active && styles.quickChipActive]}>
                  <Text
                    style={[
                      styles.quickChipText,
                      active && styles.quickChipTextActive,
                    ]}>
                    :{String(quickMinute).padStart(2, '0')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => onConfirm(previewTime24)}
              style={styles.saveBtn}>
              <Text style={styles.saveText}>Save time</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 29, 48, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  sheet: {
    backgroundColor: Colors.light.canvas,
    borderRadius: 28,
    padding: 20,
    gap: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    color: Colors.light.primary,
    fontFamily: Typeface.display,
    fontSize: 22,
  },
  subtitle: {
    color: Colors.light.textSecondary,
    fontFamily: Typeface.body,
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  wheelCol: {
    alignItems: 'center',
    gap: 8,
  },
  colLabel: {
    color: Colors.light.textSecondary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
  },
  stepBtn: {
    width: 72,
    height: 38,
    borderRadius: 14,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    color: Colors.light.primary,
    fontFamily: Typeface.display,
    fontSize: 22,
    lineHeight: 24,
  },
  valueInput: {
    width: 72,
    height: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.light.outlineBlue,
    backgroundColor: Colors.light.backgroundElement,
    color: Colors.light.primary,
    fontFamily: Typeface.display,
    fontSize: 28,
    textAlign: 'center',
    paddingVertical: 0,
  },
  colon: {
    color: Colors.light.primary,
    fontFamily: Typeface.display,
    fontSize: 30,
    marginTop: 22,
  },
  periodCol: {
    alignItems: 'center',
    gap: 8,
    marginLeft: 4,
  },
  periodBtn: {
    width: 64,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.outlineBlue,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodBtnActive: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  periodText: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
  },
  periodTextActive: {
    color: Colors.light.onPrimary,
  },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.light.outlineBlue,
    backgroundColor: Colors.light.backgroundElement,
  },
  quickChipActive: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  quickChipText: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  quickChipTextActive: {
    color: Colors.light.onPrimary,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.light.outlineBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
  },
  saveBtn: {
    flex: 1.4,
    height: 48,
    borderRadius: 999,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
  },
});
