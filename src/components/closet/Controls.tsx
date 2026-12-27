import { SymbolView } from 'expo-symbols';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Closet, Shadow, Surface, Type } from '@/constants/theme';

export type ClosetIcon = ComponentProps<typeof SymbolView>['name'];

export const Icons = {
  back: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  hanger: { ios: 'hanger', android: 'checkroom', web: 'checkroom' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  bag: { ios: 'bag', android: 'shopping_bag', web: 'shopping_bag' },
  person: { ios: 'figure.stand', android: 'accessibility_new', web: 'accessibility_new' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
} as const satisfies Record<string, ClosetIcon>;

type ButtonKind =
  /** The main action on navy. */
  | 'brass'
  /** The second action on navy. */
  | 'line'
  /** The main action on ivory. */
  | 'navy'
  /** The second action on ivory. */
  | 'quiet'
  | 'danger'
  /** Danger on ivory. */
  | 'dangerInk';

export function ClosetButton({
  label,
  onPress,
  kind = 'brass',
  disabled = false,
  busy = false,
  compact = false,
  icon,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  busy?: boolean;
  compact?: boolean;
  icon?: ClosetIcon;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const color = textColor[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[kind],
        compact && styles.compact,
        (disabled || pressed) && styles.dimmed,
        style,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <>
          {icon ? <SymbolView name={icon} size={18} tintColor={color} /> : null}
          <Text numberOfLines={1} style={[compact ? Type.smallBold : Type.label, { color }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const textColor: Record<ButtonKind, string> = {
  brass: Closet.ink,
  line: Closet.ivory,
  navy: Closet.ivory,
  quiet: Closet.ink,
  danger: Closet.rust,
  dangerInk: Closet.rustInk,
};

export function IconButton({
  icon,
  label,
  onPress,
  size = 42,
  tone = 'panel',
  selected = false,
  disabled = false,
  busy = false,
  style,
}: {
  icon: ClosetIcon;
  label: string;
  onPress?: () => void;
  size?: number;
  tone?: 'panel' | 'brass' | 'linen';
  selected?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = tone === 'panel' ? (selected ? Closet.brassLight : Closet.ivory) : Closet.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, selected, busy }}
      disabled={disabled || busy}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'brass' && styles.iconBrass,
        tone === 'linen' && styles.iconLinen,
        selected && { borderColor: Closet.brass },
        (disabled || pressed) && styles.dimmed,
        style,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <SymbolView name={icon} size={size > 46 ? 24 : 20} tintColor={color} />
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  on = false,
  onPress,
  onIvory = false,
  disabled = false,
  icon,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  onIvory?: boolean;
  disabled?: boolean;
  icon?: ClosetIcon;
}) {
  const color = onIvory ? (on ? Closet.ivory : Closet.ink) : on ? Closet.ink : Closet.ivory;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        onIvory ? (on ? styles.chipInkOn : styles.chipInkOff) : on ? styles.chipOn : styles.chipOff,
        (disabled || pressed) && styles.dimmed,
      ]}>
      {icon ? <SymbolView name={icon} size={15} tintColor={color} /> : null}
      <Text style={[Type.smallBold, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function BrassSwitch({
  value,
  onValueChange,
  label,
  disabled = false,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={() => onValueChange(!value)}
      style={[styles.switch, value ? styles.switchOn : styles.switchOff, disabled && styles.dimmed]}>
      <View style={[styles.switchDot, value && styles.switchDotOn]} />
    </Pressable>
  );
}

/** The little brass handle on a drawer. */
export function BrassPull() {
  return <View style={styles.pull} />;
}

/** One row that opens something, drawn as a closet drawer. */
export function Drawer({
  title,
  subtitle,
  icon,
  onPress,
  right,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string | null;
  icon?: ClosetIcon;
  onPress?: () => void;
  /** Replaces the brass handle. */
  right?: ReactNode;
  accessibilityLabel?: string;
}) {
  const content = (
    <>
      {icon ? <SymbolView name={icon} size={22} tintColor={Closet.brassLight} /> : null}
      <View style={styles.drawerText}>
        <Text style={styles.drawerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.drawerSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <BrassPull /> : null)}
    </>
  );
  if (!onPress) return <View style={styles.drawer}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.drawer, pressed && styles.dimmed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    borderRadius: 27,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  compact: { minHeight: 42 },
  brass: {
    ...Surface.brass,
    ...Shadow.small,
    borderWidth: 1,
    borderColor: 'rgba(255, 241, 204, 0.6)',
  },
  line: { borderWidth: 1.25, borderColor: Closet.brass },
  navy: { backgroundColor: Closet.ink },
  quiet: { borderWidth: 1.25, borderColor: Closet.ink },
  danger: { borderWidth: 1.25, borderColor: Closet.rust },
  dangerInk: { borderWidth: 1.25, borderColor: Closet.rustInk },
  dimmed: { opacity: 0.6 },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.panel,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  iconBrass: { ...Surface.brass, borderColor: Closet.brassLight },
  iconLinen: { backgroundColor: Closet.linen, borderColor: Closet.linen },
  chip: {
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipOn: { ...Surface.brass },
  chipOff: { backgroundColor: Closet.panel, borderColor: Closet.edge },
  chipInkOn: { backgroundColor: Closet.ink },
  chipInkOff: { borderColor: Closet.ink },
  switch: { width: 48, height: 28, borderRadius: 14, padding: 3, borderWidth: 1 },
  switchOn: { ...Surface.brass, borderColor: Closet.brass },
  switchOff: { backgroundColor: Closet.night, borderColor: Closet.edge },
  switchDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: Closet.muted },
  switchDotOn: { alignSelf: 'flex-end', backgroundColor: Closet.paper },
  pull: { width: 30, height: 7, borderRadius: 4, ...Surface.metal, ...Shadow.small },
  drawer: {
    minHeight: 72,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  drawerText: { flex: 1, gap: 1 },
  drawerTitle: { ...Type.label, color: Closet.ivory },
  drawerSubtitle: { ...Type.small, color: Closet.muted },
});
