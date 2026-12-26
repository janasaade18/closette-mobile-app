import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type TextInputProps } from 'react-native';

import { ClosetButton, ClosetField, ClosetPasswordField, EmptyHangers, HookLoader } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';

/** Form parts for the portal, on ivory. */
export function Field({ label, ...input }: { label: string } & TextInputProps) {
  return <ClosetField label={label} onIvory {...input} />;
}

export function PasswordField({
  label,
  value,
  onChangeText,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
}) {
  return (
    <ClosetPasswordField
      label={label}
      onIvory
      value={value}
      onChangeText={onChangeText}
      autoComplete="password"
    />
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return <ClosetButton label={label} kind="navy" disabled={disabled} busy={busy} onPress={onPress} />;
}

/** Loading, empty and error messages. A title that starts with "Loading" shows the turning hook. */
export function StatusBlock({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  if (title.startsWith('Loading')) {
    return <HookLoader onIvory body={`${title}…`} style={styles.loading} />;
  }
  return (
    <View style={styles.status}>
      <EmptyHangers count={3} />
      <Text style={styles.statusTitle}>{title}</Text>
      {body ? <Text style={styles.statusBody}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <ClosetButton label={actionLabel} kind="navy" compact onPress={onAction} style={styles.statusButton} />
      ) : null}
    </View>
  );
}

export function ProgressLabel({ value }: { value: number }) {
  const percent = Math.round(value * 100);
  return (
    <View style={styles.progress}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <Text style={styles.progressText}>Uploading {percent}%</Text>
    </View>
  );
}

export function ScreenBody({ children }: { children: ReactNode }) {
  return <View style={styles.body}>{children}</View>;
}

const styles = StyleSheet.create({
  loading: { minHeight: 260 },
  status: { alignItems: 'center', gap: 8, paddingVertical: 36 },
  statusTitle: { ...Type.heading, color: Closet.ink, textAlign: 'center', marginTop: 14 },
  statusBody: { ...Type.body, color: Closet.mutedInk, textAlign: 'center', maxWidth: 520 },
  statusButton: { marginTop: 10, minWidth: 160 },
  progress: { gap: 6 },
  track: { height: 8, borderRadius: 4, backgroundColor: Closet.linen, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, ...Surface.brass },
  progressText: { ...Type.small, color: Closet.mutedInk },
  body: { gap: 14 },
});
