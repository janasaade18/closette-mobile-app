import { useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Closet, Type, Typeface } from '@/constants/theme';

interface ClosetFieldProps extends TextInputProps {
  label?: string;
  /** For ivory sheets and the portal. */
  onIvory?: boolean;
  error?: string | null;
  right?: ReactNode;
  ref?: Ref<TextInput>;
}

export function ClosetField({ label, onIvory = false, error, right, style, ref, ...input }: ClosetFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, onIvory && styles.labelIvory]}>{label}</Text> : null}
      <View
        style={[
          styles.box,
          onIvory && styles.boxIvory,
          input.multiline && styles.boxTall,
          focused && { borderColor: onIvory ? Closet.ink : Closet.brass },
        ]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={onIvory ? Closet.mutedInk : Closet.muted}
          selectionColor={onIvory ? Closet.ink : Closet.brass}
          keyboardAppearance={onIvory ? 'light' : 'dark'}
          {...input}
          onFocus={(event) => {
            setFocused(true);
            input.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          style={[
            styles.input,
            { color: onIvory ? Closet.ink : Closet.ivory },
            input.multiline && styles.inputTall,
            style,
          ]}
        />
        {right}
      </View>
      {error ? <Text style={[styles.error, onIvory && { color: Closet.rustInk }]}>{error}</Text> : null}
    </View>
  );
}

/** A password box with a Show button in it. */
export function ClosetPasswordField({
  hidden,
  onToggle,
  ...field
}: ClosetFieldProps & {
  /** Leave out to let the box keep track itself. */
  hidden?: boolean;
  onToggle?: () => void;
}) {
  const [ownHidden, setOwnHidden] = useState(true);
  const isHidden = hidden ?? ownHidden;
  return (
    <ClosetField
      autoCapitalize="none"
      autoCorrect={false}
      {...field}
      secureTextEntry={isHidden}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isHidden ? 'Show password' : 'Hide password'}
          hitSlop={8}
          onPress={onToggle ?? (() => setOwnHidden((current) => !current))}
          style={styles.show}>
          <Text style={[Type.smallBold, { color: field.onIvory ? Closet.brassInk : Closet.brass }]}>
            {isHidden ? 'Show' : 'Hide'}
          </Text>
        </Pressable>
      }
    />
  );
}

/** Six boxes for the code from an email. One hidden text box does the typing, so pasting works. */
export function CodeField({
  value,
  onChange,
  onSubmit,
  editable = true,
  onIvory = false,
}: {
  value: string;
  onChange: (code: string) => void;
  onSubmit?: () => void;
  editable?: boolean;
  onIvory?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.code}>
      {Array.from({ length: 6 }, (_, index) => (
        <View
          key={index}
          style={[
            styles.digit,
            onIvory && styles.digitIvory,
            focused && index === Math.min(value.length, 5) && styles.digitNow,
          ]}>
          <Text style={[styles.digitText, onIvory && { color: Closet.ink }]}>{value[index] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        accessibilityLabel="6-digit code"
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        returnKeyType="done"
        autoFocus
        caretHidden
        editable={editable}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        style={styles.codeInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { ...Type.smallBold, color: Closet.muted },
  labelIvory: { color: Closet.mutedInk },
  box: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Closet.night,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  boxIvory: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: Closet.paper,
    borderWidth: 1.25,
    borderColor: Closet.linen,
  },
  boxTall: { minHeight: 110, alignItems: 'flex-start' },
  input: { flex: 1, alignSelf: 'stretch', fontFamily: Typeface.body, fontSize: 15, paddingVertical: 0 },
  inputTall: { paddingVertical: 12, textAlignVertical: 'top' },
  show: { minWidth: 36, minHeight: 32, alignItems: 'flex-end', justifyContent: 'center' },
  error: { ...Type.small, color: Closet.rust },
  code: { flexDirection: 'row', justifyContent: 'space-between' },
  digit: {
    width: '14.6%',
    height: 62,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.night,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  digitIvory: { backgroundColor: Closet.paper, borderColor: Closet.linen },
  digitNow: { borderWidth: 1.5, borderColor: Closet.brass },
  digitText: { ...Type.title, color: Closet.ivory },
  codeInput: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.02, color: 'transparent' },
});
